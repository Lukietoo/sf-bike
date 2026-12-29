import { ensureBikeAudio, ringBikeBell } from './audio';
import {
  applyCameraLookDelta,
  setCameraLookDragging,
} from './camera';
import type { BikeInput } from '../types';

const PEDAL_KEYS = new Set(['KeyW', 'ArrowUp']);
const BRAKE_KEYS = new Set(['KeyS', 'ArrowDown']);
const LEFT_KEYS = new Set(['KeyA', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyD', 'ArrowRight']);
const SPRINT_KEYS = new Set(['ShiftLeft', 'ShiftRight']);

export interface InputController {
  sample(): BikeInput;
  consumeCameraToggle(): boolean;
  setBlocked(blocked: boolean): void;
  dispose(): void;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }
  const element = target as { tagName?: string; isContentEditable?: boolean };
  const tag = element.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(element.isContentEditable);
}

export function canStartCameraLook(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }
  const element = target as Element & {
    id?: string;
    tagName?: string;
    closest?: (selector: string) => Element | null;
  };
  if (typeof element.closest === 'function') {
    if (element.closest('button, input, textarea, select, a, label, [role="dialog"], [role="button"], #ui-root')) {
      return false;
    }
    const canvas = element.closest('canvas');
    return Boolean(canvas && canvas.id === 'viewport');
  }
  if (element.tagName === 'BUTTON' || element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.tagName === 'A') {
    return false;
  }
  return element.tagName === 'CANVAS' && element.id === 'viewport';
}

export function createInputController(target: Window = window): InputController {
  const pressed = new Set<string>();
  const touchControls = new Map<number, { code: string; control: Element }>();
  let cameraToggle = false;
  let blocked = false;
  let lookPointerId: number | null = null;
  let lastLookX = 0;
  let lastLookY = 0;
  const audio = typeof target !== 'undefined' ? ensureBikeAudio({ windowTarget: target }) : null;

  const activationTarget = (target: EventTarget | null): boolean => {
    if (!target || typeof target !== 'object') {
      return false;
    }
    const element = target as { tagName?: string; closest?: (selector: string) => Element | null };
    return element.tagName === 'BUTTON' || element.tagName === 'A' ||
      Boolean(element.closest?.('button, a, [role="button"]'));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (blocked || isTypingTarget(event.target) || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey ||
        (event.code === 'Space' && activationTarget(event.target))) {
      return;
    }
    pressed.add(event.code);
    if (event.code === 'KeyV' || event.code === 'KeyC') {
      cameraToggle = true;
    }
    if (event.code === 'KeyB') {
      ringBikeBell();
      event.preventDefault();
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

  const releaseTouch = (pointerId: number) => {
    const active = touchControls.get(pointerId);
    if (!active) {
      return;
    }
    touchControls.delete(pointerId);
    if (![...touchControls.values()].some(({ control }) => control === active.control)) {
      active.control.removeAttribute('data-held');
    }
  };

  const onBlur = () => {
    pressed.clear();
    for (const id of touchControls.keys()) {
      releaseTouch(id);
    }
    cameraToggle = false;
    endLook();
  };

  const onFocusIn = (event: FocusEvent) => {
    if (isTypingTarget(event.target)) {
      onBlur();
    }
  };

  const endLook = () => {
    if (lookPointerId !== null) {
      lookPointerId = null;
      setCameraLookDragging(false);
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    if (blocked || event.button !== 0) {
      return;
    }
    const control = (event.target as Element | null)?.closest?.('[data-ride-control]');
    const code = control?.getAttribute('data-ride-control');
    if (control && code && ['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(code)) {
      touchControls.set(event.pointerId, { code, control });
      control.setAttribute('data-held', '');
      control.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      return;
    }
    if (lookPointerId !== null || !canStartCameraLook(event.target)) {
      return;
    }
    lookPointerId = event.pointerId;
    lastLookX = event.clientX;
    lastLookY = event.clientY;
    setCameraLookDragging(true);
    const canvas = event.target as Element & { setPointerCapture?: (id: number) => void };
    canvas.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (lookPointerId === null || event.pointerId !== lookPointerId) {
      return;
    }
    const dx = event.clientX - lastLookX;
    const dy = event.clientY - lastLookY;
    lastLookX = event.clientX;
    lastLookY = event.clientY;
    applyCameraLookDelta(dx, dy);
  };

  const onPointerUp = (event: PointerEvent) => {
    releaseTouch(event.pointerId);
    if (lookPointerId === null || event.pointerId !== lookPointerId) {
      return;
    }
    endLook();
  };

  if (target && typeof target.addEventListener === 'function') {
    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('blur', onBlur);
    target.addEventListener('focusin', onFocusIn);
    target.addEventListener('pointerdown', onPointerDown);
    target.addEventListener('pointermove', onPointerMove);
    target.addEventListener('pointerup', onPointerUp);
    target.addEventListener('pointercancel', onPointerUp);
    target.addEventListener('lostpointercapture', onPointerUp);
  }

  const isPressed = (code: string): boolean =>
    pressed.has(code) || [...touchControls.values()].some((active) => active.code === code);
  const axis = (negative: Set<string>, positive: Set<string>): number => {
    let value = 0;
    for (const code of negative) {
      if (isPressed(code)) {
        value -= 1;
      }
    }
    for (const code of positive) {
      if (isPressed(code)) {
        value += 1;
      }
    }
    return clampAxis(value);
  };

  return {
    sample() {
      const pedal = [...PEDAL_KEYS].some(isPressed) ? 1 : 0;
      const brake = [...BRAKE_KEYS].some(isPressed) || isPressed('Space') ? 1 : 0;
      const sprint = [...SPRINT_KEYS].some(isPressed);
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
    setBlocked(nextBlocked: boolean) {
      blocked = nextBlocked;
      if (blocked) {
        onBlur();
      }
    },
    dispose() {
      if (target && typeof target.removeEventListener === 'function') {
        target.removeEventListener('keydown', onKeyDown);
        target.removeEventListener('keyup', onKeyUp);
        target.removeEventListener('blur', onBlur);
        target.removeEventListener('focusin', onFocusIn);
        target.removeEventListener('pointerdown', onPointerDown);
        target.removeEventListener('pointermove', onPointerMove);
        target.removeEventListener('pointerup', onPointerUp);
        target.removeEventListener('pointercancel', onPointerUp);
        target.removeEventListener('lostpointercapture', onPointerUp);
      }
      onBlur();
      audio?.dispose();
    },
  };
}

function clampAxis(value: number): number {
  return Math.max(-1, Math.min(1, value));
}
