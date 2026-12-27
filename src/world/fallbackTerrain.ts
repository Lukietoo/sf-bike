import { geodeticToEnu } from './coordinates';
import { isNamedCyclingCorridor } from './fallbackRoads';
import type { TerrainHit, Vec3 } from '../types';

interface Hill {
  x: number;
  z: number;
  height: number;
  radius: number;
}

interface FlattenRegion {
  x: number;
  z: number;
  radius: number;
  height: number;
}

function hillAt(lat: number, lon: number, height: number, radius: number): Hill {
  const point = geodeticToEnu(lat, lon, 0);
  return { x: point.x, z: point.z, height, radius };
}

function regionAt(lat: number, lon: number, radius: number, height: number): FlattenRegion {
  const point = geodeticToEnu(lat, lon, 0);
  return { x: point.x, z: point.z, radius, height };
}

const HILLS: readonly Hill[] = [
  hillAt(37.7544, -122.4477, 268, 780), // Twin Peaks
  hillAt(37.7386, -122.4547, 272, 640), // Mount Davidson
  hillAt(37.7596, -122.4574, 248, 520), // Mount Sutro
  hillAt(37.7596, -122.4269, 90, 420), // Diamond Heights shoulder
  hillAt(37.8024, -122.4058, 84, 380), // Telegraph Hill
  hillAt(37.7914, -122.4058, 72, 340), // Nob Hill
  hillAt(37.7925, -122.4382, 92, 430), // Pacific Heights
  hillAt(37.8021, -122.4187, 78, 360), // Russian Hill / Lombard
  hillAt(37.7763, -122.4347, 62, 400), // Alamo Square
  hillAt(37.7586, -122.4006, 88, 360), // Potrero Hill
  hillAt(37.7431, -122.4156, 108, 430), // Bernal Heights
  hillAt(37.7769, -122.4506, 78, 280), // Lone Mountain
  hillAt(37.7994, -122.4588, 64, 720), // Presidio ridge
  hillAt(37.7642, -122.4269, 16, 500), // Mission flats
  hillAt(37.78, -122.511, 70, 900), // Lands End ridge
  hillAt(37.8272, -122.4997, 248, 540), // Hawk Hill
  hillAt(37.8328, -122.5088, 170, 860), // Marin Headlands
];

const FLATS: readonly FlattenRegion[] = [
  regionAt(37.8039, -122.465, 780, 3.2), // Crissy Field
  regionAt(37.7694, -122.4862, 920, 62), // Golden Gate Park / JFK
  regionAt(37.7594, -122.5107, 700, 4.5), // Ocean Beach
];

export const GOLDEN_GATE_SOUTH = geodeticToEnu(37.8086, -122.4756, 0);
export const GOLDEN_GATE_SOUTH_TOWER = geodeticToEnu(37.8199, -122.4783, 0);
export const GOLDEN_GATE_NORTH_TOWER = geodeticToEnu(37.8267, -122.4795, 0);
export const GOLDEN_GATE_DECK_HEIGHT = 67;
export const GOLDEN_GATE_DECK_THICKNESS = 2.2;
export const GOLDEN_GATE_DECK_WIDTH = 27;
export const GOLDEN_GATE_TOWER_HEIGHT = 227;

const TOWER_DX = GOLDEN_GATE_NORTH_TOWER.x - GOLDEN_GATE_SOUTH_TOWER.x;
const TOWER_DZ = GOLDEN_GATE_NORTH_TOWER.z - GOLDEN_GATE_SOUTH_TOWER.z;
const TOWER_SPAN = Math.hypot(TOWER_DX, TOWER_DZ) || 1;
const TOWER_UX = TOWER_DX / TOWER_SPAN;
const TOWER_UZ = TOWER_DZ / TOWER_SPAN;
const SOUTH_APPROACH = 320;
const NORTH_APPROACH = 260;

export const GOLDEN_GATE_DECK_SOUTH = {
  x: GOLDEN_GATE_SOUTH_TOWER.x - TOWER_UX * SOUTH_APPROACH,
  y: 0,
  z: GOLDEN_GATE_SOUTH_TOWER.z - TOWER_UZ * SOUTH_APPROACH,
};
export const GOLDEN_GATE_NORTH = {
  x: GOLDEN_GATE_NORTH_TOWER.x + TOWER_UX * NORTH_APPROACH,
  y: 0,
  z: GOLDEN_GATE_NORTH_TOWER.z + TOWER_UZ * NORTH_APPROACH,
};

