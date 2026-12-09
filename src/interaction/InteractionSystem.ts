import * as THREE from 'three';
import type { Interactable, PlayerId, PlayerPromptInfo } from '../core/types';
import { distSqXZ } from '../utils/MathUtils';

const _projVec = new THREE.Vector3();

export class InteractionSystem {
  private interactables: Interactable[] = [];
  private currentTargets: Record<PlayerId, Interactable | null> = {
    loki: null,
    manar: null,
  };

  register(item: Interactable): void {
    this.interactables.push(item);
  }

  clear(): void {
    this.interactables = [];
    this.currentTargets.loki = null;
    this.currentTargets.manar = null;
  }

  findBestTarget(
    playerId: PlayerId,
    playerPos: THREE.Vector3,
    facingYaw: number,
    maxRadius = 1.75,
  ): Interactable | null {
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    const maxR2 = maxRadius * maxRadius;

    let best: Interactable | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      if (!item.canInteract(playerId)) continue;

      const p = item.getPosition();
      const d2 = distSqXZ(playerPos.x, playerPos.z, p.x, p.z);
      if (d2 > maxR2) continue;

      const dist = Math.sqrt(d2);
      const dx = dist > 0.01 ? (p.x - playerPos.x) / dist : 0;
      const dz = dist > 0.01 ? (p.z - playerPos.z) / dist : 0;
      const dot = fx * dx + fz * dz; // 1 = directly in front, -1 = behind

      // Score favors proximity, facing alignment, and priority
      const score = dist - dot * 0.45 - item.priority * 0.22;
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }

    this.currentTargets[playerId] = best;
    return best;
  }

  getTarget(playerId: PlayerId): Interactable | null {
    return this.currentTargets[playerId];
  }

  buildPromptInfo(
    playerId: PlayerId,
    playerPos: THREE.Vector3,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    actionKey: string,
    carriedLabel: string | null,
    dropKey: string,
  ): PlayerPromptInfo {
    const target = this.currentTargets[playerId];
    let text = '';
    let key = actionKey;
    let visible = false;
    let isCoop = false;

    if (target) {
      text = target.getPrompt(playerId);
      visible = true;
      isCoop = text.includes('2-Player') || text.includes('Help') || text.includes('Hold');
    } else if (carriedLabel) {
      text = `Throw ${carriedLabel}`;
      key = dropKey;
      visible = true;
    }

    _projVec.set(playerPos.x, playerPos.y + 1.85, playerPos.z);
    _projVec.project(camera);

    const screenX = (_projVec.x * 0.5 + 0.5) * viewportW;
    const screenY = (-_projVec.y * 0.5 + 0.5) * viewportH;

    return {
      playerId,
      text,
      actionKey: key,
      screenX,
      screenY,
      visible: visible && _projVec.z < 1,
      isCoop,
    };
  }
}
