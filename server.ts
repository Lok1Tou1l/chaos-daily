import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ClientToServerMessage,
  PhoneInputPayload,
  RoomHudSyncPayload,
  RoomPlayerId,
  ServerToClientMessage,
} from './src/core/roomProtocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{4,6}$/;

interface SocketMeta {
  ws: WebSocket;
  role: 'host' | 'phone' | null;
  roomCode: string | null;
  playerId: RoomPlayerId | null;
  isAlive: boolean;
}

interface RoomRecord {
  code: string;
  hostSecret: string;
  hostWs: WebSocket | null;
  phones: Record<RoomPlayerId, WebSocket | null>;
  hud: RoomHudSyncPayload | null;
  lastActivity: number;
}

const rooms = new Map<string, RoomRecord>();
const socketMeta = new Map<WebSocket, SocketMeta>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 24; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 6);
}

function clampAxis(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(-1, Math.min(1, val));
}

function sanitizeInput(raw: unknown): PhoneInputPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  return {
    moveX: clampAxis(obj.moveX),
    moveY: clampAxis(obj.moveY),
    interact: Boolean(obj.interact),
    drop: Boolean(obj.drop),
    contextualAction: Boolean(obj.contextualAction),
    sprint: Boolean(obj.sprint),
    seq: typeof obj.seq === 'number' && Number.isFinite(obj.seq) ? obj.seq : undefined,
  };
}

function sendJson(ws: WebSocket | null | undefined, msg: ServerToClientMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function getConnectedFlags(room: RoomRecord): Record<RoomPlayerId, boolean> {
  return {
    loki: Boolean(room.phones.loki && room.phones.loki.readyState === WebSocket.OPEN),
    manar: Boolean(room.phones.manar && room.phones.manar.readyState === WebSocket.OPEN),
  };
}

function broadcastPhoneStatus(room: RoomRecord): void {
  const connected = getConnectedFlags(room);
  const payload: ServerToClientMessage = {
    type: 'room:phones',
    code: room.code,
    connected,
  };
  sendJson(room.hostWs, payload);
  sendJson(room.phones.loki, payload);
  sendJson(room.phones.manar, payload);
}

function detachSocket(ws: WebSocket): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;

  if (meta.roomCode) {
    const room = rooms.get(meta.roomCode);
    if (room) {
      if (meta.role === 'host' && room.hostWs === ws) {
        room.hostWs = null;
        // Close attached phones politely if host intentionally closed or timed out later;
        // for brief reloads keep room alive briefly? Notify phones room closed.
        const closedMsg: ServerToClientMessage = {
          type: 'room:closed',
          reason: 'Host game session ended.',
        };
        sendJson(room.phones.loki, closedMsg);
        sendJson(room.phones.manar, closedMsg);
        rooms.delete(room.code);
      } else if (meta.role === 'phone' && meta.playerId) {
        if (room.phones[meta.playerId] === ws) {
          room.phones[meta.playerId] = null;
          broadcastPhoneStatus(room);
        }
      }
    }
  }

  meta.role = null;
  meta.roomCode = null;
  meta.playerId = null;
}

