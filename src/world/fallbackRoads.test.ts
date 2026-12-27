import { describe, expect, it } from 'vitest';
import {
  ROAD_CORRIDORS,
  distanceToPolyline,
  getRoadCorridor,
  isNamedCyclingCorridor,
  isOnRoadCorridor,
  lombardCrookAmplitude,
} from './fallbackRoads';
import { classifyFallbackSurface, sampleFallbackGroundHeight } from './fallbackTerrain';
import { getLandmark, landmarkEnu } from './landmarks';

describe('fallback SF cycling road corridors', () => {
  it('defines Embarcadero, Market, Lombard, and the Golden Gate deck', () => {
    expect(ROAD_CORRIDORS.map((corridor) => corridor.id)).toEqual([
      'embarcadero',
      'market',
      'lombard',
      'golden-gate-deck',
    ]);
    for (const corridor of ROAD_CORRIDORS) {
      expect(corridor.points.length).toBeGreaterThan(4);
      expect(corridor.width).toBeGreaterThan(8);
    }
  });

  it('runs the Embarcadero along the waterfront past the Ferry Building', () => {
    const embarcadero = getRoadCorridor('embarcadero');
    const origin = landmarkEnu(getLandmark('embarcadero')!);
    expect(distanceToPolyline(origin.x, origin.z, embarcadero.points)).toBeLessThan(70);
    expect(isOnRoadCorridor(origin.x + 20, origin.z, embarcadero, 40)).toBe(true);
    expect(sampleFallbackGroundHeight(embarcadero.points[10]![0], embarcadero.points[10]![1])).toBeGreaterThan(1);
  });

  it('runs Market Street southwest from the Ferry Building', () => {
    const market = getRoadCorridor('market');
    const start = market.points[0]!;
    const end = market.points[market.points.length - 1]!;
    expect(start[0]).toBeCloseTo(0, 0);
    expect(start[1]).toBeCloseTo(0, 0);
    expect(end[0]).toBeLessThan(start[0] - 1500);
    expect(end[1]).toBeLessThan(start[1] - 1500);
    expect(isNamedCyclingCorridor(start[0], start[1])).toBe(true);
  });

  it('gives Lombard Street a readable crooked-block cue on Russian Hill', () => {
    const lombard = getRoadCorridor('lombard');
    const landmark = landmarkEnu(getLandmark('lombard')!);
    expect(distanceToPolyline(landmark.x, landmark.z, lombard.points)).toBeLessThan(12);
    expect(lombardCrookAmplitude()).toBeGreaterThan(8);
    expect(sampleFallbackGroundHeight(landmark.x, landmark.z)).toBeGreaterThan(40);
  });

  it('keeps the Golden Gate deck corridor on the rideable span', () => {
    const deck = getRoadCorridor('golden-gate-deck');
    const gate = landmarkEnu(getLandmark('golden-gate')!);
    const mid = deck.points[Math.floor(deck.points.length / 2)]!;
    expect(deck.draped).toBe(false);
    expect(distanceToPolyline(gate.x, gate.z, deck.points)).toBeLessThan(80);
    expect(mid[0]).toBeLessThan(-7000);
    const embarcadero = getRoadCorridor('embarcadero').points[20]!;
    expect(classifyFallbackSurface(embarcadero[0], embarcadero[1])).toBe('road');
  });
});
