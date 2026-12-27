import { describe, expect, it } from 'vitest';
import { FALLBACK_WORLD_SIZE } from './constants';
import { geodeticToEnu } from './coordinates';
import {
  EXISTING_LANDMARK_IDS,
  LANDMARKS,
  getLandmark,
  landmarkEnu,
  nearestLandmark,
} from './landmarks';

const NEW_LANDMARK_IDS = [
  'crissy-field',
  'hawk-hill',
  'presidio',
  'coit-tower',
  'sutro-baths',
  'jfk-promenade',
] as const;

describe('SF landmark presets', () => {
  it('keeps every original landmark id working', () => {
    for (const id of EXISTING_LANDMARK_IDS) {
      expect(getLandmark(id)?.id).toBe(id);
    }
  });

  it('adds the requested cycling landmarks with descriptions and headings', () => {
    for (const id of NEW_LANDMARK_IDS) {
      const landmark = getLandmark(id);
      expect(landmark).toBeDefined();
      expect(landmark!.description.length).toBeGreaterThan(12);
      expect(Number.isFinite(landmark!.heading)).toBe(true);
      expect(landmark!.lat).toBeGreaterThan(37.7);
      expect(landmark!.lat).toBeLessThan(37.85);
      expect(landmark!.lon).toBeLessThan(-122.39);
      expect(landmark!.lon).toBeGreaterThan(-122.53);
    }
  });

  it('uses unique ids and names', () => {
    const ids = LANDMARKS.map((landmark) => landmark.id);
    const names = LANDMARKS.map((landmark) => landmark.name);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('converts landmark lat/lon into the local ENU frame', () => {
    const coit = getLandmark('coit-tower')!;
    const enu = landmarkEnu(coit);
    const direct = geodeticToEnu(coit.lat, coit.lon, 0);
    expect(enu.x).toBeCloseTo(direct.x, 6);
    expect(enu.z).toBeCloseTo(direct.z, 6);
    expect(enu.y).toBe(coit.height);
    expect(enu.x).toBeLessThan(0);
    expect(enu.z).toBeGreaterThan(0);
  });

  it('places Hawk Hill north of the Golden Gate and Sutro Baths on the west coast', () => {
    const hawk = landmarkEnu(getLandmark('hawk-hill')!);
    const gate = landmarkEnu(getLandmark('golden-gate')!);
    const sutro = landmarkEnu(getLandmark('sutro-baths')!);
    expect(hawk.z).toBeGreaterThan(gate.z);
    expect(sutro.x).toBeLessThan(gate.x);
  });

  it('keeps every landmark inside the fallback terrain extents', () => {
    const half = FALLBACK_WORLD_SIZE / 2 - 250;
    for (const landmark of LANDMARKS) {
      const point = landmarkEnu(landmark);
      expect(Math.abs(point.x)).toBeLessThan(half);
      expect(Math.abs(point.z)).toBeLessThan(half);
    }
  });

  it('returns the nearest landmark in ENU space', () => {
    const origin = landmarkEnu(getLandmark('embarcadero')!);
    expect(nearestLandmark(origin.x + 4, origin.z - 3).id).toBe('embarcadero');
    const jfk = landmarkEnu(getLandmark('jfk-promenade')!);
    expect(nearestLandmark(jfk.x, jfk.z).id).toBe('jfk-promenade');
  });
});
