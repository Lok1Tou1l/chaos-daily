import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { PlayerId } from '../core/types';
import type { CarrierState } from '../physics/CarrySystem';
import type { PhysicsProp } from '../physics/PhysicsObject';
import {
  COLLISION_GROUP_PLAYER,
  COLLISION_GROUP_PROP,
  COLLISION_GROUP_WORLD,
  makeCollisionGroups,
  type PhysicsWorld,
} from '../physics/PhysicsWorld';
import { CharacterAnimator } from './CharacterAnimator';
import { type CharacterRig, createCharacterRig } from './CharacterFactory';

const CAPSULE_CENTER_Y = 0.59;

export class Player implements CarrierState {
  readonly id: PlayerId;
  readonly displayName: string;
  readonly rig: CharacterRig;
  readonly animator: CharacterAnimator;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly controller: RAPIER.KinematicCharacterController;
  readonly spawnPos: THREE.Vector3;

  velocity = new THREE.Vector3();
  facingYaw = 0;
  isHoldingAction = false;
  private carriedProp: PhysicsProp | null = null;
  private pendingPos = new THREE.Vector3();
  private cachedPos = new THREE.Vector3();

  constructor(
    id: PlayerId,
    displayName: string,
    spawnPos: THREE.Vector3,
    physics: PhysicsWorld,
    scene: THREE.Scene,
  ) {
    this.id = id;
    this.displayName = displayName;
    this.spawnPos = spawnPos.clone();
    this.pendingPos.copy(spawnPos);

    this.rig = createCharacterRig(id);
    this.rig.root.position.copy(spawnPos);
    scene.add(this.rig.root);

    this.animator = new CharacterAnimator(this.rig);

    const RAPIER = physics.RAPIER;
    // Capsule center at y + 0.59 (halfHeight 0.25 + radius 0.34 = 0.59 from bottom)
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawnPos.x,
      spawnPos.y + CAPSULE_CENTER_Y,
      spawnPos.z,
    );
    this.body = physics.world.createRigidBody(bodyDesc);

    const colDesc = RAPIER.ColliderDesc.capsule(0.25, 0.34)
      .setCollisionGroups(
        makeCollisionGroups(
          COLLISION_GROUP_PLAYER,
          COLLISION_GROUP_WORLD | COLLISION_GROUP_PLAYER | COLLISION_GROUP_PROP,
        ),
      );
    this.collider = physics.world.createCollider(colDesc, this.body);

    this.controller = physics.world.createCharacterController(0.02);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setCharacterMass(38);
    this.controller.setSlideEnabled(true);
    this.controller.disableAutostep();
  }

  getPosition(): THREE.Vector3 {
    this.cachedPos.copy(this.pendingPos);
    return this.cachedPos;
  }

  setPendingTranslation(x: number, centerY: number, z: number): void {
    this.pendingPos.set(x, Math.max(0, centerY - CAPSULE_CENTER_Y), z);
    this.body.setNextKinematicTranslation({ x, y: centerY, z });
  }

  getCapsuleCenterY(): number {
    return CAPSULE_CENTER_Y;
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  setCarryProp(prop: PhysicsProp | null): void {
    this.carriedProp = prop;
  }

  getCarryProp(): PhysicsProp | null {
    return this.carriedProp;
  }

  resetToSpawn(): void {
    this.velocity.set(0, 0, 0);
    this.facingYaw = 0;
    this.carriedProp = null;
    this.isHoldingAction = false;
    this.pendingPos.copy(this.spawnPos);
    this.body.setTranslation(
      { x: this.spawnPos.x, y: this.spawnPos.y + CAPSULE_CENTER_Y, z: this.spawnPos.z },
      true,
    );
    this.syncVisual(0);
  }

  syncVisual(dt: number): void {
    const t = this.body.translation();
    this.pendingPos.set(t.x, Math.max(0, t.y - CAPSULE_CENTER_Y), t.z);
    this.rig.root.position.copy(this.pendingPos);
    this.rig.bodyGroup.rotation.y = this.facingYaw;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const activelyCarrying =
      this.carriedProp !== null &&
      (!this.carriedProp.heavyCoop || this.carriedProp.coopHolders.size >= 2);
    this.animator.update(dt, speed, activelyCarrying, this.isHoldingAction);
  }
}
