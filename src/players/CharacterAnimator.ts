import * as THREE from 'three';
import { damp } from '../utils/MathUtils';
import type { BoneBinding, CharacterRig } from './CharacterFactory';

export type ExpressionKind = 'neutral' | 'happy' | 'oops' | 'strain';

// Pre-allocated math objects to avoid per-frame GC allocations
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _qChar = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();

/**
 * Applies a character-space Euler rotation (XYZ: +X left, +Y up, +Z forward)
 * onto a Mixamo bone relative to its bind pose.
 */
function applyCharRotation(
  binding: BoneBinding | undefined,
  rx: number,
  ry: number,
  rz: number,
): void {
  if (!binding) return;
  _euler.set(rx, ry, rz, 'XYZ');
  _qChar.setFromEuler(_euler);
  _qLocalDelta
    .copy(binding.invRestWorldQuat)
    .multiply(_qChar)
    .multiply(binding.restWorldQuat);
  binding.bone.quaternion.copy(binding.restLocalQuat).multiply(_qLocalDelta);
}

export class CharacterAnimator {
  private rig: CharacterRig;
  private walkPhase = 0;
  private reactionTimer = 0;
  private reactionKind: ExpressionKind = 'neutral';

  // Smoothed joint angles in character space
  private leftLegX = 0;
  private rightLegX = 0;
  private leftKneeX = 0;
  private rightKneeX = 0;
  private leftArmX = 0;
  private leftArmZ = 0;
  private leftForeArmX = 0;
  private rightArmX = 0;
  private rightArmZ = 0;
  private rightForeArmX = 0;
  private hipsY = 0;
  private spineX = 0;
  private spineZ = 0;
  private spine2X = 0;
  private headX = 0;
  private headY = 0;
  private headZ = 0;

  constructor(rig: CharacterRig) {
    this.rig = rig;
  }

  triggerReaction(kind: 'strain' | 'happy' | 'oops'): void {
    this.reactionKind = kind;
    this.reactionTimer = kind === 'happy' ? 1.1 : 0.75;
  }

