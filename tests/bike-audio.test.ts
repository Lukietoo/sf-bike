import { afterEach, describe, expect, it } from 'vitest';
import {
  SOUND_EVENT,
  SOUND_STORAGE_KEY,
  createBikeAudio,
  disposeBikeAudio,
  isCoasting,
  parseSoundPreference,
  readSoundEnabled,
  soundEnabledFromEventDetail,
  windGainForSpeed,
} from '../src/bike/audio';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    data,
  };
}

afterEach(() => {
  disposeBikeAudio();
});

describe('bike audio preferences', () => {
  it('defaults sound on and treats off/false/0 as disabled', () => {
    expect(parseSoundPreference(null)).toBe(true);
    expect(parseSoundPreference('on')).toBe(true);
    expect(parseSoundPreference('off')).toBe(false);
    expect(parseSoundPreference('false')).toBe(false);
    expect(parseSoundPreference('0')).toBe(false);
    expect(readSoundEnabled(memoryStorage())).toBe(true);
    expect(readSoundEnabled(memoryStorage({ [SOUND_STORAGE_KEY]: 'off' }))).toBe(false);
  });

  it('reads enabled state from localStorage-like storage', () => {
    const storage = memoryStorage({ [SOUND_STORAGE_KEY]: 'false' });
    const audio = createBikeAudio({
      storage,
      windowTarget: null,
      audioContextFactory: () => null,
    });
    expect(audio.isEnabled()).toBe(false);
    audio.setEnabled(true);
    expect(audio.isEnabled()).toBe(true);
    expect(storage.getItem(SOUND_STORAGE_KEY)).toBe('on');
    audio.dispose();
  });
});

describe('bike audio runtime', () => {
  it('no-ops cleanly when AudioContext is unavailable', () => {
    const audio = createBikeAudio({
      storage: memoryStorage(),
      windowTarget: null,
      audioContextFactory: () => null,
    });
    expect(() => {
      audio.unlock();
      audio.update({ speed: 12, pedal: 0, pedalBlend: 0 });
      audio.ringBell();
    }).not.toThrow();
    expect(audio.getState().bellCount).toBe(1);
    expect(audio.getState().windGain).toBeGreaterThan(0);
    audio.dispose();
  });

  it('scales wind with speed and marks coasting when rolling without pedaling', () => {
    expect(windGainForSpeed(0)).toBe(0);
    expect(windGainForSpeed(16)).toBeGreaterThan(windGainForSpeed(6));
    expect(isCoasting(8, 0, 0)).toBe(true);
    expect(isCoasting(8, 1, 1)).toBe(false);
    expect(isCoasting(0.2, 0, 0)).toBe(false);

    const audio = createBikeAudio({
      storage: memoryStorage(),
      windowTarget: null,
      audioContextFactory: () => null,
    });
    audio.update({ speed: 11, pedal: 0, pedalBlend: 0.02 });
    expect(audio.getState().coasting).toBe(true);
    expect(audio.getState().windGain).toBeGreaterThan(0.01);
    audio.update({ speed: 11, pedal: 1, pedalBlend: 0.9 });
    expect(audio.getState().coasting).toBe(false);
    audio.dispose();
  });

  it('rings the bell and respects the enabled flag', () => {
    const audio = createBikeAudio({
      storage: memoryStorage(),
      windowTarget: null,
      audioContextFactory: () => null,
    });
    audio.ringBell();
    audio.ringBell();
    expect(audio.getState().bellCount).toBe(2);

    audio.setEnabled(false);
    audio.ringBell();
    expect(audio.getState().bellCount).toBe(3);
    expect(audio.isEnabled()).toBe(false);
    audio.update({ speed: 14, pedal: 0 });
    expect(audio.getState().windGain).toBe(0);
    audio.dispose();
  });

  it('handles sf-bike:sound custom events and toggles when detail is omitted', () => {
    expect(soundEnabledFromEventDetail({ enabled: false }, true)).toBe(false);
    expect(soundEnabledFromEventDetail(true, false)).toBe(true);
    expect(soundEnabledFromEventDetail(undefined, true)).toBe(false);

    const listeners = new Map<string, Set<EventListener>>();
    const windowTarget = {
      addEventListener(type: string, listener: EventListener) {
        const set = listeners.get(type) ?? new Set();
        set.add(listener);
        listeners.set(type, set);
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener);
      },
    } as unknown as Window;

    const storage = memoryStorage();
    const audio = createBikeAudio({
      storage,
      windowTarget,
      audioContextFactory: () => null,
    });

    const soundListeners = listeners.get(SOUND_EVENT);
    expect(soundListeners?.size).toBe(1);
    for (const listener of soundListeners ?? []) {
      listener({ detail: { enabled: false } } as unknown as Event);
    }
    expect(audio.isEnabled()).toBe(false);
    expect(storage.getItem(SOUND_STORAGE_KEY)).toBe('off');

    for (const listener of soundListeners ?? []) {
      listener({ detail: true } as unknown as Event);
    }
    expect(audio.isEnabled()).toBe(true);

    audio.dispose();
    expect(listeners.get(SOUND_EVENT)?.size ?? 0).toBe(0);
    expect(listeners.get('pointerdown')?.size ?? 0).toBe(0);
    expect(listeners.get('keydown')?.size ?? 0).toBe(0);
  });
});
