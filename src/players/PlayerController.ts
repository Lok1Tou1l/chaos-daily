import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { PlayerInput } from '../core/types';
import { clamp, damp, lerpAngle } from '../utils/MathUtils';
import type { Player } from './Player';

const WALK_SPEED = 4.6;
const SPRINT_SPEED = 6.4;
const HEAVY_CARRY_SPEED = 2.9;

export class PlayerController {
  private stepTimers = new Map<string, number>();
  private bus: EventBus;

  constructor(bus: EventBus) {
    this.bus = bus;
  }

  update(player: Player, input: PlayerInput, dt: number, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }): void {
    const carrying = player.getCarryProp();
    const maxSpeed = carrying?.heavyCoop
      ? HEAVY_CARRY_SPEED
      : input.sprint
        ? SPRINT_SPEED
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

    // Desired movement vector for Rapier CharacterController (includes slight downward gravity to keep grounded)
    const desiredMovement = {
      x: player.velocity.x * dt,
      y: -9.8 * dt,
      z: player.velocity.z * dt,
    };

    player.controller.computeColliderMovement(player.collider, desiredMovement);
    const corrected = player.controller.computedMovement();
    const cur = player.body.translation();

    const nextX = clamp(cur.x + corrected.x, bounds.minX, bounds.maxX);
    const nextY = Math.max(0.55, cur.y + corrected.y);
    const nextZ = clamp(cur.z + corrected.z, bounds.minZ, bounds.maxZ);

    player.body.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });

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

  // Separate overlapping players gently if they get wedged
  separatePlayers(a: Player, b: Player): void {
    const posA = a.body.translation();
    const posB = b.body.translation();
    const dx = posB.x - posA.x;
    const dz = posB.z - posA.z;
    const dist = Math.hypot(dx, dz);
    const minDist = 0.64;
    if (dist > 0.001 && dist < minDist) {
      const push = (minDist - dist) * 0.35;
      const nx = (dx / dist) * push;
      const nz = (dz / dist) * push;
      a.body.setNextKinematicTranslation({ x: posA.x - nx, y: posA.y, z: posA.z - nz });
      b.body.setNextKinematicTranslation({ x: posB.x + nx, y: posB.y, z: posB.z + nz });
    }
  }
}
