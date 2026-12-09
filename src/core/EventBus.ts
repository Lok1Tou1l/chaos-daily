import type { DialogueLine, PlayerId } from './types';

export interface GameEvents {
  'dialogue:show': DialogueLine;
  'audio:sfx': {
    name:
      | 'pickup'
      | 'drop'
      | 'throw'
      | 'sizzle'
      | 'ding'
      | 'switch'
      | 'clatter'
      | 'coop'
      | 'victory'
      | 'error'
      | 'step';
    volume?: number;
  };
  'chaos:bump': { type: 'throw' | 'drop' | 'mess' | 'coop'; points?: number };
  'camera:shake': { intensity: number; duration: number };
  'player:reaction': { playerId: PlayerId; kind: 'strain' | 'happy' | 'oops' };
  'gamepad:changed': { connectedIndices: number[]; disconnectedIndex?: number };
}

type Listener<T> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<keyof GameEvents, Set<Listener<never>>>();

  on<K extends keyof GameEvents>(event: K, fn: Listener<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Listener<never>);
    return () => {
      set?.delete(fn as Listener<never>);
    };
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((fn) => {
      (fn as Listener<GameEvents[K]>)(payload);
    });
  }

  clear(): void {
    this.listeners.clear();
  }
}