function handleMessage(ws: WebSocket, rawText: string): void {
  let msg: ClientToServerMessage;
  try {
    msg = JSON.parse(rawText) as ClientToServerMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  const meta = socketMeta.get(ws);
  if (!meta) return;

  if (msg.type === 'host:create') {
    detachSocket(ws);
    const requested =
      typeof msg.preferredCode === 'string' && ROOM_CODE_RE.test(msg.preferredCode.toUpperCase())
        ? msg.preferredCode.toUpperCase()
        : null;
    const code = requested && !rooms.has(requested) ? requested : generateRoomCode();
    const hostSecret = crypto.randomBytes(24).toString('hex');

    const room: RoomRecord = {
      code,
      hostSecret,
      hostWs: ws,
      phones: { loki: null, manar: null },
      hud: msg.hud ?? null,
      lastActivity: Date.now(),
    };
    rooms.set(code, room);

    meta.role = 'host';
    meta.roomCode = code;
    meta.playerId = null;

    sendJson(ws, { type: 'host:created', code, hostSecret });
    broadcastPhoneStatus(room);
    return;
  }

  if (msg.type === 'host:state') {
    const code = typeof msg.code === 'string' ? msg.code.toUpperCase() : '';
    const room = rooms.get(code);
    if (!room || room.hostSecret !== msg.hostSecret || room.hostWs !== ws) return;

    room.hud = msg.hud;
    room.lastActivity = Date.now();
    const hudMsg: ServerToClientMessage = { type: 'room:hud', hud: msg.hud };
    sendJson(room.phones.loki, hudMsg);
    sendJson(room.phones.manar, hudMsg);
    return;
  }

  if (msg.type === 'phone:join') {
    const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
    if (!ROOM_CODE_RE.test(code)) {
      sendJson(ws, { type: 'phone:error', code, message: 'Enter a valid 4-character room code.' });
      return;
    }
    const room = rooms.get(code);
    if (!room || !room.hostWs || room.hostWs.readyState !== WebSocket.OPEN) {
      sendJson(ws, {
        type: 'phone:error',
        code,
        message: `Room ${code} was not found. Make sure the game screen is open!`,
      });
      return;
    }

    detachSocket(ws);

    const flags = getConnectedFlags(room);
    let assigned: RoomPlayerId | null = null;
    if (msg.preferredPlayer === 'loki' && !flags.loki) assigned = 'loki';
    else if (msg.preferredPlayer === 'manar' && !flags.manar) assigned = 'manar';
    else if (!flags.manar) assigned = 'manar'; // Default Manar first if P1 uses keyboard, or open slot
    else if (!flags.loki) assigned = 'loki';

    if (!assigned) {
      sendJson(ws, {
        type: 'phone:error',
        code,
        message: `Both Loki & Manar already have phones in Room ${code}.`,
      });
      return;
    }

    room.phones[assigned] = ws;
    room.lastActivity = Date.now();
    meta.role = 'phone';
    meta.roomCode = code;
    meta.playerId = assigned;

    sendJson(ws, {
      type: 'phone:joined',
      code,
      playerId: assigned,
      connected: getConnectedFlags(room),
      hud: room.hud ?? undefined,
    });
    broadcastPhoneStatus(room);
    return;
  }

  if (msg.type === 'phone:switch') {
    if (meta.role !== 'phone' || !meta.roomCode || !meta.playerId) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;

    const target: RoomPlayerId = msg.playerId === 'loki' ? 'loki' : 'manar';
    if (target === meta.playerId) return;

    const flags = getConnectedFlags(room);
    if (flags[target]) {
      sendJson(ws, {
        type: 'phone:error',
        code: room.code,
        message: `${target === 'loki' ? 'Loki' : 'Manar'} is already taken by another phone.`,
      });
      return;
    }

    room.phones[meta.playerId] = null;
    room.phones[target] = ws;
    meta.playerId = target;
    room.lastActivity = Date.now();

    sendJson(ws, {
      type: 'phone:joined',
      code: room.code,
      playerId: target,
      connected: getConnectedFlags(room),
      hud: room.hud ?? undefined,
    });
    broadcastPhoneStatus(room);
    return;
  }

  if (msg.type === 'phone:input') {
    if (meta.role !== 'phone' || !meta.roomCode || !meta.playerId) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    const cleaned = sanitizeInput(msg.input);
    if (!cleaned) return;
    room.lastActivity = Date.now();
    sendJson(room.hostWs, {
      type: 'phone:input',
      playerId: meta.playerId,
      input: cleaned,
    });
    return;
  }

  if (msg.type === 'phone:command') {
    if (meta.role !== 'phone' || !meta.roomCode || !meta.playerId) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    if (msg.command !== 'pause' && msg.command !== 'resume' && msg.command !== 'start') return;
    room.lastActivity = Date.now();
    sendJson(room.hostWs, {
      type: 'phone:command',
      playerId: meta.playerId,
      command: msg.command,
    });
    return;
  }

  if (msg.type === 'phone:ping') {
    if (meta.role !== 'phone' || !meta.roomCode) return;
    const room = rooms.get(meta.roomCode);
    if (room) room.lastActivity = Date.now();
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ws: true, activeRooms: rooms.size });
  });

  app.get('/api/room/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!ROOM_CODE_RE.test(code)) {
      res.status(400).json({ ok: false, error: 'Invalid room code format.' });
      return;
    }
    const room = rooms.get(code);
    if (!room || !room.hostWs || room.hostWs.readyState !== WebSocket.OPEN) {
      res.status(404).json({ ok: false, error: `Room ${code} not found.` });
      return;
    }
    res.json({
      ok: true,
      code: room.code,
      connected: getConnectedFlags(room),
      episodeId: room.hud?.episodeId ?? 'breakfast',
      phase: room.hud?.phase ?? 'title',
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws/rooms',
    maxPayload: 8 * 1024,
  });

  wss.on('connection', (ws) => {
    socketMeta.set(ws, {
      ws,
      role: null,
      roomCode: null,
      playerId: null,
      isAlive: true,
    });

    ws.on('pong', () => {
      const meta = socketMeta.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (data) => {
      handleMessage(ws, data.toString('utf8'));
    });

    ws.on('close', () => {
      detachSocket(ws);
      socketMeta.delete(ws);
    });

    ws.on('error', () => {
      detachSocket(ws);
      socketMeta.delete(ws);
    });
  });

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const [ws, meta] of socketMeta.entries()) {
      if (!meta.isAlive) {
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      ws.ping();
    }
    for (const [code, room] of rooms.entries()) {
      if (now - room.lastActivity > 30 * 60 * 1000) {
        rooms.delete(code);
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
