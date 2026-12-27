import type { TerrainHit, TerrainSource, Vec3 } from '../types';

export interface TerrainProbe {
  x: number;
  z: number;
  hit: TerrainHit | null;
}

export interface TerrainFilterOptions {
  /** Maximum height above the local median treated as a tree, roof, or spike. */
  spikeRejectMeters?: number;
  /** Maximum depth below the local median treated as a hole or missing tile. */
  pitRejectMeters?: number;
  /** Hits with a surface normal Y below this are treated as walls. */
  minNormalY?: number;
}

export interface TerrainSmootherOptions {
  /** Blend factor toward the latest filtered sample, in (0, 1]. */
  alpha?: number;
  /** Horizontal jump that resets smoothing, used after landmark teleports. */
  teleportDistance?: number;
}

const DEFAULT_SPIKE_REJECT = 1.85;
const DEFAULT_PIT_REJECT = 2.4;
const DEFAULT_MIN_NORMAL_Y = 0.28;
const DEFAULT_ALPHA = 0.34;
const DEFAULT_TELEPORT_DISTANCE = 12;

/** Bike-scale footprint: centre plus a ring of offset probes. */
export const TERRAIN_FOOTPRINT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1.15, 0],
  [-1.15, 0],
  [0, 1.15],
  [0, -1.15],
  [0.82, 0.82],
  [-0.82, 0.82],
  [0.82, -0.82],
  [-0.82, -0.82],
];

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  }
  return sorted[mid] ?? 0;
}

function normalize(vector: Vec3): Vec3 {
  const length = Math.hypot(vector.x, vector.y, vector.z) || 1;
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Combine multi-point height/normal probes, rejecting photogrammetry spikes,
 * roof overhangs, tree canopy, and near-vertical wall hits.
 */
export function filterTerrainProbes(
  probes: readonly TerrainProbe[],
  x: number,
  z: number,
  source: TerrainSource,
  options: TerrainFilterOptions = {},
): TerrainHit | null {
  const spikeReject = options.spikeRejectMeters ?? DEFAULT_SPIKE_REJECT;
  const pitReject = options.pitRejectMeters ?? DEFAULT_PIT_REJECT;
  const minNormalY = options.minNormalY ?? DEFAULT_MIN_NORMAL_Y;

  const usable = probes.filter((probe): probe is TerrainProbe & { hit: TerrainHit } => {
    return probe.hit !== null && probe.hit.normal.y >= minNormalY;
  });

  if (usable.length === 0) {
    const fallback = probes.find((probe) => probe.hit !== null)?.hit ?? null;
    return fallback;
  }

  const heightMedian = median(usable.map((probe) => probe.hit.height));
  const inliers = usable.filter((probe) => {
    const delta = probe.hit.height - heightMedian;
    return delta <= spikeReject && delta >= -pitReject;
  });
  const samples = inliers.length > 0 ? inliers : usable;

  let weightSum = 0;
  let heightSum = 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  for (const probe of samples) {
    const dist = Math.hypot(probe.x - x, probe.z - z);
    const weight = probe.x === x && probe.z === z ? 2.4 : 1 / (1 + dist);
    weightSum += weight;
    heightSum += probe.hit.height * weight;
    nx += probe.hit.normal.x * weight;
    ny += probe.hit.normal.y * weight;
    nz += probe.hit.normal.z * weight;
  }

  const height = heightSum / (weightSum || 1);
  const normal = normalize({ x: nx, y: Math.max(ny, 0.05), z: nz });

  return {
    point: { x, y: height, z },
    normal,
    height,
    source,
  };
}

export interface TerrainSmoother {
  reset(): void;
  smooth(hit: TerrainHit, x: number, z: number): TerrainHit;
}

/** Exponential smoother that keeps the bike from jittering over noisy meshes. */
export function createTerrainSmoother(options: TerrainSmootherOptions = {}): TerrainSmoother {
  const alpha = options.alpha ?? DEFAULT_ALPHA;
  const teleportDistance = options.teleportDistance ?? DEFAULT_TELEPORT_DISTANCE;

  let primed = false;
  let lastX = 0;
  let lastZ = 0;
  let height = 0;
  let normal: Vec3 = { x: 0, y: 1, z: 0 };
  let source: TerrainSource = 'analytic';

  return {
    reset() {
      primed = false;
    },
    smooth(hit, x, z) {
      const jumped = primed && Math.hypot(x - lastX, z - lastZ) > teleportDistance;
      if (!primed || jumped) {
        primed = true;
        lastX = x;
        lastZ = z;
        height = hit.height;
        normal = { ...hit.normal };
        source = hit.source;
        return {
          point: { x, y: height, z },
          normal: { ...normal },
          height,
          source,
        };
      }

      lastX = x;
      lastZ = z;
      height = lerp(height, hit.height, alpha);
      normal = normalize({
        x: lerp(normal.x, hit.normal.x, alpha),
        y: lerp(normal.y, hit.normal.y, alpha),
        z: lerp(normal.z, hit.normal.z, alpha),
      });
      source = hit.source;

      return {
        point: { x, y: height, z },
        normal: { ...normal },
        height,
        source,
      };
    },
  };
}
