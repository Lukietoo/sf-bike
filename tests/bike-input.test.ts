import { afterEach, describe, expect, it } from 'vitest';
import { createBikeAudio, disposeBikeAudio, ensureBikeAudio } from '../src/bike/audio';
import { getCameraLook, resetCameraRig, setCameraLookDragging } from '../src/bike/camera';
import { canStartCameraLook, createInputController, isTypingTarget } from '../src/bike/input';

class FakeWindow {
  listeners = new Map<string, Set<EventListener>>();

  addEventListener(type: string, listener: EventListener) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, event: Event) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
}

afterEach(() => {
  disposeBikeAudio();
  resetCameraRig();
});

describe('bike input helpers', () => {
  it('treats form fields as typing targets', () => {
    expect(isTypingTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(isTypingTarget({ tagName: 'CANVAS' } as unknown as EventTarget)).toBe(false);
  });

  it('starts camera look only on the viewport canvas', () => {
    expect(canStartCameraLook({ tagName: 'CANVAS', id: 'viewport' } as unknown as EventTarget)).toBe(true);
    expect(canStartCameraLook({ tagName: 'BUTTON', id: '' } as unknown as EventTarget)).toBe(false);
    expect(canStartCameraLook({ tagName: 'INPUT', id: '' } as unknown as EventTarget)).toBe(false);
    expect(canStartCameraLook({ tagName: 'CANVAS', id: 'radar' } as unknown as EventTarget)).toBe(false);
    expect(canStartCameraLook({ tagName: 'A', id: '' } as unknown as EventTarget)).toBe(false);
  });
});

describe('bike input controller', () => {
  it('rings the bell on B unless the event starts in a text field', () => {
    const fake = new FakeWindow();
    const audio = createBikeAudio({
      storage: {
        getItem: () => null,
        setItem: () => undefined,
      },
      windowTarget: fake as unknown as Window,
      audioContextFactory: () => null,
    });
    // Shared audio is what the input controller rings.
    disposeBikeAudio();
    const shared = ensureBikeAudio({
      storage: {
        getItem: () => null,
        setItem: () => undefined,
      },
      windowTarget: fake as unknown as Window,
      audioContextFactory: () => null,
    });
    audio.dispose();

    const input = createInputController(fake as unknown as Window);
    fake.dispatch('keydown', { code: 'KeyB', repeat: false, target: { tagName: 'CANVAS' }, preventDefault() {} } as unknown as Event);
    expect(shared.getState().bellCount).toBe(1);

    fake.dispatch(
      'keydown',
      { code: 'KeyB', repeat: false, target: { tagName: 'INPUT' }, preventDefault() {} } as unknown as Event,
    );
    expect(shared.getState().bellCount).toBe(1);

    input.dispose();
    expect(fake.listeners.get('keydown')?.size ?? 0).toBe(0);
    expect(fake.listeners.get('pointerdown')?.size ?? 0).toBe(0);
  });

  it('toggles the camera on V as well as the legacy C binding', () => {
    const fake = new FakeWindow();
    const input = createInputController(fake as unknown as Window);

    fake.dispatch('keydown', { code: 'KeyV', repeat: false, preventDefault() {} } as unknown as Event);
    expect(input.consumeCameraToggle()).toBe(true);
    expect(input.consumeCameraToggle()).toBe(false);

    fake.dispatch('keydown', { code: 'KeyC', repeat: false, preventDefault() {} } as unknown as Event);
    expect(input.consumeCameraToggle()).toBe(true);

    input.dispose();
  });

  it('orbits look from a viewport pointer drag and ignores UI targets', () => {
    const fake = new FakeWindow();
    const input = createInputController(fake as unknown as Window);

    fake.dispatch(
      'pointerdown',
      {
        button: 0,
        pointerId: 1,
        clientX: 100,
        clientY: 80,
        target: { tagName: 'BUTTON', id: '' },
      } as unknown as Event,
    );
    expect(getCameraLook().dragging).toBe(false);

    fake.dispatch(
      'pointerdown',
      {
        button: 0,
        pointerId: 7,
        clientX: 120,
        clientY: 90,
        target: { tagName: 'CANVAS', id: 'viewport' },
      } as unknown as Event,
    );
    expect(getCameraLook().dragging).toBe(true);

    fake.dispatch(
      'pointermove',
      {
        pointerId: 7,
        clientX: 160,
        clientY: 70,
        target: { tagName: 'CANVAS', id: 'viewport' },
      } as unknown as Event,
    );
    expect(getCameraLook().yaw).toBeGreaterThan(0.1);
    expect(getCameraLook().pitch).toBeGreaterThan(0);

    fake.dispatch(
      'pointerup',
      {
        pointerId: 7,
        clientX: 160,
        clientY: 70,
      } as unknown as Event,
    );
    expect(getCameraLook().dragging).toBe(false);
    setCameraLookDragging(false);
    input.dispose();
  });
});
