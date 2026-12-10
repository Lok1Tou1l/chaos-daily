import { ROOM_CODE_ALPHABET, type PhoneInputPayload, type RoomTransportMode } from '../core/roomProtocol';

export interface ResolvedTransport {
  mode: RoomTransportMode;
  wsUrl?: string;
}

export function normalizeWsUrl(rawBase: string): string {
  const trimmed = rawBase.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    return trimmed.endsWith('/ws/rooms') ? trimmed : `${trimmed}/ws/rooms`;
  }
  if (trimmed.startsWith('https://')) {
    const ws = `wss://${trimmed.slice('https://'.length)}`;
    return ws.endsWith('/ws/rooms') ? ws : `${ws}/ws/rooms`;
  }
  if (trimmed.startsWith('http://')) {
    const ws = `ws://${trimmed.slice('http://'.length)}`;
    return ws.endsWith('/ws/rooms') ? ws : `${ws}/ws/rooms`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${trimmed}/ws/rooms`;
}

export async function resolveRoomTransport(): Promise<ResolvedTransport> {
  const customWs = import.meta.env.VITE_WS_URL as string | undefined;
  if (customWs && customWs.trim().length > 0) {
    return { mode: 'ws', wsUrl: normalizeWsUrl(customWs) };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1200);
    const res = await fetch('/api/health', {
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { ok?: boolean; ws?: boolean };
      if (data.ok && data.ws) {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return {
          mode: 'ws',
          wsUrl: `${proto}//${window.location.host}/ws/rooms`,
        };
      }
    }
  } catch {
    // No stateful Node WebSocket backend (e.g. static Vercel hosting) -> fall back to PeerJS WebRTC
  }

  return { mode: 'webrtc' };
}

export function generateClientRoomCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function sanitizePhoneInput(raw: unknown): PhoneInputPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const clamp = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;

  return {
    moveX: clamp(obj.moveX),
    moveY: clamp(obj.moveY),
    interact: Boolean(obj.interact),
    drop: Boolean(obj.drop),
    contextualAction: Boolean(obj.contextualAction),
    sprint: Boolean(obj.sprint),
    seq: typeof obj.seq === 'number' && Number.isFinite(obj.seq) ? obj.seq : undefined,
  };
}
