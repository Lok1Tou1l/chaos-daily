import type { PlayerId, PlayerInput } from '../core/types';
import type { PhoneInputPayload } from '../core/roomProtocol';

interface PhoneSlotState {
  connected: boolean;
  moveX: number;
  moveY: number;
  interact: boolean;
  drop: boolean;
  contextualAction: boolean;
  sprint: boolean;
  pendingInteractTap: boolean;
  pendingDropTap: boolean;
  pendingContextTap: boolean;
  prevInteract: boolean;
  prevDrop: boolean;
  prevContext: boolean;
  lastUpdateMs: number;
}

function createEmptySlot(): PhoneSlotState {
  return {
    connected: false,
    moveX: 0,
    moveY: 0,
    interact: false,
    drop: false,
    contextualAction: false,
    sprint: false,
    pendingInteractTap: false,
    pendingDropTap: false,
    pendingContextTap: false,
    prevInteract: false,
    prevDrop: false,
    prevContext: false,
    lastUpdateMs: 0,
  };
}

export class PhoneInput {
  private slots: Record<PlayerId, PhoneSlotState> = {
    loki: createEmptySlot(),
    manar: createEmptySlot(),
  };

  setConnected(playerId: PlayerId, connected: boolean): void {
    const s = this.slots[playerId];
    s.connected = connected;
    if (!connected) {
      s.moveX = 0;
      s.moveY = 0;
      s.interact = false;
      s.drop = false;
      s.contextualAction = false;
      s.sprint = false;
      s.pendingInteractTap = false;
      s.pendingDropTap = false;
      s.pendingContextTap = false;
      s.prevInteract = false;
      s.prevDrop = false;
      s.prevContext = false;
    }
  }

  isConnected(playerId: PlayerId): boolean {
    return this.slots[playerId].connected;
  }

  applyRemoteInput(playerId: PlayerId, payload: PhoneInputPayload): void {
    const s = this.slots[playerId];
    const nextI = Boolean(payload.interact);
    const nextD = Boolean(payload.drop);
    const nextC = Boolean(payload.contextualAction);

    // Latch quick touch taps so short presses between frames are never dropped
    if (nextI && !s.interact) s.pendingInteractTap = true;
    if (nextD && !s.drop) s.pendingDropTap = true;
    if (nextC && !s.contextualAction) s.pendingContextTap = true;

    const deadzone = 0.08;
    const mag = Math.hypot(payload.moveX, payload.moveY);
    if (mag < deadzone) {
      s.moveX = 0;
      s.moveY = 0;
    } else if (mag > 1) {
      s.moveX = payload.moveX / mag;
      s.moveY = payload.moveY / mag;
    } else {
      s.moveX = payload.moveX;
      s.moveY = payload.moveY;
    }

    s.interact = nextI;
    s.drop = nextD;
    s.contextualAction = nextC;
    s.sprint = Boolean(payload.sprint);
    s.lastUpdateMs = performance.now();
  }

  readInput(playerId: PlayerId): PlayerInput {
    const s = this.slots[playerId];
    if (!s.connected) {
      return {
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
    }

    const interactJustPressed = s.pendingInteractTap || (s.interact && !s.prevInteract);
    const dropJustPressed = s.pendingDropTap || (s.drop && !s.prevDrop);
    const contextualActionJustPressed =
      s.pendingContextTap || (s.contextualAction && !s.prevContext);

    s.pendingInteractTap = false;
    s.pendingDropTap = false;
    s.pendingContextTap = false;
    s.prevInteract = s.interact;
    s.prevDrop = s.drop;
    s.prevContext = s.contextualAction;

    return {
      moveX: s.moveX,
      moveY: s.moveY,
      interact: s.interact,
      interactJustPressed,
      drop: s.drop,
      dropJustPressed,
      contextualAction: s.contextualAction,
      contextualActionJustPressed,
      sprint: s.sprint,
    };
  }
}
