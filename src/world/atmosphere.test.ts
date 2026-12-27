import { PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ATMOSPHERE_EVENT,
  ATMOSPHERE_PRESET_IDS,
  ATMOSPHERE_STORAGE_KEY,
  DEFAULT_ATMOSPHERE,
  getAtmospherePreset,
  parseAtmosphereEventDetail,
  parseAtmospherePreset,
  readAtmospherePreset,
  writeAtmospherePreset,
} from './atmosphere';
import { createSkyRig } from './sky';

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function stubRenderer(): WebGLRenderer {
  return {
    shadowMap: { enabled: false, type: 0 },
    toneMappingExposure: 1,
  } as unknown as WebGLRenderer;
}

describe('San Francisco atmosphere presets', () => {
  const originalWindow = globalThis.window;
  const originalStorage = globalThis.localStorage;
  let storage: MemoryStorage;
  let listeners: Map<string, Set<EventListener>>;

  beforeEach(() => {
    storage = new MemoryStorage();
    listeners = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: storage,
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener(type: string, listener: EventListener) {
          const bucket = listeners.get(type) ?? new Set<EventListener>();
          bucket.add(listener);
          listeners.set(type, bucket);
        },
        removeEventListener(type: string, listener: EventListener) {
          listeners.get(type)?.delete(listener);
        },
        dispatchEvent(event: Event) {
          for (const listener of listeners.get(event.type) ?? []) {
            listener(event);
          }
          return true;
        },
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: originalStorage });
  });

  it('defines four distinct polished presets and defaults to goldenHour', () => {
    expect(ATMOSPHERE_PRESET_IDS).toEqual(['goldenHour', 'daylight', 'morningFog', 'dusk']);
    expect(DEFAULT_ATMOSPHERE).toBe('goldenHour');
    expect(parseAtmospherePreset('nope')).toBe('goldenHour');
    expect(parseAtmospherePreset(null)).toBe('goldenHour');

    const fog = getAtmospherePreset('morningFog');
    const day = getAtmospherePreset('daylight');
    const dusk = getAtmospherePreset('dusk');
    const golden = getAtmospherePreset('goldenHour');
    expect(fog.fogDensity).toBeGreaterThan(day.fogDensity);
    expect(day.sunIntensity).toBeGreaterThan(fog.sunIntensity);
    expect(dusk.sunDirection.y).toBeLessThan(golden.sunDirection.y);
    expect(golden.horizonColor).not.toBe(day.horizonColor);
  });

  it('persists and reads sf-bike.atmosphere, falling back when storage is missing or invalid', () => {
    expect(readAtmospherePreset()).toBe('goldenHour');
    writeAtmospherePreset('dusk');
    expect(storage.getItem(ATMOSPHERE_STORAGE_KEY)).toBe('dusk');
    expect(readAtmospherePreset()).toBe('dusk');

    storage.setItem(ATMOSPHERE_STORAGE_KEY, 'midnight');
    expect(readAtmospherePreset()).toBe('goldenHour');

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });
    expect(readAtmospherePreset()).toBe('goldenHour');
    expect(() => writeAtmospherePreset('daylight')).not.toThrow();
  });

  it('parses string and object sf-bike:atmosphere payloads', () => {
    expect(parseAtmosphereEventDetail('morningFog')).toBe('morningFog');
    expect(parseAtmosphereEventDetail({ preset: 'daylight' })).toBe('daylight');
    expect(parseAtmosphereEventDetail({ atmosphere: 'dusk' })).toBe('dusk');
    expect(parseAtmosphereEventDetail({ preset: 'nope' })).toBeNull();
    expect(parseAtmosphereEventDetail(undefined)).toBeNull();
  });

  it('accepts Settings kebab-case ids from sf-bike:atmosphere and localStorage', () => {
    expect(parseAtmosphereEventDetail('golden-hour')).toBe('goldenHour');
    expect(parseAtmosphereEventDetail('morning-fog')).toBe('morningFog');
    expect(parseAtmosphereEventDetail({ preset: 'morning-fog' })).toBe('morningFog');
    expect(parseAtmospherePreset('golden-hour')).toBe('goldenHour');
    storage.setItem(ATMOSPHERE_STORAGE_KEY, 'morning-fog');
    expect(readAtmospherePreset()).toBe('morningFog');
  });

  it('applies presets to the sky dome, sun, hemisphere light, and fog', () => {
    const scene = new Scene();
    const renderer = stubRenderer();
    const sky = createSkyRig(scene, renderer);
    const camera = new PerspectiveCamera();

    sky.applyAtmosphere('morningFog');
    sky.update(camera);
    expect(sky.getAtmosphere()).toBe('morningFog');
    expect(scene.fog).toBeTruthy();
    expect((scene.fog as { density: number }).density).toBeCloseTo(
      getAtmospherePreset('morningFog').fogDensity,
      8,
    );
    expect(sky.sun.intensity).toBeCloseTo(getAtmospherePreset('morningFog').sunIntensity, 5);
    expect(scene.getObjectByName('sf-sky-dome')).toBeTruthy();
    expect(scene.getObjectByName('sf-hemisphere-light')).toBeTruthy();

    sky.applyAtmosphere('dusk');
    expect(sky.getAtmosphere()).toBe('dusk');
    expect(sky.sun.intensity).toBeCloseTo(getAtmospherePreset('dusk').sunIntensity, 5);
    sky.dispose();
    expect(scene.fog).toBeNull();
  });

  it('updates atmosphere from window events and removes the listener on cleanup', async () => {
    const { createWorld } = await import('./index');
    const scene = new Scene();
    const world = createWorld({
      scene,
      renderer: stubRenderer(),
      apiKey: null,
    });

    expect(listeners.get(ATMOSPHERE_EVENT)?.size).toBe(1);

    window.dispatchEvent(new CustomEvent(ATMOSPHERE_EVENT, { detail: 'morningFog' }));
    expect(storage.getItem(ATMOSPHERE_STORAGE_KEY)).toBe('morningFog');
    expect((scene.fog as { density: number }).density).toBeCloseTo(
      getAtmospherePreset('morningFog').fogDensity,
      8,
    );

    window.dispatchEvent(new CustomEvent(ATMOSPHERE_EVENT, { detail: { preset: 'daylight' } }));
    expect(storage.getItem(ATMOSPHERE_STORAGE_KEY)).toBe('daylight');

    window.dispatchEvent(new CustomEvent(ATMOSPHERE_EVENT, { detail: { atmosphere: 'dusk' } }));
    expect(storage.getItem(ATMOSPHERE_STORAGE_KEY)).toBe('dusk');

    window.dispatchEvent(new CustomEvent(ATMOSPHERE_EVENT, { detail: 'morning-fog' }));
    expect(storage.getItem(ATMOSPHERE_STORAGE_KEY)).toBe('morningFog');
    expect((scene.fog as { density: number }).density).toBeCloseTo(
      getAtmospherePreset('morningFog').fogDensity,
      8,
    );

    window.dispatchEvent(new CustomEvent(ATMOSPHERE_EVENT, { detail: 'golden-hour' }));
    expect(storage.getItem(ATMOSPHERE_STORAGE_KEY)).toBe('goldenHour');
    expect(scene.getObjectByName('sf-sky-dome')).toBeTruthy();
    expect(scene.getObjectByName('fallback-world')?.visible).toBe(true);

    world.dispose();
    expect(listeners.get(ATMOSPHERE_EVENT)?.size ?? 0).toBe(0);
  });
});
