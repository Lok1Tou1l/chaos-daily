import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Interactable, PlayerId } from '../core/types';
import {
  COLLISION_GROUP_CARRIED,
  COLLISION_GROUP_PLAYER,
  COLLISION_GROUP_PROP,
  COLLISION_GROUP_WORLD,
  makeCollisionGroups,
  type PhysicsWorld,
} from './PhysicsWorld';

export interface PhysicsPropOptions {
  id: string;
  label: string;
  mesh: THREE.Object3D;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  spawnPos: THREE.Vector3;
  carryOffset?: THREE.Vector3;
  throwStrength?: number;
  heavyCoop?: boolean;
  onPickup?: (playerId: PlayerId) => void;
}

export class PhysicsProp implements Interactable {
  readonly id: string;
  readonly label: string;
  readonly priority: number;
  readonly mesh: THREE.Object3D;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly spawnPos: THREE.Vector3;
  readonly carryOffset: THREE.Vector3;
  readonly throwStrength: number;
  readonly heavyCoop: boolean;

  heldBy: PlayerId | null = null;
  coopHolders = new Set<PlayerId>();
  lockedStation: string | null = null;
  private physics: PhysicsWorld;
  private onPickup?: (playerId: PlayerId) => void;
  private onRequestCarry?: (prop: PhysicsProp, playerId: PlayerId) => void;

  constructor(
    physics: PhysicsWorld,
    opts: PhysicsPropOptions,
    onRequestCarry?: (prop: PhysicsProp, playerId: PlayerId) => void,
  ) {
    this.physics = physics;
    this.id = opts.id;
    this.label = opts.label;
    this.priority = opts.heavyCoop ? 1 : 2;
    this.mesh = opts.mesh;
    this.body = opts.body;
    this.collider = opts.collider;
    this.spawnPos = opts.spawnPos.clone();
    this.carryOffset = opts.carryOffset ? opts.carryOffset.clone() : new THREE.Vector3(0, 0.78, 0.56);
    this.throwStrength = opts.throwStrength ?? 7.8;
    this.heavyCoop = Boolean(opts.heavyCoop);
    this.onPickup = opts.onPickup;
    this.onRequestCarry = onRequestCarry;
  }

  getPosition(): { x: number; y: number; z: number } {
    const t = this.body.translation();
    return { x: t.x, y: t.y, z: t.z };
  }

  canInteract(playerId: PlayerId): boolean {
    if (this.lockedStation) return false;
    if (this.heavyCoop) {
      return this.coopHolders.size < 2 && !this.coopHolders.has(playerId);
    }
    return this.heldBy === null;
  }

  getPrompt(playerId: PlayerId): string {
    if (this.heavyCoop) {
      if (this.coopHolders.has(playerId)) return `Drop ${this.label}`;
      if (this.coopHolders.size === 1) return `Help carry ${this.label}`;
      return `Grab ${this.label} (2-Player)`;
    }
    return `Pick up ${this.label}`;
  }

  interact(playerId: PlayerId): void {
    this.onRequestCarry?.(this, playerId);
    this.onPickup?.(playerId);
  }

  setCarriedState(carried: boolean): void {
    const RAPIER = this.physics.RAPIER;
    if (carried) {
      this.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.collider.setSensor(true);
      this.collider.setCollisionGroups(
        makeCollisionGroups(COLLISION_GROUP_CARRIED, COLLISION_GROUP_WORLD),
      );
    } else {
      this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      this.collider.setSensor(false);
      this.collider.setCollisionGroups(
        makeCollisionGroups(
          COLLISION_GROUP_PROP,
          COLLISION_GROUP_WORLD | COLLISION_GROUP_PLAYER | COLLISION_GROUP_PROP,
        ),
      );
    }
  }

  resetToSpawn(): void {
    this.heldBy = null;
    this.coopHolders.clear();
    this.lockedStation = null;
    this.setCarriedState(false);
    this.body.setTranslation(
      { x: this.spawnPos.x, y: this.spawnPos.y, z: this.spawnPos.z },
      true,
    );
    this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.syncVisual();
  }

  syncVisual(): void {
    const t = this.body.translation();
    const r = this.body.rotation();
    this.mesh.position.set(t.x, t.y, t.z);
    this.mesh.quaternion.set(r.x, r.y, r.z, r.w);

    // Recovery volume check: if prop falls out of apartment, pop it back to spawn
    if (t.y < -1.2 || Math.abs(t.x) > 16 || Math.abs(t.z) > 14) {
      this.resetToSpawn();
    }
  }
}
