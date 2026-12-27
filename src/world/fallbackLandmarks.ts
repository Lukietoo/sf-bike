import { geodeticToEnu } from './coordinates';
import { sampleFallbackGroundHeight } from './fallbackTerrain';

export const FALLBACK_SILHOUETTE_IDS = [
  'salesforce-tower',
  'transamerica-pyramid',
  'ferry-building',
  'coit-tower',
  'sutro-tower',
  'painted-ladies',
  'embarcadero-piers',
  'golden-gate-park-trees',
] as const;

export type FallbackSilhouetteId = (typeof FALLBACK_SILHOUETTE_IDS)[number];

export interface FallbackSilhouettePlacement {
  id: FallbackSilhouetteId;
  name: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  groundY: number;
  visualHeight: number;
}

interface SilhouetteSpec {
  id: FallbackSilhouetteId;
  name: string;
  lat: number;
  lon: number;
  visualHeight: number;
}

const SPECS: readonly SilhouetteSpec[] = [
  {
    id: 'salesforce-tower',
    name: 'Salesforce Tower',
    lat: 37.7897,
    lon: -122.3972,
    visualHeight: 326,
  },
  {
    id: 'transamerica-pyramid',
    name: 'Transamerica Pyramid',
    lat: 37.7952,
    lon: -122.4028,
    visualHeight: 260,
  },
  {
    id: 'ferry-building',
    name: 'Ferry Building',
    lat: 37.7955,
    lon: -122.3937,
    visualHeight: 74,
  },
  {
    id: 'coit-tower',
    name: 'Coit Tower',
    lat: 37.8024,
    lon: -122.4058,
    visualHeight: 64,
  },
  {
    id: 'sutro-tower',
    name: 'Sutro Tower',
    lat: 37.7552,
    lon: -122.4528,
    visualHeight: 184,
  },
  {
    id: 'painted-ladies',
    name: 'Painted Ladies',
    lat: 37.77615,
    lon: -122.43292,
    visualHeight: 16,
  },
  {
    id: 'embarcadero-piers',
    name: 'Embarcadero piers',
    lat: 37.7955,
    lon: -122.3924,
    visualHeight: 8,
  },
  {
    id: 'golden-gate-park-trees',
    name: 'Golden Gate Park trees',
    lat: 37.7694,
    lon: -122.4862,
    visualHeight: 14,
  },
];

/** Keep landmark masses off teleport spawn points so chase cameras stay clear. */
export const FERRY_BUILDING_VISUAL_OFFSET = { x: 52, z: 78 };
export const COIT_TOWER_VISUAL_OFFSET = { x: 108, z: 86 };

export function groundedPoint(lat: number, lon: number): { x: number; z: number; groundY: number } {
  const point = geodeticToEnu(lat, lon, 0);
  return {
    x: point.x,
    z: point.z,
    groundY: sampleFallbackGroundHeight(point.x, point.z),
  };
}

export function getFallbackSilhouettePlacements(): FallbackSilhouettePlacement[] {
  return SPECS.map((spec) => {
    const grounded = groundedPoint(spec.lat, spec.lon);
    return {
      ...spec,
      ...grounded,
    };
  });
}

export function getFallbackSilhouette(id: FallbackSilhouetteId): FallbackSilhouettePlacement {
  const placement = getFallbackSilhouettePlacements().find((entry) => entry.id === id);
  if (!placement) {
    throw new Error(`Missing fallback silhouette: ${id}`);
  }
  return placement;
}

export const PAINTED_LADY_COLORS = [0xf2e2c4, 0x7ea0c4, 0xd9847a, 0xe8d36a, 0x8fbf9a, 0xc9a0c8, 0xf0c9a0] as const;

export function paintedLadyOffsets(): Array<{ x: number; z: number; color: number }> {
  return PAINTED_LADY_COLORS.map((color, index) => ({
    x: 0,
    z: (index - (PAINTED_LADY_COLORS.length - 1) / 2) * 11.5,
    color,
  }));
}

export function embarcaderoPierStations(): Array<{ x: number; z: number; heading: number }> {
  const stations: Array<{ x: number; z: number; heading: number }> = [];
  for (let z = -1600; z <= 1200; z += 145) {
    const shore = 90 + 0.04 * z + 40 * Math.sin(z / 900);
    stations.push({ x: Math.max(shore, 36) + 28, z, heading: Math.PI / 2 });
  }
  return stations;
}

export function embarcaderoPalmStations(): Array<{ x: number; z: number }> {
  const stations: Array<{ x: number; z: number }> = [];
  for (let z = -1500; z <= 1100; z += 42) {
    const shore = 90 + 0.04 * z + 40 * Math.sin(z / 900);
    stations.push({ x: shore - 58, z });
  }
  return stations;
}

export function goldenGateParkTreeStations(): Array<{ x: number; z: number; scale: number }> {
  const start = geodeticToEnu(37.7712, -122.4688, 0);
  const end = geodeticToEnu(37.7704, -122.5104, 0);
  const stations: Array<{ x: number; z: number; scale: number }> = [];
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz) || 1;
  const ux = dx / length;
  const uz = dz / length;
  const px = -uz;
  const pz = ux;
  const count = 72;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const side = i % 2 === 0 ? 1 : -1;
    const alongJitter = ((i * 17) % 9) - 4;
    const lateral = 18 + (i % 5) * 3.4;
    stations.push({
      x: start.x + ux * (t * length + alongJitter) + px * lateral * side,
      z: start.z + uz * (t * length + alongJitter) + pz * lateral * side,
      scale: 0.82 + (i % 6) * 0.07,
    });
  }
  return stations;
}
