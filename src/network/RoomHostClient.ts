import Peer, { type DataConnection } from 'peerjs';
import {
  PEER_ROOM_PREFIX,
  type ClientToServerMessage,
  type PhoneInputPayload,
  type RoomCommandType,
  type RoomHudSyncPayload,
  type RoomPlayerId,
  type ServerToClientMessage,
} from '../core/roomProtocol';
import {
  generateClientRoomCode,
  resolveRoomTransport,
  sanitizePhoneInput,
} from './RoomTransport';

export interface RoomHostCallbacks {
  onRoomCreated: (code: string) => void;
  onPhonesChanged: (connected: Record<RoomPlayerId, boolean>) => void;
  onPhoneInput: (playerId: RoomPlayerId, input: PhoneInputPayload) => void;
  onPhoneCommand: (playerId: RoomPlayerId, command: RoomCommandType) => void;
  onConnectionStatus?: (connected: boolean) => void;
}

interface PeerPhoneSlot {
  conn: DataConnection;
  lastSeenAt: number;
}

export class RoomHostClient {
  private ws: WebSocket | null = null;
  private peer: Peer | null = null;
  private peerPhones: Record<RoomPlayerId, PeerPhoneSlot | null> = {
    loki: null,
    manar: null,
  };
  private peerStaleTimer: number | null = null;

  private code: string | null = null;
  private hostSecret: string | null = null;
  private mode: 'ws' | 'webrtc' | null = null;
  private wsUrl: string | null = null;
  private callbacks: RoomHostCallbacks;
  private disposed = false;
  private reconnectTimer: number | null = null;
  private latestHud: RoomHudSyncPayload | null = null;
  private lastHudSentAt = 0;

  constructor(callbacks: RoomHostCallbacks) {
    this.callbacks = callbacks;
    void this.initTransport();
  }

  getRoomCode(): string | null {
    return this.code;
  }

  private async initTransport(): Promise<void> {
    const resolved = await resolveRoomTransport();
    if (this.disposed) return;

    this.mode = resolved.mode;
    if (resolved.mode === 'ws' && resolved.wsUrl) {
      this.wsUrl = resolved.wsUrl;
      this.connectWebSocket();
    } else {
      this.connectPeerHost();
    }
  }

  // --- MODE A: Express / External WebSocket Relay ---
  private connectWebSocket(): void {
    if (this.disposed || !this.wsUrl) return;
    try {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.callbacks.onConnectionStatus?.(true);
        const createMsg: ClientToServerMessage = {
          type: 'host:create',
          preferredCode: this.code ?? undefined,
          hud: this.latestHud ?? undefined,
        };
        ws.send(JSON.stringify(createMsg));
      });

      ws.addEventListener('message', (ev) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        } catch {
          return;
        }