const SPAN_DX = GOLDEN_GATE_NORTH.x - GOLDEN_GATE_DECK_SOUTH.x;
const SPAN_DZ = GOLDEN_GATE_NORTH.z - GOLDEN_GATE_DECK_SOUTH.z;
const SPAN_LENGTH = Math.hypot(SPAN_DX, SPAN_DZ) || 1;
const SPAN_UX = SPAN_DX / SPAN_LENGTH;
const SPAN_UZ = SPAN_DZ / SPAN_LENGTH;

function gaussian(dx: number, dz: number, radius: number): number {
  const r2 = (dx * dx + dz * dz) / (radius * radius);
  return Math.exp(-r2);
}

export function shorelineX(z: number): number {
  // Embarcadero sits just east of the origin; the bay is farther east (+X).
  return 90 + 0.04 * z + 40 * Math.sin(z / 900);
}

export function oceanX(z: number): number {
  // Pacific shoreline sits west of Ocean Beach, Lands End, and Sutro Baths.
  return -11480 + 140 * Math.sin(z / 1400);
}

export function straitSouthZ(x: number): number {
  // Approximate Golden Gate strait: water north of the SF peninsula near the bridge.
  return 2480 + 0.08 * (x + 7400);
}

/**
 * Ground-only San Francisco height field. The visual fallback mesh is displaced
 * with this function so analytic sampling stays aligned with the rendered hills.
 */
export function sampleFallbackGroundHeight(x: number, z: number): number {
  let height = 7;

  for (const hill of HILLS) {
    height += hill.height * gaussian(x - hill.x, z - hill.z, hill.radius);
  }

  for (const flat of FLATS) {
    const t = gaussian(x - flat.x, z - flat.z, flat.radius);
    height = height * (1 - t * 0.82) + flat.height * (t * 0.82);
  }

  const bay = shorelineX(z);
  if (x > bay) {
    const t = Math.min(1, (x - bay) / 80);
    height = height * (1 - t) + 0.15 * t;
  }

  const pacific = oceanX(z);
  if (x < pacific && z < 2200) {
    const t = Math.min(1, (pacific - x) / 120);
    height = height * (1 - t) + 0.1 * t;
  }

  // Golden Gate strait only: keep Marin / Hawk Hill as land north of the span.
  if (z > 2920 && z < 3920 && x < -6900 && x > -8300) {
    const edge = Math.min(z - 2920, 3920 - z, x + 8300, -6900 - x);
    const t = Math.min(1, Math.max(0, edge / 80));
    height = height * (1 - t) + 0.12 * t;
  }

  return height;
}

export interface GoldenGateDeckHit {
  height: number;
  along: number;
  lateral: number;
}

export function sampleGoldenGateDeck(x: number, z: number): GoldenGateDeckHit | null {
  const dx = x - GOLDEN_GATE_DECK_SOUTH.x;
  const dz = z - GOLDEN_GATE_DECK_SOUTH.z;
  const along = dx * SPAN_UX + dz * SPAN_UZ;
  const lateral = dx * -SPAN_UZ + dz * SPAN_UX;
  if (along < -8 || along > SPAN_LENGTH + 8) {
    return null;
  }
  if (Math.abs(lateral) > GOLDEN_GATE_DECK_WIDTH / 2) {
    return null;
  }

  return {
    height: GOLDEN_GATE_DECK_HEIGHT,
    along,
    lateral,
  };
}

export function goldenGateSpanLength(): number {
  return SPAN_LENGTH;
}

export function goldenGateSpanHeading(): number {
  return Math.atan2(SPAN_UX, SPAN_UZ);
}

/**
 * Rideable fallback height: sculpted ground, with the Golden Gate deck taking
 * priority when the sample lies on the span.
 */
export function sampleFallbackHeight(x: number, z: number): number {
  const ground = sampleFallbackGroundHeight(x, z);
  const deck = sampleGoldenGateDeck(x, z);
  if (deck) {
    return Math.max(ground, deck.height);
  }
  return ground;
}

