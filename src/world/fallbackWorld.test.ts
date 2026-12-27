import { InstancedMesh, Mesh, Scene, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { createFallbackWorld } from './fallback';
import { FALLBACK_SILHOUETTE_IDS, getFallbackSilhouette } from './fallbackLandmarks';
import { sampleFallbackGroundHeight, sampleFallbackHeight } from './fallbackTerrain';
import { createWorld } from './index';
import { landmarkEnu, getLandmark } from './landmarks';

function stubRenderer(): WebGLRenderer {
  return {
    shadowMap: { enabled: false, type: 0 },
    toneMappingExposure: 1,
  } as unknown as WebGLRenderer;
}

describe('fallback world silhouettes and decorative raycasts', () => {
  it('builds named landmark silhouettes grounded on the fallback terrain', () => {
    const world = createFallbackWorld();
    const names = [
      'landmark-salesforce-tower',
      'landmark-transamerica-pyramid',
      'landmark-ferry-building',
      'landmark-coit-tower',
      'landmark-sutro-tower',
      'landmark-painted-ladies',
      'landmark-embarcadero-piers',
      'landmark-golden-gate-park-trees',
    ];

    for (const name of names) {
      expect(world.group.getObjectByName(name)).toBeTruthy();
    }

    const ferry = world.group.getObjectByName('landmark-ferry-building')!;
    const place = getFallbackSilhouette('ferry-building');
    expect(ferry.position.x).toBeCloseTo(place.x + 52, 5);
    expect(ferry.position.z).toBeCloseTo(place.z + 78, 5);
    const coit = world.group.getObjectByName('landmark-coit-tower')!;
    const coitPlace = getFallbackSilhouette('coit-tower');
    expect(Math.hypot(coit.position.x - coitPlace.x, coit.position.z - coitPlace.z)).toBeGreaterThan(90);
    expect(ferry.position.y).toBeCloseTo(sampleFallbackGroundHeight(ferry.position.x, ferry.position.z), 5);
    expect(Math.hypot(ferry.position.x - place.x, ferry.position.z - place.z)).toBeLessThan(110);

    const sutro = world.group.getObjectByName('landmark-sutro-tower')!;
    expect(sutro.position.y).toBeGreaterThan(180);

    expect(world.group.getObjectByName('road-embarcadero')).toBeTruthy();
    expect(world.group.getObjectByName('road-market')).toBeTruthy();
    expect(world.group.getObjectByName('road-lombard')).toBeTruthy();
    expect(world.group.getObjectByName('road-golden-gate-deck')).toBeTruthy();
    expect(world.group.getObjectByName('golden-gate-deck')).toBeTruthy();

    world.dispose();
  });

  it('uses instanced trees and palms and disables raycasts on decorative silhouettes', () => {
    const world = createFallbackWorld();
    const palms = world.group.getObjectByName('embarcadero-palm-trunks');
    const trees = world.group.getObjectByName('ggp-tree-crowns');
    expect(palms).toBeInstanceOf(InstancedMesh);
    expect(trees).toBeInstanceOf(InstancedMesh);

    const hits: unknown[] = [];
    world.group.getObjectByName('landmark-salesforce-tower')!.traverse((child) => {
      child.raycast({} as never, hits as never);
    });
    expect(hits).toHaveLength(0);

    const ground = world.group.getObjectByName('fallback-ground');
    expect(ground).toBeInstanceOf(Mesh);
    world.dispose();
  });

  it('keeps sky lighting active while fallback remains visible without an API key', () => {
    const scene = new Scene();
    const runtime = createWorld({ scene, renderer: stubRenderer(), apiKey: null });
    runtime.update({ position: { x: 0, y: 8, z: 0 } }, stubRenderer());

    expect(runtime.state.mode).toBe('fallback');
    expect(runtime.state.tilesReady).toBe(false);
    expect(scene.getObjectByName('fallback-world')?.visible).toBe(true);
    expect(scene.getObjectByName('sf-sky-dome')).toBeTruthy();
    expect(scene.getObjectByName('sf-sun-light')).toBeTruthy();
    expect(scene.getObjectByName('sf-hemisphere-light')).toBeTruthy();
    expect(scene.fog).toBeTruthy();
    expect(FALLBACK_SILHOUETTE_IDS.length).toBe(8);

    runtime.dispose();
  });

  it('teleports Alamo Square onto the analytic road height instead of the coarse ground mesh', () => {
    const scene = new Scene();
    const runtime = createWorld({ scene, renderer: stubRenderer(), apiKey: null });
    const pose = runtime.getLandmarkPose('alamo-square');
    const point = landmarkEnu(getLandmark('alamo-square')!);
    expect(pose).not.toBeNull();
    expect(pose!.position.y).toBeCloseTo(sampleFallbackHeight(point.x, point.z), 5);
    expect(pose!.position.y).toBeGreaterThan(68.8);

    const sampled = runtime.sampleTerrain(point.x, point.z);
    expect(sampled?.height).toBeCloseTo(pose!.position.y, 5);
    runtime.dispose();
  });
});
