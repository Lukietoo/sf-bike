import { describe, expect, it } from 'vitest';
import { geodeticToEnu } from './coordinates';
import {
  FALLBACK_SILHOUETTE_IDS,
  embarcaderoPalmStations,
  embarcaderoPierStations,
  getFallbackSilhouette,
  getFallbackSilhouettePlacements,
  goldenGateParkTreeStations,
  paintedLadyOffsets,
} from './fallbackLandmarks';
import { sampleFallbackGroundHeight } from './fallbackTerrain';
import { getLandmark, landmarkEnu } from './landmarks';

describe('fallback SF landmark placement and grounding', () => {
  it('places every requested silhouette at its San Francisco ENU coordinate', () => {
    const placements = getFallbackSilhouettePlacements();
    expect(placements.map((entry) => entry.id)).toEqual([...FALLBACK_SILHOUETTE_IDS]);

    for (const placement of placements) {
      const direct = geodeticToEnu(placement.lat, placement.lon, 0);
      expect(placement.x).toBeCloseTo(direct.x, 6);
      expect(placement.z).toBeCloseTo(direct.z, 6);
    }
  });

  it('grounds each silhouette on the fallback terrain height', () => {
    for (const placement of getFallbackSilhouettePlacements()) {
      expect(placement.groundY).toBeCloseTo(sampleFallbackGroundHeight(placement.x, placement.z), 8);
      expect(placement.groundY).toBeGreaterThan(1);
    }
  });

  it('puts downtown towers, the Ferry Building, and Coit Tower in their real neighborhoods', () => {
    const ferry = getFallbackSilhouette('ferry-building');
    const salesforce = getFallbackSilhouette('salesforce-tower');
    const transamerica = getFallbackSilhouette('transamerica-pyramid');
    const coit = getFallbackSilhouette('coit-tower');
    const embarcadero = landmarkEnu(getLandmark('embarcadero')!);
    const coitLandmark = landmarkEnu(getLandmark('coit-tower')!);

    expect(ferry.x).toBeCloseTo(embarcadero.x, 5);
    expect(ferry.z).toBeCloseTo(embarcadero.z, 5);
    expect(salesforce.z).toBeLessThan(ferry.z);
    expect(transamerica.x).toBeLessThan(ferry.x);
    expect(coit.x).toBeCloseTo(coitLandmark.x, 5);
    expect(coit.z).toBeCloseTo(coitLandmark.z, 5);
    expect(Math.hypot(coit.x - coitLandmark.x, coit.z - coitLandmark.z)).toBeLessThan(1);
    expect(coit.groundY).toBeGreaterThan(ferry.groundY + 20);
  });

  it('grounds Sutro Tower on the Twin Peaks ridge and Painted Ladies at Alamo Square', () => {
    const sutro = getFallbackSilhouette('sutro-tower');
    const ladies = getFallbackSilhouette('painted-ladies');
    const peaks = landmarkEnu(getLandmark('twin-peaks')!);
    const alamo = landmarkEnu(getLandmark('alamo-square')!);

    expect(Math.hypot(sutro.x - peaks.x, sutro.z - peaks.z)).toBeLessThan(700);
    expect(sutro.groundY).toBeGreaterThan(180);
    expect(Math.hypot(ladies.x - alamo.x, ladies.z - alamo.z)).toBeLessThan(220);
    expect(ladies.x).toBeGreaterThan(alamo.x);
    expect(paintedLadyOffsets()).toHaveLength(7);
  });

  it('lays Embarcadero piers, palms, and Golden Gate Park trees along rideable corridors', () => {
    const piers = embarcaderoPierStations();
    const palms = embarcaderoPalmStations();
    const trees = goldenGateParkTreeStations();
    const jfk = landmarkEnu(getLandmark('jfk-promenade')!);

    expect(piers.length).toBeGreaterThan(12);
    expect(palms.length).toBeGreaterThan(30);
    expect(trees.length).toBeGreaterThan(40);
    expect(piers.every((station) => station.x > 40)).toBe(true);
    expect(palms.every((station) => sampleFallbackGroundHeight(station.x, station.z) > 1)).toBe(true);
    expect(Math.min(...trees.map((station) => Math.hypot(station.x - jfk.x, station.z - jfk.z)))).toBeLessThan(
      1800,
    );
  });
});
