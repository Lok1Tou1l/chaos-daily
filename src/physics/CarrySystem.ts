import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { PlayerId } from '../core/types';
import { damp } from '../utils/MathUtils';
import type { PhysicsProp } from './PhysicsObject';

const _targetPos = new THREE.Vector3();
const _targetQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _forward = new THREE.Vector3();

export interface CarrierState {
  getPosition(): THREE.Vector3;
  getFacingYaw(): number;
  setCarryProp(prop: PhysicsProp | null): void;
  getCarryProp(): PhysicsProp | null;
}

export class CarrySystem {
  private bus: EventBus;
  private carriers = new Map<PlayerId, CarrierState>();
  private coopCarriedProps = new Set<PhysicsProp>();

  constructor(bus: EventBus) {
    this.bus = bus;
  }

  registerCarrier(playerId: PlayerId, carrier: CarrierState): void {
    this.carriers.set(playerId, carrier);
  }

  tryPickUp(prop: PhysicsProp, playerId: PlayerId): boolean {
    const carrier = this.carriers.get(playerId);
    if (!carrier) return false;
    if (carrier.getCarryProp()) return false;

    if (prop.heavyCoop) {
      if (prop.coopHolders.has(playerId) || prop.coopHolders.size >= 2) return false;
      prop.coopHolders.add(playerId);
      carrier.setCarryProp(prop);

      if (prop.coopHolders.size === 1) {
        this.bus.emit('audio:sfx', { name: 'error', volume: 0.7 });
        this.bus.emit('player:reaction', { playerId, kind: 'strain' });
        this.bus.emit('dialogue:show', {
          id: `heavy-one-${Date.now()}`,
          speaker: playerId === 'loki' ? 'Loki' : 'Manar',
          text:
            playerId === 'loki'
              ? "Oof! It's heavy—Manar, grab the other side!"
              : "Too heavy solo! Loki, help me lift this!",
          duration: 3.0,
        });
      } else if (prop.coopHolders.size === 2) {
        prop.setCarriedState(true);
        this.coopCarriedProps.add(prop);
        this.bus.emit('audio:sfx', { name: 'coop', volume: 1 });
        this.bus.emit('chaos:bump', { type: 'coop' });
        this.bus.emit('dialogue:show', {
          id: `heavy-two-${Date.now()}`,
          speaker: playerId === 'loki' ? 'Loki' : 'Manar',
          text: 'Teamwork! Watch the doorway!',
          duration: 2.5,
        });
      }
      return true;
    }

    if (prop.heldBy !== null) return false;
    prop.heldBy = playerId;
    prop.lockedStation = null;
    prop.setCarriedState(true);
    carrier.setCarryProp(prop);
    this.bus.emit('audio:sfx', { name: 'pickup', volume: 0.9 });
    return true;
  }

  releaseProp(playerId: PlayerId, throwProp: boolean): PhysicsProp | null {
    const carrier = this.carriers.get(playerId);
    if (!carrier) return null;
    const prop = carrier.getCarryProp();
    if (!prop) return null;

    carrier.setCarryProp(null);

    if (prop.heavyCoop) {
      prop.coopHolders.delete(playerId);
      if (prop.coopHolders.size < 2) {
        this.coopCarriedProps.delete(prop);
        prop.setCarriedState(false);
        this.bus.emit('audio:sfx', { name: 'drop', volume: 0.9 });
      }
      return prop;
    }

    prop.heldBy = null;
    prop.setCarriedState(false);

    const carrierPos = carrier.getPosition();
    const yaw = carrier.getFacingYaw();
    _forward.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();

    // Pull release position slightly closer to player hands if near walls/furniture
    const curT = prop.body.translation();
    const dx = curT.x - carrierPos.x;
    const dz = curT.z - carrierPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.45) {
      prop.body.setTranslation(
        {
          x: carrierPos.x + _forward.x * 0.44,
          y: Math.max(0.55, carrierPos.y + 0.68),
          z: carrierPos.z + _forward.z * 0.44,
        },
        true,
      );
    }

