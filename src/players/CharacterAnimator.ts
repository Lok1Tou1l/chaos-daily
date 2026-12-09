import { damp } from '../utils/MathUtils';
import type { CharacterRig } from './CharacterFactory';

export class CharacterAnimator {
  private rig: CharacterRig;
  private walkPhase = 0;
  private reactionTimer = 0;
  private reactionKind: 'strain' | 'happy' | 'oops' = 'happy';

  constructor(rig: CharacterRig) {
    this.rig = rig;
  }

  triggerReaction(kind: 'strain' | 'happy' | 'oops'): void {
    this.reactionKind = kind;
    this.reactionTimer = 0.45;
  }

  update(dt: number, speed: number, isCarrying: boolean, isHoldingAction: boolean): void {
    const moving = speed > 0.25;

    if (moving) {
      this.walkPhase += dt * (4.5 + speed * 1.9);
    } else {
      this.walkPhase += dt * 2.2; // Gentle idle breathing
    }

    const stride = moving ? Math.min(1, speed / 4.2) : 0;
    const legSwing = Math.sin(this.walkPhase) * 0.65 * stride;

    this.rig.leftLeg.rotation.x = damp(this.rig.leftLeg.rotation.x, legSwing, 16, dt);
    this.rig.rightLeg.rotation.x = damp(this.rig.rightLeg.rotation.x, -legSwing, 16, dt);

    // Arms: raised forward when carrying or holding a mechanism, swinging when walking
    let targetLeftArmX = -legSwing * 0.7;
    let targetRightArmX = legSwing * 0.7;
    let targetLeftArmZ = 0.08;
    let targetRightArmZ = -0.08;

    if (isCarrying) {
      targetLeftArmX = -1.25;
      targetRightArmX = -1.25;
      targetLeftArmZ = -0.18;
      targetRightArmZ = 0.18;
    } else if (isHoldingAction) {
      targetLeftArmX = -1.05 + Math.sin(this.walkPhase * 4) * 0.08;
      targetRightArmX = -1.05 - Math.sin(this.walkPhase * 4) * 0.08;
    }

    this.rig.leftArm.rotation.x = damp(this.rig.leftArm.rotation.x, targetLeftArmX, 14, dt);
    this.rig.rightArm.rotation.x = damp(this.rig.rightArm.rotation.x, targetRightArmX, 14, dt);
    this.rig.leftArm.rotation.z = damp(this.rig.leftArm.rotation.z, targetLeftArmZ, 14, dt);
    this.rig.rightArm.rotation.z = damp(this.rig.rightArm.rotation.z, targetRightArmZ, 14, dt);

    // Comedic head bob + squash-and-stretch reaction
    const bob = moving ? Math.abs(Math.sin(this.walkPhase)) * 0.06 * stride : Math.sin(this.walkPhase) * 0.015;
    this.rig.bodyGroup.position.y = damp(this.rig.bodyGroup.position.y, bob, 18, dt);

    const headTilt = moving ? Math.sin(this.walkPhase) * 0.05 * stride : Math.sin(this.walkPhase * 0.7) * 0.02;
    this.rig.headGroup.rotation.z = damp(this.rig.headGroup.rotation.z, headTilt, 12, dt);

    let scaleY = 1;
    let scaleXZ = 1;
    if (this.reactionTimer > 0) {
      this.reactionTimer = Math.max(0, this.reactionTimer - dt);
      const t = this.reactionTimer / 0.45;
      if (this.reactionKind === 'happy') {
        scaleY = 1 + Math.sin(t * Math.PI) * 0.16;
        scaleXZ = 1 - Math.sin(t * Math.PI) * 0.08;
      } else {
        scaleY = 1 - Math.sin(t * Math.PI) * 0.14;
        scaleXZ = 1 + Math.sin(t * Math.PI) * 0.12;
      }
    }
    this.rig.bodyGroup.scale.y = damp(this.rig.bodyGroup.scale.y, scaleY, 20, dt);
    this.rig.bodyGroup.scale.x = damp(this.rig.bodyGroup.scale.x, scaleXZ, 20, dt);
    this.rig.bodyGroup.scale.z = damp(this.rig.bodyGroup.scale.z, scaleXZ, 20, dt);
  }
}
