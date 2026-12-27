import { describe, expect, it } from 'vitest';
import { geodeticToEnu } from './coordinates';
import {
  GOLDEN_GATE_DECK_HEIGHT,
  GOLDEN_GATE_DECK_SOUTH,
  GOLDEN_GATE_NORTH,
  sampleFallbackGroundHeight,
  sampleFallbackGroundNormal,
  sampleFallbackHeight,
  sampleFallbackNormal,
  sampleFallbackTerrain,
  sampleGoldenGateDeck,
} from './fallbackTerrain';
import { landmarkEnu, getLandmark } from './landmarks';

describe('fallback terrain height and normal consistency', () => {
  it('raises Twin Peaks well above the Embarcadero flats', () => {
    const peaks = landmarkEnu(getLandmark('twin-peaks')!);
    const embarcadero = landmarkEnu(getLandmark('embarcadero')!);
    expect(sampleFallbackGroundHeight(peaks.x, peaks.z)).toBeGreaterThan(
      sampleFallbackGroundHeight(embarcadero.x, embarcadero.z) + 80,
    );
  });

  it('drops the bay and Pacific below street level', () => {
    expect(sampleFallbackGroundHeight(1800, 0)).toBeLessThan(1);
    expect(sampleFallbackGroundHeight(-12200, -2000)).toBeLessThan(1);
    const sutro = landmarkEnu(getLandmark('sutro-baths')!);
    expect(sampleFallbackGroundHeight(sutro.x, sutro.z)).toBeGreaterThan(4);
  });

  it('matches finite-difference ground normals to the analytic sampler', () => {
    const samples: Array<[number, number]> = [
      [0, 0],
      [-2000, -1500],
      [-4758, -4560],
      [-6279, 935],
    ];

    for (const [x, z] of samples) {
      const eps = 2.5;
      const hL = sampleFallbackGroundHeight(x - eps, z);
      const hR = sampleFallbackGroundHeight(x + eps, z);
      const hD = sampleFallbackGroundHeight(x, z - eps);
      const hU = sampleFallbackGroundHeight(x, z + eps);
      const nx = hL - hR;
      const ny = 2 * eps;
      const nz = hD - hU;
      const length = Math.hypot(nx, ny, nz) || 1;
      const normal = sampleFallbackGroundNormal(x, z);
      expect(normal.x).toBeCloseTo(nx / length, 6);
      expect(normal.y).toBeCloseTo(ny / length, 6);
      expect(normal.z).toBeCloseTo(nz / length, 6);
      expect(normal.y).toBeGreaterThan(0.2);
    }
  });

  it('places the Golden Gate deck at the shared ride height on the span', () => {
    const midX = (GOLDEN_GATE_DECK_SOUTH.x + GOLDEN_GATE_NORTH.x) / 2;
    const midZ = (GOLDEN_GATE_DECK_SOUTH.z + GOLDEN_GATE_NORTH.z) / 2;
    const deck = sampleGoldenGateDeck(midX, midZ);
    expect(deck).not.toBeNull();
    expect(sampleFallbackHeight(midX, midZ)).toBeCloseTo(GOLDEN_GATE_DECK_HEIGHT, 5);
    expect(sampleFallbackGroundHeight(midX, midZ)).toBeLessThan(8);
    expect(sampleFallbackNormal(midX, midZ).y).toBeGreaterThan(0.95);
    expect(sampleGoldenGateDeck(midX, midZ)?.height).toBeCloseTo(GOLDEN_GATE_DECK_HEIGHT, 5);
  });

  it('keeps Hawk Hill and Crissy Field on plausible coastal elevations', () => {
    const hawk = geodeticToEnu(37.8272, -122.4997, 0);
    const crissy = geodeticToEnu(37.8039, -122.465, 0);
    expect(sampleFallbackGroundHeight(hawk.x, hawk.z)).toBeGreaterThan(80);
    expect(sampleFallbackGroundHeight(crissy.x, crissy.z)).toBeLessThan(18);
  });

  it('returns analytic TerrainHit samples aligned with height and normal helpers', () => {
    const sample = sampleFallbackTerrain(-1200, -800);
    expect(sample.source).toBe('analytic');
    expect(sample.height).toBeCloseTo(sampleFallbackHeight(-1200, -800), 8);
    expect(sample.point.y).toBe(sample.height);
    expect(sample.normal.y).toBeCloseTo(sampleFallbackNormal(-1200, -800).y, 8);
  });
});