    if (throwProp) {
      const str = prop.throwStrength;
      prop.body.setLinvel(
        {
          x: _forward.x * str,
          y: 3.9,
          z: _forward.z * str,
        },
        true,
      );
      prop.body.setAngvel(
        {
          x: (Math.random() - 0.5) * 6,
          y: (Math.random() - 0.5) * 4,
          z: (Math.random() - 0.5) * 6,
        },
        true,
      );
      this.bus.emit('audio:sfx', { name: 'throw', volume: 0.9 });
      this.bus.emit('chaos:bump', { type: 'throw' });
    } else {
      prop.body.setLinvel(
        {
          x: _forward.x * 1.35,
          y: 0.4,
          z: _forward.z * 1.35,
        },
        true,
      );
      this.bus.emit('audio:sfx', { name: 'drop', volume: 0.85 });
      this.bus.emit('chaos:bump', { type: 'drop' });
    }

    return prop;
  }

  update(dt: number, allProps: PhysicsProp[]): void {
    // Single-player carried props: smoothly track carry point in front of player
    for (const [playerId, carrier] of this.carriers.entries()) {
      const prop = carrier.getCarryProp();
      if (!prop || prop.heavyCoop) continue;

      const pos = carrier.getPosition();
      const yaw = carrier.getFacingYaw();
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);

      _targetPos.set(
        pos.x + sinY * prop.carryOffset.z,
        pos.y + prop.carryOffset.y,
        pos.z + cosY * prop.carryOffset.z,
      );

      const cur = prop.body.translation();
      const nx = damp(cur.x, _targetPos.x, 38, dt);
      const ny = damp(cur.y, _targetPos.y, 38, dt);
      const nz = damp(cur.z, _targetPos.z, 38, dt);
      prop.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });

      _euler.set(0, yaw, 0);
      _targetQuat.setFromEuler(_euler);
      prop.body.setNextKinematicRotation({
        x: _targetQuat.x,
        y: _targetQuat.y,
        z: _targetQuat.z,
        w: _targetQuat.w,
      });
      void playerId;
    }

    // Two-player shared heavy carry: shared midpoint + clamped yaw to prevent oscillation
    for (const prop of this.coopCarriedProps) {
      if (prop.coopHolders.size < 2) continue;
      const holders = Array.from(prop.coopHolders);
      const cA = this.carriers.get(holders[0]);
      const cB = this.carriers.get(holders[1]);
      if (!cA || !cB) continue;

      const pA = cA.getPosition();
      const pB = cB.getPosition();
      const dist = pA.distanceTo(pB);

      // If players pull too far apart (> 3.4m), drop heavy furniture with comedic strain!
      if (dist > 3.4) {
        this.releaseProp(holders[0], false);
        this.releaseProp(holders[1], false);
        this.bus.emit('dialogue:show', {
          id: `coop-drop-${Date.now()}`,
          speaker: 'Loki',
          text: 'Whoa—too far apart! Stay together!',
          duration: 2.2,
        });
        continue;
      }

      const midX = (pA.x + pB.x) * 0.5;
      const midY = Math.max(pA.y, pB.y) + 0.88;
      const midZ = (pA.z + pB.z) * 0.5;

      const cur = prop.body.translation();
      const nx = damp(cur.x, midX, 16, dt);
      const ny = damp(cur.y, midY, 16, dt);
      const nz = damp(cur.z, midZ, 16, dt);
      prop.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });

      const dx = pB.x - pA.x;
      const dz = pB.z - pA.z;
      const angle = Math.atan2(dz, dx);
      _euler.set(0, -angle, 0);
      _targetQuat.setFromEuler(_euler);
      prop.body.setNextKinematicRotation({
        x: _targetQuat.x,
        y: _targetQuat.y,
        z: _targetQuat.z,
        w: _targetQuat.w,
      });
    }

    // Check if single-holder heavy props have player wandering away
    for (const prop of allProps) {
      if (prop.heavyCoop && prop.coopHolders.size === 1) {
        const holder = Array.from(prop.coopHolders)[0];
        const carrier = this.carriers.get(holder);
        if (carrier) {
          const pos = carrier.getPosition();
          const t = prop.body.translation();
          const d = Math.hypot(pos.x - t.x, pos.z - t.z);
          if (d > 2.3) {
            this.releaseProp(holder, false);
          }
        }
      }
    }
  }

  reset(): void {
    this.coopCarriedProps.clear();
    for (const carrier of this.carriers.values()) {
      carrier.setCarryProp(null);
    }
  }
}
