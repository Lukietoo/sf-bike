import { describe, expect, it } from 'vitest';
import { parseAtmosphereEventDetail, parseAtmospherePreset } from '../src/world/atmosphere';
import { soundEnabledFromEventDetail } from '../src/bike/audio';
import {
  applyAtmosphere,
  applySound,
  ATMOSPHERE_EVENT,
  parseAtmosphere,
  SOUND_EVENT,
  type KeyValueStore,
} from '../src/ui/settings';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
}

describe('UI ↔ world atmosphere contract', () => {
  it('lets Settings kebab-case presets drive the world atmosphere parser', () => {
    const store = memoryStore();
    const target = new EventTarget();
    const seen: unknown[] = [];
    target.addEventListener(ATMOSPHERE_EVENT, (event) => {
      seen.push((event as CustomEvent).detail);
    });

    for (const preset of ['golden-hour', 'daylight', 'morning-fog', 'dusk'] as const) {
      applyAtmosphere(preset, store, target);
    }

    expect(seen).toEqual(['golden-hour', 'daylight', 'morning-fog', 'dusk']);
    expect(seen.map((detail) => parseAtmosphereEventDetail(detail))).toEqual([
      'goldenHour',
      'daylight',
      'morningFog',
      'dusk',
    ]);
  });

  it('restores Settings labels after the world rewrites camelCase storage ids', () => {
    expect(parseAtmosphere('goldenHour')).toBe('golden-hour');
    expect(parseAtmosphere('morningFog')).toBe('morning-fog');
    expect(parseAtmospherePreset('golden-hour')).toBe('goldenHour');
    expect(parseAtmospherePreset('morning-fog')).toBe('morningFog');
  });
});

describe('UI ↔ bike audio contract', () => {
  it('lets Settings boolean sound events enable and disable bike audio', () => {
    const store = memoryStore();
    const target = new EventTarget();
    const seen: unknown[] = [];
    target.addEventListener(SOUND_EVENT, (event) => {
      seen.push((event as CustomEvent).detail);
    });

    applySound(false, store, target);
    applySound(true, store, target);

    expect(seen).toEqual([false, true]);
    expect(soundEnabledFromEventDetail(seen[0], true)).toBe(false);
    expect(soundEnabledFromEventDetail(seen[1], false)).toBe(true);
    expect(store.getItem('sf-bike.sound')).toBe('on');
  });
});