  update(dt: number, speed: number, isCarrying: boolean, isHoldingAction: boolean): void {
    if (this.rig.mixer) {
      this.rig.mixer.update(dt);
    }

    const moving = speed > 0.25;
    if (moving) {
      this.walkPhase += dt * (5.0 + speed * 2.05);
    } else {
      this.walkPhase += dt * 2.1;
    }

    const stride = moving ? Math.min(1, speed / 4.0) : 0;
    const s = Math.sin(this.walkPhase);
    const c = Math.cos(this.walkPhase);

    // Legs (-X swings thigh forward +Z; +X bends knee backward -Z)
    const targetLeftLegX = -s * 0.78 * stride;
    const targetRightLegX = s * 0.78 * stride;
    const targetLeftKneeX = Math.max(0, s * 0.85 + 0.1) * stride;
    const targetRightKneeX = Math.max(0, -s * 0.85 + 0.1) * stride;

    // Arms (Manar's right arm bind pose sits slightly forward ~0.5 rad, so scale carry/hold pitch accordingly)
    const isManar = this.rig.playerId === 'manar';
    let targetLeftArmX = s * 0.58 * stride;
    let targetRightArmX = -s * (isManar ? 0.42 : 0.58) * stride + (isManar && moving ? 0.15 * stride : 0);
    let targetLeftArmZ = 0.04;
    let targetRightArmZ = -0.04;
    let targetLeftForeArmX = moving ? -0.22 * stride : -0.04;
    let targetRightForeArmX = moving ? (isManar ? -0.05 * stride : -0.22 * stride) : 0;

    if (isCarrying) {
      targetLeftArmX = -1.05;
      targetLeftArmZ = -0.22;
      targetLeftForeArmX = -0.48;

      targetRightArmX = isManar ? -0.6 : -1.05;
      targetRightArmZ = isManar ? 0.26 : 0.22;
      targetRightForeArmX = isManar ? -0.18 : -0.48;
    } else if (isHoldingAction) {
      const tremor = Math.sin(this.walkPhase * 4.5) * 0.09;
      targetLeftArmX = -0.95 + tremor;
      targetRightArmX = (isManar ? -0.52 : -0.95) - tremor;
      targetLeftArmZ = -0.12;
      targetRightArmZ = 0.12;
      targetLeftForeArmX = -0.35;
      targetRightForeArmX = isManar ? -0.1 : -0.35;
    }

    // Torso, hips, & head
    const targetHipsY = moving ? s * 0.1 * stride : 0;
    const sprintFactor = speed > 4.6 ? 0.1 : 0;
    let targetSpineX = moving ? 0.08 * stride + sprintFactor : 0;
    let targetSpineZ = moving ? -s * 0.055 * stride : 0;
    let targetSpine2X = moving
      ? 0.04 * stride
      : Math.sin(this.walkPhase) * 0.035;

    let targetHeadX = moving ? Math.abs(c) * 0.05 * stride : Math.sin(this.walkPhase * 0.7) * 0.025;
    let targetHeadY = moving ? 0 : Math.sin(this.walkPhase * 0.45) * 0.075;
    let targetHeadZ = moving ? s * 0.05 * stride : Math.sin(this.walkPhase * 0.65) * 0.03;

    // Floor bounce & reaction squash-and-stretch
    let bounceY = moving
      ? Math.abs(s) * 0.065 * stride
      : Math.sin(this.walkPhase) * 0.012;
    let scaleY = 1;
    let scaleXZ = 1;

    if (this.reactionTimer > 0) {
      this.reactionTimer = Math.max(0, this.reactionTimer - dt);
      const dur = this.reactionKind === 'happy' ? 1.1 : 0.75;
      const t = this.reactionTimer / dur;
      const wave = Math.sin(t * Math.PI);

      if (this.reactionKind === 'happy') {
        scaleY = 1 + wave * 0.14;
        scaleXZ = 1 - wave * 0.07;
        bounceY += wave * 0.22;
        targetHeadX = -0.15 + Math.sin(t * Math.PI * 3) * 0.14;
        if (!isCarrying && !isHoldingAction) {
          targetLeftArmX = -1.2 * wave;
          targetLeftArmZ = 0.42 * wave;
          targetRightArmX = (isManar ? -0.75 : -1.2) * wave;
          targetRightArmZ = -0.42 * wave;
        }
      } else if (this.reactionKind === 'oops') {
        scaleY = 1 - wave * 0.13;
        scaleXZ = 1 + wave * 0.09;
        targetSpineX -= 0.14 * wave;
        targetHeadX = -0.2 * wave;
      } else {
        // strain
        scaleY = 1 - wave * 0.1;
        scaleXZ = 1 + wave * 0.07;
        targetSpineX += 0.16 * wave;
        targetHeadX = 0.12 * wave;
        targetHeadZ = Math.sin(t * Math.PI * 6) * 0.08;
      }
    } else if (isHoldingAction) {
      targetSpineX += 0.14;
      targetSpine2X += 0.1;
      targetHeadX += 0.06;
      targetHeadZ = Math.sin(this.walkPhase * 5) * 0.04;
    }

    // Damp all angles smoothly
    this.leftLegX = damp(this.leftLegX, targetLeftLegX, 16, dt);
    this.rightLegX = damp(this.rightLegX, targetRightLegX, 16, dt);
    this.leftKneeX = damp(this.leftKneeX, targetLeftKneeX, 16, dt);
    this.rightKneeX = damp(this.rightKneeX, targetRightKneeX, 16, dt);

    this.leftArmX = damp(this.leftArmX, targetLeftArmX, 14, dt);
    this.rightArmX = damp(this.rightArmX, targetRightArmX, 14, dt);
    this.leftArmZ = damp(this.leftArmZ, targetLeftArmZ, 14, dt);
    this.rightArmZ = damp(this.rightArmZ, targetRightArmZ, 14, dt);
    this.leftForeArmX = damp(this.leftForeArmX, targetLeftForeArmX, 14, dt);
    this.rightForeArmX = damp(this.rightForeArmX, targetRightForeArmX, 14, dt);

    this.hipsY = damp(this.hipsY, targetHipsY, 14, dt);
    this.spineX = damp(this.spineX, targetSpineX, 12, dt);
    this.spineZ = damp(this.spineZ, targetSpineZ, 12, dt);
    this.spine2X = damp(this.spine2X, targetSpine2X, 12, dt);
    this.headX = damp(this.headX, targetHeadX, 12, dt);
    this.headY = damp(this.headY, targetHeadY, 10, dt);
    this.headZ = damp(this.headZ, targetHeadZ, 12, dt);

    // Apply rotations to Mixamo rig bones
    const b = this.rig.bones;
    applyCharRotation(b.hips, 0, this.hipsY, 0);
    applyCharRotation(b.spine, this.spineX, 0, this.spineZ);
    applyCharRotation(b.spine2, this.spine2X, 0, 0);
    applyCharRotation(b.head, this.headX, this.headY, this.headZ);

    applyCharRotation(b.leftUpLeg, this.leftLegX, 0, 0);
    applyCharRotation(b.rightUpLeg, this.rightLegX, 0, 0);
    applyCharRotation(b.leftLeg, this.leftKneeX, 0, 0);
    applyCharRotation(b.rightLeg, this.rightKneeX, 0, 0);

    applyCharRotation(b.leftArm, this.leftArmX, 0, this.leftArmZ);
    applyCharRotation(b.rightArm, this.rightArmX, 0, this.rightArmZ);
    applyCharRotation(b.leftForeArm, this.leftForeArmX, 0, 0);
    applyCharRotation(b.rightForeArm, this.rightForeArmX, 0, 0);

    // Apply body bounce & squash-and-stretch
    this.rig.bodyGroup.position.y = damp(this.rig.bodyGroup.position.y, bounceY, 18, dt);
    this.rig.bodyGroup.scale.y = damp(this.rig.bodyGroup.scale.y, scaleY, 20, dt);
    this.rig.bodyGroup.scale.x = damp(this.rig.bodyGroup.scale.x, scaleXZ, 20, dt);
    this.rig.bodyGroup.scale.z = damp(this.rig.bodyGroup.scale.z, scaleXZ, 20, dt);
  }
}
