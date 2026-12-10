import type * as THREE from 'three';
import type { PhysicsProp } from '../physics/PhysicsObject';
import type { Player } from '../players/Player';
import type { EpisodeId, ObjectiveItem, PlayerId } from './types';

export interface EpisodeUpdateResult {
  isVictory: boolean;
  objectives: ObjectiveItem[];
  contextPromptLoki: string | null;
  contextPromptManar: string | null;
}

export interface GameEpisode {
  readonly id: EpisodeId;
  readonly title: string;
  readonly subtitle: string;
  readonly props: PhysicsProp[];
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly spawnLoki: THREE.Vector3;
  readonly spawnManar: THREE.Vector3;
  setPlayersRef(players: Record<PlayerId, Player>): void;
  update(
    dt: number,
    loki: Player,
    manar: Player,
    lokiContextHeld: boolean,
    manarContextHeld: boolean,
  ): EpisodeUpdateResult;
  reset(): void;
  dispose(): void;
}
