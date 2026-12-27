import { Raycaster, Vector3, type Object3D } from 'three';
import { sampleFallbackTerrain } from './fallbackTerrain';
import type { TerrainHit, TerrainSource } from '../types';

const raycaster = new Raycaster();
const origin = new Vector3();
const down = new Vector3(0, -1, 0);
const normalMatrix = new Vector3();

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

  normalMatrix.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
  if (normalMatrix.y < 0) {
    normalMatrix.multiplyScalar(-1);
  }

  return {
    point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
    normal: { x: normalMatrix.x, y: normalMatrix.y, z: normalMatrix.z },
    height: hit.point.y,
    source,
  };
}

export function sampleWorldTerrain(
  x: number,
  z: number,
  tilesRoot: Object3D | null,
  fallbackRoot: Object3D | null,
): TerrainHit {
  if (tilesRoot) {
    const tileHit = raycastTerrain(tilesRoot, x, z, 'tiles');
    if (tileHit) {
      return tileHit;
    }
  }

  if (fallbackRoot) {
    const fallbackHit = raycastTerrain(fallbackRoot, x, z, 'fallback');
    if (fallbackHit) {
      return fallbackHit;
    }
  }

  return sampleFallbackTerrain(x, z);
}
