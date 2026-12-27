import { PerspectiveCamera } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BASE_FOV,
  applyBikeCamera,
  cadenceBob,
  resetCameraRig,
  snapCamera,
  targetFovForSpeed,
} from '../src/bike/camera';
import { createBikeState } from '../src/bike/physics';

describe('bike camera', () => {
  beforeEach(() => {
    resetCameraRig();
  });

  it('boosts FOV with speed and descents, then eases toward that target', () => {
    expect(targetFovForSpeed(2, 0)).toBeCloseTo(BASE_FOV, 5);
    expect(targetFovForSpeed(18, 0)).toBeGreaterThan(BASE_FOV + 3);
    expect(targetFovForSpeed(16, -0.14)).toBeGreaterThan(targetFovForSpeed(16, 0));

    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    bike.speed = 18;
    snapCamera(camera, bike);
    expect(camera.fov).toBeCloseTo(BASE_FOV, 5);

    for (let i = 0; i < 45; i += 1) {
      applyBikeCamera(camera, bike, 1 / 60);
    }
    expect(camera.fov).toBeGreaterThan(BASE_FOV + 1.5);
    expect(camera.fov).toBeLessThanOrEqual(targetFovForSpeed(18, 0) + 0.05);
  });

  it('adds only a subtle cadence bob while pedaling', () => {
    const quiet = cadenceBob(0.8, 0, 10);
    const pedaling = cadenceBob(0.8, 1, 10);
    expect(Math.abs(quiet.y)).toBeLessThan(1e-8);
    expect(Math.abs(pedaling.y)).toBeGreaterThan(0);
    expect(Math.abs(pedaling.y)).toBeLessThan(0.02);
    expect(Math.abs(pedaling.sway)).toBeLessThan(0.01);
  });

  it('spring-damps chase height over a sudden crest instead of popping', () => {
    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 10, z: 0 }, 0);
    snapCamera(camera, bike);
    const startY = camera.position.y;

    bike.position.y = 14;
    bike.elevation = 14;
    applyBikeCamera(camera, bike, 1 / 60);

    expect(camera.position.y).toBeGreaterThan(startY);
    expect(camera.position.y).toBeLessThan(startY + 3.2);
  });

  it('keeps first-person framing ahead of the bars after a heading change', () => {
    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 6, z: 0 }, 0);
    bike.cameraMode = 'firstPerson';
    bike.speed = 8;
    snapCamera(camera, bike);

    bike.heading = 0.4;
    for (let i = 0; i < 20; i += 1) {
      applyBikeCamera(camera, bike, 1 / 60);
    }

    expect(camera.position.y).toBeGreaterThan(bike.position.y + 1.1);
    const look = camera.getWorldDirection(camera.position.clone());
    expect(look.z).toBeGreaterThan(0.4);
  });
});
