import { Raycaster, Vector3, type Object3D } from 'three';
import { sampleFallbackTerrain } from './fallbackTerrain';
import {
  TERRAIN_FOOTPRINT_OFFSETS,
  filterTerrainProbes,
  type TerrainProbe,
} from './terrainFilter';
import type { TerrainHit, TerrainSource } from '../types';

const raycaster = new Raycaster();
const origin = new Vector3();
const down = new Vector3(0, -1, 0);
const worldNormal = new Vector3();

export function raycastTerrain(
  target: Object3D,
  x: number,
  z: number,
  source: TerrainSource,
  maxHeight = 2500,
): TerrainHit | null {
  origin.set(x, maxHeight, z);
  raycaster.set(origin, down);
  raycaster.far = maxHeight + 400;

  const hits = raycaster.intersectObject(target, true);
  const hit = hits[0];
  if (!hit || !hit.face) {
    return null;
  }

  worldNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
  if (worldNormal.y < 0) {
    worldNormal.multiplyScalar(-1);
  }

  return {
    point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
    normal: { x: worldNormal.x, y: worldNormal.y, z: worldNormal.z },
    height: hit.point.y,
    source,
  };
}

export function probeTerrainFootprint(
  target: Object3D,
  x: number,
  z: number,
  source: TerrainSource,
): TerrainProbe[] {
  return TERRAIN_FOOTPRINT_OFFSETS.map(([dx, dz]) => ({
    x: x + dx,
    z: z + dz,
    hit: raycastTerrain(target, x + dx, z + dz, source),
  }));
}

export function sampleFilteredTerrain(
  target: Object3D,
  x: number,
  z: number,
  source: TerrainSource,
): TerrainHit | null {
  const probes = probeTerrainFootprint(target, x, z, source);
  return filterTerrainProbes(probes, x, z, source);
}

export function sampleWorldTerrain(
  x: number,
  z: number,
  tilesRoot: Object3D | null,
  fallbackRoot: Object3D | null,
): TerrainHit {
  if (tilesRoot) {
    const tileHit = sampleFilteredTerrain(tilesRoot, x, z, 'tiles');
    if (tileHit) {
      return tileHit;
    }
  }

  if (fallbackRoot) {
    // The fallback ground mesh is a coarse 24 km grid, while roads are draped on
    // the analytic height field. Raycasting the mesh can bury the bike under the
    // visible road after a landmark teleport, so ride height uses the analytic field.
    return sampleFallbackTerrain(x, z);
  }

  return sampleFallbackTerrain(x, z);
}
