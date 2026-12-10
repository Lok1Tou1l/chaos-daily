import type { EventBus } from '../core/EventBus';
import type { PlayerInput } from '../core/types';
import {
  COLLISION_GROUP_PLAYER,
  COLLISION_GROUP_PROP,
  COLLISION_GROUP_WORLD,
  makeCollisionGroups,
} from '../physics/PhysicsWorld';
import { clamp, damp, lerpAngle } from '../utils/MathUtils';
import type { Player } from './Player';

const WALK_SPEED = 4.6;
const SPRINT_SPEED = 6.4;
const SINGLE_CARRY_SPEED = 4.35;
const HEAVY_CARRY_SPEED = 3.0;

// Collide with static world + dynamic floor props, but NOT carried props (0x0008)
// and handle player-vs-player cleanly via post-move separation re-checked against static walls.
const MOVE_FILTER_GROUPS = makeCollisionGroups(
  COLLISION_GROUP_PLAYER,
  COLLISION_GROUP_WORLD | COLLISION_GROUP_PROP,
);

const WORLD_ONLY_FILTER_GROUPS = makeCollisionGroups(
  COLLISION_GROUP_PLAYER,
  COLLISION_GROUP_WORLD,
);

export class PlayerController {
  private stepTimers = new Map<string, number>();
  private bus: EventBus;

  constructor(bus: EventBus) {
    this.bus = bus;
  }

  update(
    player: Player,
    input: PlayerInput,
    dt: number,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  ): void {
    const carrying = player.getCarryProp();
    const isHeavyActive = Boolean(carrying?.heavyCoop && carrying.coopHolders.size >= 2);
    const isLightCarry = Boolean(carrying && !carrying.heavyCoop);

    const maxSpeed = isHeavyActive
      ? HEAVY_CARRY_SPEED
      : input.sprint
        ? isLightCarry
          ? SPRINT_SPEED * 0.9
          : SPRINT_SPEED
        : isLightCarry
          ? SINGLE_CARRY_SPEED
          : WALK_SPEED;

    const targetVx = input.moveX * maxSpeed;
    const targetVz = input.moveY * maxSpeed;

    const accel = Math.hypot(input.moveX, input.moveY) > 0.05 ? 16 : 18;
    player.velocity.x = damp(player.velocity.x, targetVx, accel, dt);
    player.velocity.z = damp(player.velocity.z, targetVz, accel, dt);

    // Facing rotation toward movement direction
    const moveMag = Math.hypot(input.moveX, input.moveY);
    if (moveMag > 0.12) {
      const desiredYaw = Math.atan2(input.moveX, input.moveY);
      player.facingYaw = lerpAngle(player.facingYaw, desiredYaw, 15, dt);
    }

    // Flat floor movement vector; exclude carried props & player skin lock
    const desiredMovement = {
      x: player.velocity.x * dt,
      y: 0,
      z: player.velocity.z * dt,
    };

    player.controller.computeColliderMovement(
      player.collider,
      desiredMovement,
      undefined,
      MOVE_FILTER_GROUPS,
    );
    const corrected = player.controller.computedMovement();
    const cur = player.body.translation();
    const centerY = player.getCapsuleCenterY();

    const nextX = clamp(cur.x + corrected.x, bounds.minX, bounds.maxX);
    const nextZ = clamp(cur.z + corrected.z, bounds.minZ, bounds.maxZ);

    player.setPendingTranslation(nextX, centerY, nextZ);

    // Subtle footstep audio cadence
    const speed = Math.hypot(player.velocity.x, player.velocity.z);
    if (speed > 1.2) {
      const prevT = (this.stepTimers.get(player.id) ?? 0) + dt * (speed / 3.8);
      if (prevT >= 0.34) {
        this.stepTimers.set(player.id, 0);
        this.bus.emit('audio:sfx', { name: 'step', volume: 0.7 });
      } else {
        this.stepTimers.set(player.id, prevT);
      }
    }
  }

  // Separate overlapping players using their planned post-collision positions,
  // then re-validate against static world walls so players never push each other into counters.
  separatePlayers(
    a: Player,
    b: Player,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  ): void {
    const posA = a.getPosition();
    const posB = b.getPosition();
    const dx = posB.x - posA.x;
    const dz = posB.z - posA.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 0.7;

    if (dist > 0.0001 && dist < minDist) {
      const push = (minDist - dist) * 0.5;
      const nx = (dx / dist) * push;
      const nz = (dz / dist) * push;

      const curA = a.body.translation();
      const curB = b.body.translation();
      const targetAx = posA.x - nx;
      const targetAz = posA.z - nz;
      const targetBx = posB.x + nx;
      const targetBz = posB.z + nz;

      a.controller.computeColliderMovement(
        a.collider,
        { x: targetAx - curA.x, y: 0, z: targetAz - curA.z },
        undefined,
        WORLD_ONLY_FILTER_GROUPS,
      );
      const fixA = a.controller.computedMovement();
      a.setPendingTranslation(
        clamp(curA.x + fixA.x, bounds.minX, bounds.maxX),
        a.getCapsuleCenterY(),
        clamp(curA.z + fixA.z, bounds.minZ, bounds.maxZ),
      );

      b.controller.computeColliderMovement(
        b.collider,
        { x: targetBx - curB.x, y: 0, z: targetBz - curB.z },
        undefined,
        WORLD_ONLY_FILTER_GROUPS,
      );
      const fixB = b.controller.computedMovement();
      b.setPendingTranslation(
        clamp(curB.x + fixB.x, bounds.minX, bounds.maxX),
        b.getCapsuleCenterY(),
        clamp(curB.z + fixB.z, bounds.minZ, bounds.maxZ),
      );
    }
  }
}
