export type PlayerId = 'loki' | 'manar';

export type EpisodeId = 'breakfast' | 'minishop';

export type InputDeviceType =
  | 'keyboard_wasd'
  | 'keyboard_arrows'
  | 'gamepad_0'
  | 'gamepad_1'
  | 'phone';

export interface PlayerInput {
  moveX: number;
  moveY: number;
  interact: boolean;
  interactJustPressed: boolean;
  drop: boolean;
  dropJustPressed: boolean;
  contextualAction: boolean;
  contextualActionJustPressed: boolean;
  sprint: boolean;
}

export interface DeviceAssignment {
  loki: InputDeviceType;
  manar: InputDeviceType;
}

export type GamePhase = 'title' | 'join' | 'playing' | 'paused' | 'victory';

export interface ObjectiveItem {
  id: string;
  title: string;
  detail: string;
  completed: boolean;
  active: boolean;
  progress?: number; // 0..1 optional progress
  coopHint?: string;
}

export interface DialogueLine {
  id: string;
  speaker: 'Loki' | 'Manar' | 'Kitchen';
  text: string;
  duration: number;
}

export interface PlayerPromptInfo {
  playerId: PlayerId;
  text: string;
  actionKey: string;
  screenX: number;
  screenY: number;
  visible: boolean;
  isCoop?: boolean;
}

export interface ChaosStats {
  elapsedSeconds: number;
  throwsMade: number;
  itemsDropped: number;
  coopActionsCompleted: number;
  kitchenMessCount: number;
  bestTimeSeconds: number | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  episodeId: EpisodeId;
  episodeTitle: string;
  roomName: string;
  objectives: ObjectiveItem[];
  prompts: Record<PlayerId, PlayerPromptInfo>;
  lokiHeldItem: string | null;
  manarHeldItem: string | null;
  dialogue: DialogueLine | null;
  stats: ChaosStats;
  connectedGamepads: number[];
  roomCode: string | null;
  phoneConnected: Record<PlayerId, boolean>;
  disconnectedWarning: string | null;
  debugEnabled: boolean;
  debugInfo?: {
    fps: number;
    bodyCount: number;
    cameraZone: string;
    lokiPos: string;
    manarPos: string;
  };
}

export interface Interactable {
  readonly id: string;
  readonly label: string;
  readonly priority: number;
  getPosition(): { x: number; y: number; z: number };
  canInteract(playerId: PlayerId): boolean;
  interact(playerId: PlayerId): void;
  getPrompt(playerId: PlayerId): string;
}
