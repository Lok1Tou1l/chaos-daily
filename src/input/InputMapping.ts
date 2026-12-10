import type { InputDeviceType } from '../core/types';

export interface KeyboardMapping {
  up: string[];
  down: string[];
  left: string[];
  right: string[];
  interact: string[];
  drop: string[];
  contextualAction: string[];
  sprint: string[];
}

export const KEYBOARD_WASD_MAPPING: KeyboardMapping = {
  up: ['KeyW'],
  down: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  interact: ['KeyE'],
  drop: ['KeyQ'],
  contextualAction: ['Space'],
  sprint: ['ShiftLeft'],
};

export const KEYBOARD_ARROWS_MAPPING: KeyboardMapping = {
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  interact: ['Enter', 'Slash', 'KeyI'],
  drop: ['Period', 'Backspace', 'KeyO'],
  contextualAction: ['ShiftRight', 'KeyK', 'Semicolon'],
  sprint: ['ControlRight', 'KeyM'],
};

export function getDeviceLabel(device: InputDeviceType): string {
  switch (device) {
    case 'keyboard_wasd':
      return 'Keyboard (WASD)';
    case 'keyboard_arrows':
      return 'Keyboard (Arrows)';
    case 'gamepad_0':
      return 'Controller 1';
    case 'gamepad_1':
      return 'Controller 2';
    case 'phone':
      return 'Phone Controller';
  }
}

export function getActionKeyHints(device: InputDeviceType): {
  move: string;
  interact: string;
  drop: string;
  context: string;
  sprint: string;
} {
  if (device === 'keyboard_wasd') {
    return {
      move: 'WASD',
      interact: 'E',
      drop: 'Q',
      context: 'Space',
      sprint: 'L-Shift',
    };
  }
  if (device === 'keyboard_arrows') {
    return {
      move: 'Arrows',
      interact: 'Enter',
      drop: '.',
      context: 'R-Shift',
      sprint: 'M',
    };
  }
  if (device === 'phone') {
    return {
      move: 'Touch Stick',
      interact: 'Grab Btn',
      drop: 'Throw Btn',
      context: 'Hold Btn',
      sprint: 'Dash',
    };
  }
  return {
    move: 'L-Stick',
    interact: 'A / Cross',
    drop: 'X / Square',
    context: 'B / Circle',
    sprint: 'L3',
  };
}
