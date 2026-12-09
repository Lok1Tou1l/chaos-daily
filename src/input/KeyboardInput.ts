import type { PlayerInput } from '../core/types';
import type { KeyboardMapping } from './InputMapping';

export class KeyboardInput {
  private held = new Set<string>();
  private prevInteract = false;
  private prevDrop = false;
  private prevContext = false;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    this.held.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private onBlur = (): void => {
    this.held.clear();
  };

  private isAnyHeld(codes: string[]): boolean {
    for (let i = 0; i < codes.length; i++) {
      if (this.held.has(codes[i])) return true;
    }
    return false;
  }

  readInput(mapping: KeyboardMapping, stateStore: { prevI: boolean; prevD: boolean; prevC: boolean }): PlayerInput {
    let moveX = 0;
    let moveY = 0;

    if (this.isAnyHeld(mapping.left)) moveX -= 1;
    if (this.isAnyHeld(mapping.right)) moveX += 1;
    if (this.isAnyHeld(mapping.up)) moveY -= 1;
    if (this.isAnyHeld(mapping.down)) moveY += 1;

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const interact = this.isAnyHeld(mapping.interact);
    const drop = this.isAnyHeld(mapping.drop);
    const contextualAction = this.isAnyHeld(mapping.contextualAction);
    const sprint = this.isAnyHeld(mapping.sprint);

    const interactJustPressed = interact && !stateStore.prevI;
    const dropJustPressed = drop && !stateStore.prevD;
    const contextualActionJustPressed = contextualAction && !stateStore.prevC;

    stateStore.prevI = interact;
    stateStore.prevD = drop;
    stateStore.prevC = contextualAction;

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

  isCodeHeld(code: string): boolean {
    return this.held.has(code);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.held.clear();
  }

  // Keep unused fields clean
  resetEdgeState(): void {
    this.prevInteract = false;
    this.prevDrop = false;
    this.prevContext = false;
    void this.prevInteract;
    void this.prevDrop;
    void this.prevContext;
  }
}
