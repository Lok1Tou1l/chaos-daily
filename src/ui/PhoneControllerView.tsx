import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import {
  ArrowLeft,
  Crown,
  Flame,
  Hand,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import {
  PEER_ROOM_PREFIX,
  ROOM_CODE_REGEX,
  type ClientToServerMessage,
  type PhoneInputPayload,
  type RoomCommandType,
  type RoomHudSyncPayload,
  type RoomPlayerId,
  type ServerToClientMessage,
} from '../core/roomProtocol';
import { resolveRoomTransport } from '../network/RoomTransport';

interface PhoneControllerViewProps {
  initialCode?: string;
  initialPlayer?: RoomPlayerId;
  onExitToGame: () => void;
}

export function PhoneControllerView({
  initialCode = '',
  initialPlayer,
  onExitToGame,
}: PhoneControllerViewProps) {
  const [roomInput, setRoomInput] = useState(initialCode.toUpperCase());
  const [preferredPlayer, setPreferredPlayer] = useState<RoomPlayerId>(initialPlayer ?? 'manar');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [assignedPlayer, setAssignedPlayer] = useState<RoomPlayerId>(initialPlayer ?? 'manar');
  const [slotsConnected, setSlotsConnected] = useState<Record<RoomPlayerId, boolean>>({
    loki: false,
    manar: false,
  });
  const [hud, setHud] = useState<RoomHudSyncPayload | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const inputRef = useRef<PhoneInputPayload>({
    moveX: 0,
    moveY: 0,
    interact: false,
    drop: false,
    contextualAction: false,
    sprint: false,
    seq: 0,
  });

  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const [pressedBtns, setPressedBtns] = useState({
    interact: false,
    drop: false,
    context: false,
    sprint: false,
  });
  const [sprintLatch, setSprintLatch] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const peerConnRef = useRef<DataConnection | null>(null);
  const joinTimeoutRef = useRef<number | null>(null);
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const activeCodeRef = useRef<string | null>(null);

  useEffect(() => {
    activeCodeRef.current = activeCode;
  }, [activeCode]);

  const cleanupTransport = useCallback(() => {
    if (joinTimeoutRef.current !== null) {
      clearTimeout(joinTimeoutRef.current);
      joinTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (peerConnRef.current) {
      peerConnRef.current.close();
      peerConnRef.current = null;
    }
    if (peerRef.current) {
      peerRef.current.destroy();
      peerRef.current = null;
    }
  }, []);

  const sendRaw = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return;
    }
    const conn = peerConnRef.current;
    if (conn && conn.open) {
      conn.send(msg);
    }
  }, []);

  const pushCurrentInput = useCallback(() => {
    const code = activeCodeRef.current;
    if (!code) return;
    inputRef.current.seq = (inputRef.current.seq ?? 0) + 1;
    sendRaw({
      type: 'phone:input',
      code,
      input: { ...inputRef.current },
    });
  }, [sendRaw]);

  const handleIncomingServerMsg = useCallback((msg: ServerToClientMessage) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'phone:joined') {
      if (joinTimeoutRef.current !== null) {
        clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      setConnecting(false);
      setActiveCode(msg.code);
      setAssignedPlayer(msg.playerId);
      setSlotsConnected(msg.connected);
      if (msg.hud) setHud(msg.hud);
      setStatusMsg(null);
    } else if (msg.type === 'phone:error') {
      if (joinTimeoutRef.current !== null) {
        clearTimeout(joinTimeoutRef.current);
        joinTimeoutRef.current = null;
      }
      setConnecting(false);
      setStatusMsg(msg.message);
    } else if (msg.type === 'room:phones') {
      setSlotsConnected(msg.connected);
    } else if (msg.type === 'room:hud') {
      setHud(msg.hud);
    } else if (msg.type === 'room:closed') {
      setConnecting(false);
      setActiveCode(null);
      setStatusMsg(msg.reason);
    }
  }, []);

  const connectAndJoin = useCallback(
    async (codeToJoin: string, pref: RoomPlayerId) => {
      const cleaned = codeToJoin.trim().toUpperCase();
      if (!ROOM_CODE_REGEX.test(cleaned)) {
        setStatusMsg('Enter the 4-character Room Code shown on the main screen.');
        return;
      }

      cleanupTransport();
      setConnecting(true);
      setStatusMsg(null);

      const resolved = await resolveRoomTransport();

      if (resolved.mode === 'ws' && resolved.wsUrl) {
        const ws = new WebSocket(resolved.wsUrl);
        wsRef.current = ws;

        ws.addEventListener('open', () => {
          const joinMsg: ClientToServerMessage = {
            type: 'phone:join',
            code: cleaned,
            preferredPlayer: pref,
          };
          ws.send(JSON.stringify(joinMsg));
        });

        ws.addEventListener('message', (ev) => {
          try {
            handleIncomingServerMsg(JSON.parse(String(ev.data)) as ServerToClientMessage);
          } catch {
            // Ignore malformed messages
          }
        });

        ws.addEventListener('close', () => {
          wsRef.current = null;
          setConnecting(false);
          if (activeCodeRef.current) {
            setActiveCode(null);
            setStatusMsg('Disconnected from room. Tap Connect to rejoin.');
          }
        });

        ws.addEventListener('error', () => {
          setConnecting(false);
          setStatusMsg('Unable to reach game room server.');
        });
        return;
      }

      // Serverless Vercel-Compatible WebRTC DataChannel mode (PeerJS)
      const peer = new Peer({
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
          ],
        },
      });
      peerRef.current = peer;

      joinTimeoutRef.current = window.setTimeout(() => {
        if (!activeCodeRef.current) {
          cleanupTransport();
          setConnecting(false);
          setStatusMsg(`Room ${cleaned} was not found. Make sure the game screen is open!`);
        }
      }, 10000);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_ROOM_PREFIX}${cleaned}`, { reliable: true });
        peerConnRef.current = conn;

        conn.on('open', () => {
          const joinMsg: ClientToServerMessage = {
            type: 'phone:join',
            code: cleaned,
            preferredPlayer: pref,
          };
          conn.send(joinMsg);
        });

        conn.on('data', (raw) => {
          handleIncomingServerMsg(raw as ServerToClientMessage);
        });

        conn.on('close', () => {
          peerConnRef.current = null;
          setConnecting(false);
          if (activeCodeRef.current) {
            setActiveCode(null);
            setStatusMsg('Disconnected from host. Tap Connect to rejoin.');
          }
        });

        conn.on('error', () => {
          setConnecting(false);
          setStatusMsg(`Unable to connect to Room ${cleaned}.`);
        });
      });

      peer.on('error', (err) => {
        const errType = (err as { type?: string }).type;
        cleanupTransport();
        setConnecting(false);
        setStatusMsg(
          errType === 'peer-unavailable'
            ? `Room ${cleaned} was not found. Make sure the game screen is open!`
            : 'Unable to reach peer signaling server. Check your connection.',
        );
      });
    },
    [cleanupTransport, handleIncomingServerMsg],
  );

  // Auto-join immediately if arriving from QR code (?join=XXXX)
  useEffect(() => {
    if (ROOM_CODE_REGEX.test(initialCode.trim().toUpperCase())) {
      void connectAndJoin(initialCode, initialPlayer ?? 'manar');
    }
    return () => {
      cleanupTransport();
    };
  }, [initialCode, initialPlayer, connectAndJoin, cleanupTransport]);

  // 30Hz input heartbeat while active + 2s idle keepalive ping
  useEffect(() => {
    if (!activeCode) return;
    const inputTimer = window.setInterval(() => {
      const i = inputRef.current;
      if (i.moveX !== 0 || i.moveY !== 0 || i.interact || i.drop || i.contextualAction) {
        pushCurrentInput();
      }
    }, 33);
    const pingTimer = window.setInterval(() => {
      sendRaw({ type: 'phone:ping', code: activeCode });
    }, 2000);
    return () => {
      clearInterval(inputTimer);
      clearInterval(pingTimer);
    };
  }, [activeCode, pushCurrentInput, sendRaw]);

  const sendCommand = (command: RoomCommandType) => {
    if (!activeCode) return;
    navigator.vibrate?.(15);
    sendRaw({ type: 'phone:command', code: activeCode, command });
  };

  const handleSwitchCharacter = (target: RoomPlayerId) => {
    if (!activeCode || target === assignedPlayer || slotsConnected[target]) return;
    navigator.vibrate?.(12);
    sendRaw({ type: 'phone:switch', code: activeCode, playerId: target });
  };

  const handleLeaveRoom = () => {
    cleanupTransport();
    setActiveCode(null);
    setHud(null);
    inputRef.current = {
      moveX: 0,
      moveY: 0,
      interact: false,
      drop: false,
      contextualAction: false,
      sprint: false,
    };
    setStickOffset({ x: 0, y: 0 });
  };

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const base = stickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;

    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(rawDy, rawDx);

    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;
    const normX = maxR > 0 ? knobX / maxR : 0;
    const normY = maxR > 0 ? knobY / maxR : 0;

    setStickOffset({ x: knobX, y: knobY });
    inputRef.current.moveX = normX;
    inputRef.current.moveY = normY;
    pushCurrentInput();
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setStickOffset({ x: 0, y: 0 });
    inputRef.current.moveX = 0;
    inputRef.current.moveY = 0;
    pushCurrentInput();
  };

  const setActionButton = (
    key: 'interact' | 'drop' | 'contextualAction' | 'sprint',
    uiKey: 'interact' | 'drop' | 'context' | 'sprint',
    down: boolean,
  ) => {
    if (down) {
      navigator.vibrate?.(key === 'drop' ? 18 : 10);
    }
    inputRef.current[key] = key === 'sprint' ? down || sprintLatch : down;
    setPressedBtns((prev) => ({ ...prev, [uiKey]: down }));
    pushCurrentInput();
  };

  const isLoki = assignedPlayer === 'loki';
  const myHud = hud?.players?.[assignedPlayer];

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  if (!activeCode) {
    return (
      <div className="flex min-h-[100dvh] w-screen flex-col items-center justify-center bg-[#1b162e] p-4 text-white">
        <div className="game-panel w-full max-w-md overflow-hidden rounded-3xl bg-[#241e3d]">
          <div className="flex items-center justify-between border-b-2 border-[#171326] bg-[#fff8eb] px-5 py-3.5 text-[#171326]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#171326] bg-[#fbbf24]">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <div className="font-display text-[11px] font-bold tracking-wider text-pink-600 uppercase">
                  Loki &amp; Manar · Wireless Pad
                </div>
                <h1 className="font-display text-xl leading-tight font-bold">
                  Join Co-op Room
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={onExitToGame}
              className="game-btn flex min-h-[44px] items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#171326]"
              title="Open full game on this screen"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Host</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void connectAndJoin(roomInput, preferredPlayer);
            }}
            className="space-y-4 p-5"
          >
            <div>
              <label
                htmlFor="room-code-field"
                className="mb-1.5 block text-xs font-extrabold tracking-wider text-[#fbbf24] uppercase"
              >
                4-Letter Room Code
              </label>
              <input
                id="room-code-field"
                type="text"
                maxLength={6}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                placeholder="K7M4"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="game-ticket w-full rounded-2xl bg-[#fff8eb] px-4 py-3 text-center font-display text-3xl font-bold tracking-[0.28em] text-[#171326] uppercase outline-none focus:ring-4 focus:ring-[#fbbf24]/50 tabular-nums"
              />
            </div>

            <div>
              <div className="mb-1.5 text-xs font-extrabold tracking-wider text-slate-300 uppercase">
                Choose Your Character
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPreferredPlayer('loki')}
                  className={`game-btn flex min-h-[54px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left ${
                    preferredPlayer === 'loki'
                      ? 'bg-[#fbbf24] text-[#171326]'
                      : 'bg-[#312952] text-white'
                  }`}
                >
                  <Crown className="h-5 w-5 shrink-0" />
                  <div>
                    <div className="font-display text-sm font-bold">Loki</div>
                    <div className="text-[10px] font-bold opacity-80">Player 1 · Gold</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPreferredPlayer('manar')}
                  className={`game-btn flex min-h-[54px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left ${
                    preferredPlayer === 'manar'
                      ? 'bg-[#f472b6] text-[#171326]'
                      : 'bg-[#312952] text-white'
                  }`}
                >
                  <Sparkles className="h-5 w-5 shrink-0" />
                  <div>
                    <div className="font-display text-sm font-bold">Manar</div>
                    <div className="text-[10px] font-bold opacity-80">Player 2 · Pink</div>
                  </div>
                </button>
              </div>
            </div>

            {statusMsg && (
              <div className="game-ticket rounded-2xl bg-[#ffe4e6] px-3.5 py-2.5 text-xs font-extrabold text-rose-900">
                {statusMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={connecting}
              className="game-btn flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#fbbf24] px-5 py-3 font-display text-base font-bold text-[#171326] hover:bg-[#fcd34d] disabled:opacity-60"
            >
              {connecting ? (
                <>
                  <RefreshCw className="h-5 w-5 animate-spin" />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <Play className="h-5 w-5 fill-current" />
                  <span>Connect Controller</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const otherPlayer: RoomPlayerId = isLoki ? 'manar' : 'loki';
  const canSwapChar = !slotsConnected[otherPlayer];

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-screen flex-col justify-between overflow-hidden bg-[#1b162e] text-white touch-none select-none">
      <header className="flex items-center justify-between gap-2 border-b-2 border-[#171326] bg-[#241e3d] px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canSwapChar}
            onClick={() => handleSwitchCharacter(otherPlayer)}
            title={canSwapChar ? `Tap to switch to ${otherPlayer}` : 'Partner slot occupied'}
            className={`game-btn flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1 font-display text-xs font-bold text-[#171326] ${
              isLoki ? 'bg-[#fbbf24]' : 'bg-[#f472b6]'
            } disabled:opacity-95`}
          >
            {isLoki ? <Crown className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>{isLoki ? 'Loki' : 'Manar'}</span>
            {canSwapChar && <span className="text-[10px] opacity-75">⇄</span>}
          </button>

          <div className="game-ticket rounded-xl bg-[#fff8eb] px-2.5 py-1 text-[11px] font-extrabold text-[#171326] tabular-nums">
            <span>{activeCode}</span>
            {hud && <span className="ml-1.5 text-pink-600">· {formatTime(hud.elapsedSeconds)}</span>}
          </div>
        </div>

        <div className="hidden min-w-0 flex-1 truncate text-center text-xs font-extrabold sm:block">
          {myHud?.promptText ? (
            <span className="rounded-lg border-2 border-[#171326] bg-[#fef3c7] px-2.5 py-1 text-[#171326]">
              {myHud.promptText}
            </span>
          ) : myHud?.heldItem ? (
            <span className="text-[#fbbf24]">Holding: {myHud.heldItem}</span>
          ) : (
            <span className="text-slate-300">{hud?.episodeTitle ?? 'Connected & Ready'}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {hud && (hud.phase === 'title' || hud.phase === 'join') && (
            <button
              type="button"
              onClick={() => sendCommand('start')}
              className="game-btn flex min-h-[40px] items-center gap-1 rounded-xl bg-[#fbbf24] px-3 py-1 font-display text-xs font-bold text-[#171326]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Start</span>
            </button>
          )}
          {hud && hud.phase === 'playing' && (
            <button
              type="button"
              onClick={() => sendCommand('pause')}
              aria-label="Pause Game"
              className="game-btn flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-[#fff8eb] text-[#171326]"
            >
              <Pause className="h-4 w-4" />
            </button>
          )}
          {hud && hud.phase === 'paused' && (
            <button
              type="button"
              onClick={() => sendCommand('resume')}
              className="game-btn flex min-h-[40px] items-center gap-1 rounded-xl bg-[#34d399] px-3 py-1 font-display text-xs font-bold text-[#171326]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Resume</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLeaveRoom}
            aria-label="Leave Room"
            className="game-btn flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-[#312952] text-slate-200"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="px-3 pt-2 text-center sm:hidden">
        <div className="game-ticket inline-flex max-w-full items-center gap-2 truncate rounded-xl bg-[#fff8eb] px-3 py-1 text-xs font-extrabold text-[#171326]">
          {myHud?.promptText ? (
            <>
              <Users className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span className="truncate">{myHud.promptText}</span>
            </>
          ) : (
            <span className="truncate">
              {myHud?.heldItem ? `Holding: ${myHud.heldItem}` : hud?.roomName ?? 'Ready to Play'}
            </span>
          )}
        </div>
      </div>

      <main className="flex flex-1 flex-col items-center justify-around gap-4 px-4 py-3 landscape:flex-row landscape:justify-between landscape:px-8">
        <div className="flex flex-col items-center gap-2">
          <div
            ref={stickBaseRef}
            onPointerDown={(e) => {
              if (stickPointerId.current !== null) return;
              stickPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateStickFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              updateStickFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              e.currentTarget.releasePointerCapture(e.pointerId);
              resetStick();
            }}
            onPointerCancel={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              resetStick();
            }}
            className="game-panel relative flex h-44 w-44 items-center justify-center rounded-full bg-[#241e3d] touch-none sm:h-48 sm:w-48"
          >
            <div className="pointer-events-none absolute inset-4 rounded-full border-2 border-dashed border-white/15" />
            <div className="pointer-events-none absolute h-0.5 w-24 bg-white/10" />
            <div className="pointer-events-none absolute h-24 w-0.5 bg-white/10" />

            <div
              style={{
                transform: `translate3d(${stickOffset.x}px, ${stickOffset.y}px, 0)`,
              }}
              className={`pointer-events-none flex h-20 w-20 items-center justify-center rounded-full border-[3px] border-[#171326] shadow-[0_5px_0_#171326] ${
                isLoki ? 'bg-[#fbbf24]' : 'bg-[#f472b6]'
              }`}
            >
              <div className="h-8 w-8 rounded-full border-2 border-[#171326]/25 bg-[#fff8eb]/75" />
            </div>
          </div>
          <span className="text-[11px] font-extrabold tracking-wider text-slate-300 uppercase">
            Move Stick
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setActionButton('interact', 'interact', true);
            }}
            onPointerUp={() => setActionButton('interact', 'interact', false)}
            onPointerCancel={() => setActionButton('interact', 'interact', false)}
            className={`game-btn flex h-24 w-32 flex-col items-center justify-center gap-1 rounded-3xl px-2 touch-none sm:h-28 sm:w-36 ${
              isLoki ? 'bg-[#fbbf24] text-[#171326]' : 'bg-[#f472b6] text-[#171326]'
            } ${pressedBtns.interact ? 'translate-y-[3px] !shadow-[0_1px_0_#171326]' : ''}`}
          >
            <Hand className="h-7 w-7 stroke-[2.5]" />
            <span className="font-display text-sm font-bold">
              {myHud?.promptText && !myHud.promptCoop ? 'Use / Grab' : 'Grab / Use'}
            </span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setActionButton('contextualAction', 'context', true);
            }}
            onPointerUp={() => setActionButton('contextualAction', 'context', false)}
            onPointerCancel={() => setActionButton('contextualAction', 'context', false)}
            className={`game-btn flex h-24 w-32 flex-col items-center justify-center gap-1 rounded-3xl bg-[#34d399] px-2 text-[#171326] touch-none sm:h-28 sm:w-36 ${
              pressedBtns.context ? 'translate-y-[3px] !shadow-[0_1px_0_#171326]' : ''
            }`}
          >
            <Flame className="h-7 w-7 stroke-[2.5]" />
            <span className="font-display text-sm font-bold">Hold Co-op</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setActionButton('drop', 'drop', true);
            }}
            onPointerUp={() => setActionButton('drop', 'drop', false)}
            onPointerCancel={() => setActionButton('drop', 'drop', false)}
            className={`game-btn flex h-20 w-32 flex-col items-center justify-center gap-1 rounded-3xl bg-[#fb7185] px-2 text-[#171326] touch-none sm:h-24 sm:w-36 ${
              pressedBtns.drop ? 'translate-y-[3px] !shadow-[0_1px_0_#171326]' : ''
            }`}
          >
            <Send className="h-6 w-6 stroke-[2.5]" />
            <span className="font-display text-sm font-bold">Throw</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !sprintLatch;
              setSprintLatch(next);
              inputRef.current.sprint = next;
              navigator.vibrate?.(10);
              pushCurrentInput();
            }}
            className={`game-btn flex h-20 w-32 flex-col items-center justify-center gap-1 rounded-3xl px-2 touch-none sm:h-24 sm:w-36 ${
              sprintLatch
                ? 'bg-[#fef3c7] text-[#171326]'
                : 'bg-[#fff8eb] text-[#171326]'
            }`}
          >
            <Zap className={`h-6 w-6 stroke-[2.5] ${sprintLatch ? 'fill-amber-400 text-amber-600' : ''}`} />
            <span className="font-display text-sm font-bold">
              {sprintLatch ? 'Dash: ON' : 'Dash: OFF'}
            </span>
          </button>
        </div>
      </main>

      <footer className="pb-2 text-center text-[10px] font-bold text-slate-400 portrait:block landscape:hidden">
        Tip: Rotate sideways for dual-thumb couch grip
      </footer>
    </div>
  );
}