function finiteNormal(sample: (x: number, z: number) => number, x: number, z: number): Vec3 {
  const eps = 2.5;
  const hL = sample(x - eps, z);
  const hR = sample(x + eps, z);
  const hD = sample(x, z - eps);
  const hU = sample(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const length = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / length, y: ny / length, z: nz / length };
}

export function sampleFallbackGroundNormal(x: number, z: number): Vec3 {
  return finiteNormal(sampleFallbackGroundHeight, x, z);
}

export function sampleFallbackNormal(x: number, z: number): Vec3 {
  const deck = sampleGoldenGateDeck(x, z);
  if (deck) {
    return finiteNormal(sampleFallbackHeight, x, z);
  }
  return sampleFallbackGroundNormal(x, z);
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

export type SurfaceKind = 'water' | 'sand' | 'park' | 'road' | 'urban' | 'hill';

const PARK_JFK = geodeticToEnu(37.7694, -122.4862, 0);
const PARK_PRESIDIO = geodeticToEnu(37.799, -122.466, 0);
const PARK_CRISSY = geodeticToEnu(37.8039, -122.465, 0);

export function classifyFallbackSurface(x: number, z: number): SurfaceKind {
  const ground = sampleFallbackGroundHeight(x, z);
  if (ground < 0.45) {
    return 'water';
  }
  if (ground < 5.2 && (x < oceanX(z) + 280 || (z > 700 && x < -5600 && x > -7200))) {
    return 'sand';
  }

  const park =
    gaussian(x - PARK_JFK.x, z - PARK_JFK.z, 1100) > 0.28 ||
    gaussian(x - PARK_PRESIDIO.x, z - PARK_PRESIDIO.z, 900) > 0.3 ||
    gaussian(x - PARK_CRISSY.x, z - PARK_CRISSY.z, 700) > 0.35;
  if (park && ground > 2) {
    return 'park';
  }

  if ((isFallbackRoad(x, z) || isNamedCyclingCorridor(x, z)) && ground >= 1.2) {
    return 'road';
  }
  if (ground > 55) {
    return 'hill';
  }
  return 'urban';
}

/** Readable SF street grid: axis-aligned west-side blocks plus a Market-rotated downtown. */
export function isFallbackRoad(x: number, z: number): boolean {
  const westSpacing = 110;
  const westWidth = 9;
  const west =
    x < -1800 &&
    x > -10200 &&
    z > -6200 &&
    z < 1800 &&
    (Math.abs(mod(x, westSpacing)) < westWidth / 2 || Math.abs(mod(z, westSpacing)) < westWidth / 2);

  const marketAngle = Math.atan2(-0.72, -0.69);
  const cos = Math.cos(-marketAngle);
  const sin = Math.sin(-marketAngle);
  const rx = x * cos - z * sin;
  const rz = x * sin + z * cos;
  const downtownSpacing = 96;
  const downtownWidth = 10;
  const downtown =
    x > -4200 &&
    x < 200 &&
    z > -5200 &&
    z < 1600 &&
    (Math.abs(mod(rx, downtownSpacing)) < downtownWidth / 2 ||
      Math.abs(mod(rz, downtownSpacing)) < downtownWidth / 2);

  return west || downtown;
}

function mod(value: number, spacing: number): number {
  const wrapped = ((value % spacing) + spacing) % spacing;
  return wrapped > spacing / 2 ? wrapped - spacing : wrapped;
}

export function fallbackSurfaceColor(x: number, z: number): { r: number; g: number; b: number } {
  switch (classifyFallbackSurface(x, z)) {
    case 'water':
      return { r: 0.16, g: 0.38, b: 0.48 };
    case 'sand':
      return { r: 0.76, g: 0.7, b: 0.52 };
    case 'park':
      return { r: 0.33, g: 0.48, b: 0.28 };
    case 'road':
      return { r: 0.22, g: 0.23, b: 0.24 };
    case 'hill':
      return { r: 0.42, g: 0.5, b: 0.32 };
    default:
      return { r: 0.55, g: 0.53, b: 0.46 };
  }
}
