import { Mesh, PlaneGeometry, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { sampleFilteredTerrain, sampleWorldTerrain } from './terrainQuery';

function makeGround(height: number, size = 40): Mesh {
  const geometry = new PlaneGeometry(size, size, 8, 8);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, new MeshBasicMaterial());
  mesh.position.y = height;
  mesh.updateMatrixWorld(true);
  return mesh;
}

describe('filtered terrain raycasts', () => {
  it('samples a flat mesh near the true height with an upward normal', () => {
    const ground = makeGround(6.5);
    const hit = sampleFilteredTerrain(ground, 0, 0, 'fallback');
    expect(hit).not.toBeNull();
    expect(hit!.height).toBeCloseTo(6.5, 3);
    expect(hit!.normal.y).toBeGreaterThan(0.99);
    expect(hit!.source).toBe('fallback');
  });

  it('prefers tile hits over fallback when both roots are present', () => {
    const tiles = makeGround(21);
    const fallback = makeGround(4);
    const hit = sampleWorldTerrain(0, 0, tiles, fallback);
    expect(hit.source).toBe('tiles');
    expect(hit.height).toBeCloseTo(21, 3);
  });

  it('falls back to analytic terrain when no mesh is hit', () => {
    const hit = sampleWorldTerrain(0, 0, null, null);
    expect(hit.source).toBe('analytic');
    expect(Number.isFinite(hit.height)).toBe(true);
  });

  it('uses analytic fallback height so landmark rides stay on the draped road field', () => {
    const fallback = makeGround(4);
    const hit = sampleWorldTerrain(-3612.04, -2130.26, null, fallback);
    expect(hit.source).toBe('analytic');
    expect(hit.height).toBeGreaterThan(68.8);
    expect(hit.height).toBeLessThan(69.3);
  });
});
