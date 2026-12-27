import { describe, expect, it } from 'vitest';
import {
  ecefToGeodetic,
  enuToGeodetic,
  geodeticToEcef,
  geodeticToEnu,
} from '../src/world/coordinates';
import { SF_ORIGIN } from '../src/world/constants';
import { FALLBACK_WORLD_SIZE } from '../src/world/constants';
import { LANDMARKS, landmarkEnu } from '../src/world/landmarks';

describe('ENU coordinate conversion', () => {
  it('places the Ferry Building origin at the local origin', () => {
    const point = geodeticToEnu(SF_ORIGIN.lat, SF_ORIGIN.lon, SF_ORIGIN.height);
    expect(point.x).toBeCloseTo(0, 6);
    expect(point.y).toBeCloseTo(0, 6);
    expect(point.z).toBeCloseTo(0, 6);
  });

  it('maps east and north offsets onto +X and +Z', () => {
    const east = geodeticToEnu(SF_ORIGIN.lat, SF_ORIGIN.lon + 0.01, 0);
    const north = geodeticToEnu(SF_ORIGIN.lat + 0.01, SF_ORIGIN.lon, 0);

    expect(east.x).toBeGreaterThan(800);
    expect(Math.abs(east.z)).toBeLessThan(20);
    expect(north.z).toBeGreaterThan(1000);
    expect(Math.abs(north.x)).toBeLessThan(20);
  });

  it('round-trips geodetic coordinates through ENU', () => {
    const sample = { lat: 37.8021, lon: -122.4187, height: 58 };
    const enu = geodeticToEnu(sample.lat, sample.lon, sample.height);
    const geo = enuToGeodetic(enu.x, enu.y, enu.z);

    expect(geo.lat).toBeCloseTo(sample.lat, 6);
    expect(geo.lon).toBeCloseTo(sample.lon, 6);
    expect(geo.height).toBeCloseTo(sample.height, 3);
  });

  it('round-trips ECEF and geodetic coordinates', () => {
    const ecef = geodeticToEcef(37.7544, -122.4477, 280);
    const geo = ecefToGeodetic(ecef.x, ecef.y, ecef.z);
    expect(geo.lat).toBeCloseTo(37.7544, 6);
    expect(geo.lon).toBeCloseTo(-122.4477, 6);
    expect(geo.height).toBeCloseTo(280, 3);
  });

  it('places Golden Gate Bridge west and north of the Embarcadero', () => {
    const bridge = LANDMARKS.find((landmark) => landmark.id === 'golden-gate');
    expect(bridge).toBeDefined();
    const point = landmarkEnu(bridge!);
    expect(point.x).toBeLessThan(-5000);
    expect(point.z).toBeGreaterThan(1000);
  });

  it('keeps every landmark inside the fallback terrain extents', () => {
    const half = FALLBACK_WORLD_SIZE / 2 - 250;
    for (const landmark of LANDMARKS) {
      const point = landmarkEnu(landmark);
      expect(Math.abs(point.x)).toBeLessThan(half);
      expect(Math.abs(point.z)).toBeLessThan(half);
    }
  });
});
