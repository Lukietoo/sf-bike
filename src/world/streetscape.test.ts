import { describe, expect, it } from 'vitest';
import { trafficPose } from './traffic';
import { waterfrontCenter } from './fallbackRoads';
import { getLandmark, landmarkEnu } from './landmarks';
import { createStreetscape, palmCrownGeometry } from './streetscape';

describe('Embarcadero ride', () => {
  it('starts inside the green lane and follows the boulevard', () => {
    const start = getLandmark('embarcadero')!;
    const { x, z } = landmarkEnu(start);
    for (let distance = 0; distance <= 250; distance += 10) {
      const offset =
        x + distance * Math.sin(start.heading) - waterfrontCenter(z + distance * Math.cos(start.heading));
      expect(offset).toBeGreaterThan(9);
      expect(offset).toBeLessThan(11);
    }
  });
  it('keeps both directions of ambient traffic out of the bike lanes', () => {
    for (let i = 0; i < 96; i++) {
      for (const seconds of [0, 250, 36000]) {
        const { x, z, heading } = trafficPose(i, seconds);
        const offset = x - waterfrontCenter(z);
        expect(Math.abs(offset) + 1).toBeLessThan(9);
        expect(Math.sign(offset)).toBe(Math.sign(Math.cos(heading)));
      }
    }
  });
  it('batches decorative meshes and generates finite palm normals', () => {
    const group = createStreetscape();
    expect(group.children.length).toBeLessThan(8);
    expect(group.getObjectByName('masonry-frontages')).toBeDefined();
    expect(palmCrownGeometry().getAttribute('normal').array.every(Number.isFinite)).toBe(true);
  });
});