        if (msg.type === 'host:created') {
          this.code = msg.code;
          this.hostSecret = msg.hostSecret;
          this.callbacks.onRoomCreated(msg.code);
          if (this.latestHud) {
            this.pushHud(this.latestHud, true);
          }
        } else if (msg.type === 'room:phones') {
          this.callbacks.onPhonesChanged(msg.connected);
        } else if (msg.type === 'phone:input') {
          this.callbacks.onPhoneInput(msg.playerId, msg.input);
        } else if (msg.type === 'phone:command') {
          this.callbacks.onPhoneCommand(msg.playerId, msg.command);
        }
      });

      ws.addEventListener('close', () => {
        this.callbacks.onConnectionStatus?.(false);
        this.ws = null;
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 1800);
        }
      });
    } catch {
      if (!this.disposed) {
        this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 2500);
      }
    }
  }

  // --- MODE B: Serverless Vercel-Compatible WebRTC DataChannel Relay (PeerJS) ---
  private connectPeerHost(attempt = 0): void {
    if (this.disposed) return;

    const candidateCode = this.code ?? generateClientRoomCode();
    const peerId = `${PEER_ROOM_PREFIX}${candidateCode}`;

    const peer = new Peer(peerId, {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.disposed) {
        peer.destroy();
        return;
      }
      this.code = candidateCode;
      this.callbacks.onConnectionStatus?.(true);
      this.callbacks.onRoomCreated(candidateCode);
      this.emitPeerPhonesChanged();
    });

    peer.on('connection', (conn) => {
      this.attachPeerPhoneConnection(conn);
    });

    peer.on('disconnected', () => {
      if (!this.disposed && !peer.destroyed) {
        window.setTimeout(() => {
          if (!this.disposed && !peer.destroyed) {
            try {
              peer.reconnect();
            } catch {
              // Ignore signaling reconnect noise
            }
          }
        }, 1500);
      }
    });

    peer.on('error', (err) => {
      if (this.disposed) return;
      const errType = (err as { type?: string }).type;
      if (errType === 'unavailable-id' && attempt < 6) {
        this.code = null;
        peer.destroy();
        this.connectPeerHost(attempt + 1);
      }
    });

    if (this.peerStaleTimer === null) {
      this.peerStaleTimer = window.setInterval(() => {
        const now = Date.now();
        let changed = false;
        for (const pid of ['loki', 'manar'] as const) {
          const slot = this.peerPhones[pid];
          if (slot && (!slot.conn.open || now - slot.lastSeenAt > 12000)) {
            this.peerPhones[pid] = null;
            changed = true;
          }
        }
        if (changed) {
          this.emitPeerPhonesChanged();
        }
      }, 2500);
    }
  }

  private getPeerConnectedFlags(): Record<RoomPlayerId, boolean> {
    return {
      loki: Boolean(this.peerPhones.loki?.conn.open),
      manar: Boolean(this.peerPhones.manar?.conn.open),
    };
  }

  private sendPeer(conn: DataConnection | undefined, msg: ServerToClientMessage): void {
    if (!conn || !conn.open) return;
    conn.send(msg);
  }

  private emitPeerPhonesChanged(): void {
    const connected = this.getPeerConnectedFlags();
    this.callbacks.onPhonesChanged(connected);
    const payload: ServerToClientMessage = {
      type: 'room:phones',
      code: this.code ?? '',
      connected,
    };
    this.sendPeer(this.peerPhones.loki?.conn, payload);
    this.sendPeer(this.peerPhones.manar?.conn, payload);
  }

  private findPlayerForConn(conn: DataConnection): RoomPlayerId | null {
    if (this.peerPhones.loki?.conn === conn) return 'loki';
    if (this.peerPhones.manar?.conn === conn) return 'manar';
    return null;
  }

  private attachPeerPhoneConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as ClientToServerMessage;
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      const existingPlayer = this.findPlayerForConn(conn);
      if (existingPlayer && this.peerPhones[existingPlayer]) {
        this.peerPhones[existingPlayer].lastSeenAt = Date.now();
      }

      if (msg.type === 'phone:join') {
        const flags = this.getPeerConnectedFlags();
        let assigned: RoomPlayerId | null = null;
        if (msg.preferredPlayer === 'loki' && !flags.loki) assigned = 'loki';
        else if (msg.preferredPlayer === 'manar' && !flags.manar) assigned = 'manar';
        else if (!flags.manar) assigned = 'manar';
        else if (!flags.loki) assigned = 'loki';

        if (!assigned) {
          this.sendPeer(conn, {
            type: 'phone:error',
            code: this.code ?? '',
            message: `Both Loki & Manar already have phones in Room ${this.code ?? ''}.`,
          });
          return;
        }

        if (existingPlayer) {
          this.peerPhones[existingPlayer] = null;
        }
        this.peerPhones[assigned] = { conn, lastSeenAt: Date.now() };
        this.sendPeer(conn, {
          type: 'phone:joined',
          code: this.code ?? '',
          playerId: assigned,
          connected: this.getPeerConnectedFlags(),
          hud: this.latestHud ?? undefined,
        });
        this.emitPeerPhonesChanged();
        return;
      }

      if (!existingPlayer) return;

      if (msg.type === 'phone:switch') {
        const target: RoomPlayerId = msg.playerId === 'loki' ? 'loki' : 'manar';
        if (target === existingPlayer) return;
        const flags = this.getPeerConnectedFlags();
        if (flags[target]) {
          this.sendPeer(conn, {
            type: 'phone:error',
            code: this.code ?? '',
            message: `${target === 'loki' ? 'Loki' : 'Manar'} is already taken by another phone.`,
          });
          return;
        }
        this.peerPhones[existingPlayer] = null;
        this.peerPhones[target] = { conn, lastSeenAt: Date.now() };
        this.sendPeer(conn, {
          type: 'phone:joined',
          code: this.code ?? '',
          playerId: target,
          connected: this.getPeerConnectedFlags(),
          hud: this.latestHud ?? undefined,
        });
        this.emitPeerPhonesChanged();
        return;
      }

      if (msg.type === 'phone:input') {
        const cleaned = sanitizePhoneInput(msg.input);
        if (cleaned) {
          this.callbacks.onPhoneInput(existingPlayer, cleaned);
        }
        return;
      }

      if (msg.type === 'phone:command') {
        if (msg.command === 'pause' || msg.command === 'resume' || msg.command === 'start') {
          this.callbacks.onPhoneCommand(existingPlayer, msg.command);
        }
      }
    });

    const onDisconnect = () => {
      const pid = this.findPlayerForConn(conn);
      if (pid) {
        this.peerPhones[pid] = null;
        this.emitPeerPhonesChanged();
      }
    };
    conn.on('close', onDisconnect);
    conn.on('error', onDisconnect);
  }

  pushHud(hud: RoomHudSyncPayload, force = false): void {
    this.latestHud = hud;
    const now = performance.now();
    if (!force && now - this.lastHudSentAt < 180) return;
    this.lastHudSentAt = now;

    if (this.mode === 'ws') {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.code || !this.hostSecret) {
        return;
      }
      const msg: ClientToServerMessage = {
        type: 'host:state',
        code: this.code,
        hostSecret: this.hostSecret,
        hud,
      };
      this.ws.send(JSON.stringify(msg));
    } else if (this.mode === 'webrtc') {
      const msg: ServerToClientMessage = { type: 'room:hud', hud };
      this.sendPeer(this.peerPhones.loki?.conn, msg);
      this.sendPeer(this.peerPhones.manar?.conn, msg);
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
    }
    if (this.peerStaleTimer !== null) {
      clearInterval(this.peerStaleTimer);
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.peer) {
      for (const pid of ['loki', 'manar'] as const) {
        this.sendPeer(this.peerPhones[pid]?.conn, {
          type: 'room:closed',
          reason: 'Host game session ended.',
        });
      }
      this.peer.destroy();
      this.peer = null;
    }
  }
}
