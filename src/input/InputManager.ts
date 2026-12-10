import type { EventBus } from '../core/EventBus';
import type { DeviceAssignment, InputDeviceType, PlayerId, PlayerInput } from '../core/types';
import { GamepadInput } from './GamepadInput';
import { KEYBOARD_ARROWS_MAPPING, KEYBOARD_WASD_MAPPING } from './InputMapping';
import { KeyboardInput } from './KeyboardInput';
import { PhoneInput } from './PhoneInput';

export class InputManager {
  readonly keyboard = new KeyboardInput();
  readonly gamepad = new GamepadInput();
  readonly phone = new PhoneInput();

  private assignment: DeviceAssignment = {
    loki: 'keyboard_wasd',
    manar: 'keyboard_arrows',
  };

  private keyEdgeState: Record<PlayerId, { prevI: boolean; prevD: boolean; prevC: boolean }> = {
    loki: { prevI: false, prevD: false, prevC: false },
    manar: { prevI: false, prevD: false, prevC: false },
  };

  private lastConnectedPads: number[] = [];
  private bus: EventBus;

  constructor(bus: EventBus) {
    this.bus = bus;
    window.addEventListener('gamepadconnected', this.onGamepadChange);
    window.addEventListener('gamepaddisconnected', this.onGamepadChange);

    // Auto-select Gamepad 0 for Manar if one is already plugged in
    const connected = this.gamepad.getConnectedIndices();
    this.lastConnectedPads = connected;
    if (connected.includes(0)) {
      this.assignment.manar = 'gamepad_0';
    }
  }

  private onGamepadChange = (e: GamepadEvent): void => {
    const connected = this.gamepad.getConnectedIndices();
    const disconnectedIndex = e.type === 'gamepaddisconnected' ? e.gamepad.index : undefined;

    this.lastConnectedPads = connected;
    this.bus.emit('gamepad:changed', {
      connectedIndices: connected,
      disconnectedIndex,
    });
  };

  getConnectedGamepads(): number[] {
    const pads = this.gamepad.getConnectedIndices();
    if (pads.length !== this.lastConnectedPads.length) {
      const missing = this.lastConnectedPads.find((idx) => !pads.includes(idx));
      this.lastConnectedPads = pads;
      this.bus.emit('gamepad:changed', {
        connectedIndices: pads,
        disconnectedIndex: missing,
      });
    }
    return pads;
  }

  getAssignment(): DeviceAssignment {
    return { ...this.assignment };
  }

  setDevice(playerId: PlayerId, device: InputDeviceType): void {
    const other: PlayerId = playerId === 'loki' ? 'manar' : 'loki';
    // Each character has their own Phone slot, whereas keyboard/gamepad physical devices cannot be shared
    if (device !== 'phone' && this.assignment[other] === device) {
      this.assignment[other] = this.assignment[playerId];
    }
    this.assignment[playerId] = device;
  }

  isAssignedGamepadDisconnected(playerId: PlayerId): boolean {
    const dev = this.assignment[playerId];
    if (dev === 'gamepad_0') return !this.gamepad.getConnectedIndices().includes(0);
    if (dev === 'gamepad_1') return !this.gamepad.getConnectedIndices().includes(1);
    if (dev === 'phone') return !this.phone.isConnected(playerId);
    return false;
  }

  getPlayerInput(playerId: PlayerId): PlayerInput {
    const dev = this.assignment[playerId];
    if (dev === 'keyboard_wasd') {
      return this.keyboard.readInput(KEYBOARD_WASD_MAPPING, this.keyEdgeState[playerId]);
    }
    if (dev === 'keyboard_arrows') {
      return this.keyboard.readInput(KEYBOARD_ARROWS_MAPPING, this.keyEdgeState[playerId]);
    }
    if (dev === 'phone') {
      return this.phone.readInput(playerId);
    }
    if (dev === 'gamepad_0') {
      return this.gamepad.readInput(0);
    }
    return this.gamepad.readInput(1);
  }

  dispose(): void {
    window.removeEventListener('gamepadconnected', this.onGamepadChange);
    window.removeEventListener('gamepaddisconnected', this.onGamepadChange);
    this.keyboard.dispose();
  }
}
