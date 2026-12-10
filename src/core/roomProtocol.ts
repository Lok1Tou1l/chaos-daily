import type { EpisodeId, GamePhase, PlayerId } from './types';

export type RoomPlayerId = PlayerId;

export type RoomTransportMode = 'ws' | 'webrtc';

export interface PhoneInputPayload {
  moveX: number;
  moveY: number;
  interact: boolean;
  drop: boolean;
  contextualAction: boolean;
  sprint: boolean;
  seq?: number;
}

export interface RoomHudPlayerSync {
  heldItem: string | null;
  promptText: string | null;
  promptCoop?: boolean;
}

export interface RoomHudSyncPayload {
  phase: GamePhase;
  episodeId: EpisodeId;
  episodeTitle: string;
  roomName: string;
  elapsedSeconds: number;
  players: Record<RoomPlayerId, RoomHudPlayerSync>;
}

export type RoomCommandType = 'pause' | 'resume' | 'start';

export type ClientToServerMessage =
  | { type: 'host:create'; preferredCode?: string; hud?: RoomHudSyncPayload }
  | { type: 'host:state'; code: string; hostSecret: string; hud: RoomHudSyncPayload }
  | { type: 'phone:join'; code: string; preferredPlayer?: RoomPlayerId }
  | { type: 'phone:switch'; code: string; playerId: RoomPlayerId }
  | { type: 'phone:input'; code: string; input: PhoneInputPayload }
  | { type: 'phone:command'; code: string; command: RoomCommandType }
  | { type: 'phone:ping'; code: string };

export type ServerToClientMessage =
  | { type: 'host:created'; code: string; hostSecret: string }
  | { type: 'room:phones'; code: string; connected: Record<RoomPlayerId, boolean> }
  | { type: 'phone:input'; playerId: RoomPlayerId; input: PhoneInputPayload }
  | { type: 'phone:command'; playerId: RoomPlayerId; command: RoomCommandType }
  | {
      type: 'phone:joined';
      code: string;
      playerId: RoomPlayerId;
      connected: Record<RoomPlayerId, boolean>;
      hud?: RoomHudSyncPayload;
    }
  | { type: 'phone:error'; code: string; message: string }
  | { type: 'room:hud'; hud: RoomHudSyncPayload }
  | { type: 'room:closed'; reason: string };

export const ROOM_CODE_REGEX = /^[A-Z0-9]{4,6}$/;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PEER_ROOM_PREFIX = 'lm-chaos-room-';
