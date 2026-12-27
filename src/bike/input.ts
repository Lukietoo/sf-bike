import type { BikeInput } from '../types';

const PEDAL_KEYS = new Set(['KeyW', 'ArrowUp']);
const BRAKE_KEYS = new Set(['KeyS', 'ArrowDown']);
const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);
const SPRINT_KEYS = new Set(['ShiftLeft', 'ShiftRight']);

export interface InputController {
  sample(): BikeInput;
  consumeCameraToggle(): boolean;
  dispose(): void;
}

export function createInputController(target: Window = window): InputController {
  const pressed = new Set<string>();
  let cameraToggle = false;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) {
      return;
    }
    pressed.add(event.code);
    if (event.code === 'KeyC') {
      cameraToggle = true;
    }
    if (
      PEDAL_KEYS.has(event.code) ||
      BRAKE_KEYS.has(event.code) ||
      LEFT_KEYS.has(event.code) ||
      RIGHT_KEYS.has(event.code) ||
      event.code === 'Space'
    ) {
      event.preventDefault();
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    pressed.delete(event.code);
  };

  const onBlur = () => {
    pressed.clear();
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  const axis = (negative: Set<string>, positive: Set<string>): number => {
    let value = 0;
    for (const code of negative) {
      if (pressed.has(code)) {
        value -= 1;
      }
    }
    for (const code of positive) {
      if (pressed.has(code)) {
        value += 1;
      }
    }
    return clampAxis(value);
  };

  return {
    sample() {
      const pedal = [...PEDAL_KEYS].some((code) => pressed.has(code)) ? 1 : 0;
      const brake = [...BRAKE_KEYS].some((code) => pressed.has(code)) || pressed.has('Space') ? 1 : 0;
      const sprint = [...SPRINT_KEYS].some((code) => pressed.has(code));
      return {
        pedal,
        brake,
        steer: axis(LEFT_KEYS, RIGHT_KEYS),
        sprint,
      };
    },
    consumeCameraToggle() {
      const toggled = cameraToggle;
      cameraToggle = false;
      return toggled;
    },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}

function clampAxis(value: number): number {
  return Math.max(-1, Math.min(1, value));
}
