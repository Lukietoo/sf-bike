import { geodeticToEnu } from './coordinates';
import type { TerrainHit, Vec3 } from '../types';

interface Hill {
  x: number;
  z: number;
  height: number;
  radius: number;
}

function hillAt(lat: number, lon: number, height: number, radius: number): Hill {
  const point = geodeticToEnu(lat, lon, 0);
  return { x: point.x, z: point.z, height, radius };
}

const HILLS: readonly Hill[] = [
  hillAt(37.7544, -122.4477, 268, 780), // Twin Peaks
  hillAt(37.7596, -122.4269, 90, 420), // Diamond Heights shoulder
  hillAt(37.8024, -122.4058, 84, 380), // Telegraph Hill
  hillAt(37.7914, -122.4058, 72, 340), // Nob Hill
  hillAt(37.8021, -122.4187, 78, 360), // Russian Hill / Lombard
  hillAt(37.7763, -122.4347, 62, 400), // Alamo Square
  hillAt(37.7694, -122.4469, 140, 520), // Mount Sutro
  hillAt(37.7800, -122.5110, 70, 900), // Lands End ridge
  hillAt(37.7642, -122.4269, 16, 500), // Mission flats
];

function gaussian(dx: number, dz: number, radius: number): number {
  const r2 = (dx * dx + dz * dz) / (radius * radius);
  return Math.exp(-r2);
}

function shorelineX(z: number): number {
  // Embarcadero sits just east of the origin; the bay is farther east (+X).
  return 90 + 0.04 * z + 40 * Math.sin(z / 900);
}

function oceanX(z: number): number {
  // Pacific shoreline sits west of Ocean Beach / Lands End, not at the Golden Gate.
  return -9800 + 160 * Math.sin(z / 1400);
}

/**
 * Analytic San Francisco height field used by fallback rendering and as a
 * rideable backup while photorealistic tiles are still streaming in.
 */
export function sampleFallbackHeight(x: number, z: number): number {
  let height = 7;

  for (const hill of HILLS) {
    height += hill.height * gaussian(x - hill.x, z - hill.z, hill.radius);
  }

  const bay = shorelineX(z);
  if (x > bay) {
    const t = Math.min(1, (x - bay) / 80);
    height = height * (1 - t) + 0.15 * t;
  }

  const pacific = oceanX(z);
  if (x < pacific) {
    const t = Math.min(1, (pacific - x) / 120);
    height = height * (1 - t) + 0.1 * t;
  }

  return height;
}

export function sampleFallbackNormal(x: number, z: number): Vec3 {
  const eps = 2.5;
  const hL = sampleFallbackHeight(x - eps, z);
  const hR = sampleFallbackHeight(x + eps, z);
  const hD = sampleFallbackHeight(x, z - eps);
  const hU = sampleFallbackHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const length = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / length, y: ny / length, z: nz / length };
}

export function sampleFallbackTerrain(x: number, z: number): TerrainHit {
  const height = sampleFallbackHeight(x, z);
  return {
    point: { x, y: height, z },
    normal: sampleFallbackNormal(x, z),
    height,
    source: 'analytic',
  };
}
