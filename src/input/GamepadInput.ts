import type { PlayerInput } from '../core/types';

const STICK_DEADZONE = 0.18;

export class GamepadInput {
  private prevState = new Map<number, { i: boolean; d: boolean; c: boolean }>();

  getConnectedIndices(): number[] {
    if (!navigator.getGamepads) return [];
    const pads = navigator.getGamepads();
    const result: number[] = [];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i]!.connected) {
        result.push(i);
      }
    }
    return result;
  }

  readInput(padIndex: number): PlayerInput {
    const empty: PlayerInput = {
      moveX: 0,
      moveY: 0,
      interact: false,
      interactJustPressed: false,
      drop: false,
      dropJustPressed: false,
      contextualAction: false,
      contextualActionJustPressed: false,
      sprint: false,
    };

    if (!navigator.getGamepads) return empty;
    const pad = navigator.getGamepads()[padIndex];
    if (!pad || !pad.connected) {
      this.prevState.delete(padIndex);
      return empty;
    }

    let rawX = pad.axes[0] ?? 0;
    let rawY = pad.axes[1] ?? 0;

    // Also allow D-pad as digital movement fallback
    if (pad.buttons[14]?.pressed) rawX = -1;
    if (pad.buttons[15]?.pressed) rawX = 1;
    if (pad.buttons[12]?.pressed) rawY = -1;
    if (pad.buttons[13]?.pressed) rawY = 1;

    const mag = Math.hypot(rawX, rawY);
    let moveX = 0;
    let moveY = 0;
    if (mag > STICK_DEADZONE) {
      const scaled = Math.min(1, (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE));
      moveX = (rawX / mag) * scaled;
      moveY = (rawY / mag) * scaled;
    }

    // Standard gamepad mapping:
    // 0 = A/Cross (Interact), 2 = X/Square (Drop/Throw), 1 = B/Circle (Context Action), 10 or 7/5 = Sprint
    const interact = Boolean(pad.buttons[0]?.pressed);
    const drop = Boolean(pad.buttons[2]?.pressed);
    const contextualAction = Boolean(pad.buttons[1]?.pressed);
    const sprint = Boolean(pad.buttons[10]?.pressed || pad.buttons[5]?.pressed || pad.buttons[7]?.pressed);

    const prev = this.prevState.get(padIndex) ?? { i: false, d: false, c: false };
    const interactJustPressed = interact && !prev.i;
    const dropJustPressed = drop && !prev.d;
    const contextualActionJustPressed = contextualAction && !prev.c;

    this.prevState.set(padIndex, { i: interact, d: drop, c: contextualAction });

    return {
      moveX,
      moveY,
      interact,
      interactJustPressed,
      drop,
      dropJustPressed,
      contextualAction,
      contextualActionJustPressed,
      sprint,
    };
  }
}
