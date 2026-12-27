import { PerspectiveCamera } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BASE_FOV,
  LOOK_PITCH_MAX,
  LOOK_PITCH_MIN,
  applyBikeCamera,
  applyCameraLookDelta,
  cadenceBob,
  getCameraLook,
  resetCameraRig,
  setCameraLook,
  setCameraLookDragging,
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
    expect(camera.near).toBeLessThanOrEqual(0.08);
    const look = camera.getWorldDirection(camera.position.clone());
    expect(look.z).toBeGreaterThan(0.4);
  });

  it('places the first-person eye above the rider helmet and behind the bars', () => {
    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 6, z: 0 }, 0);
    bike.cameraMode = 'firstPerson';
    snapCamera(camera, bike);

    expect(camera.position.y).toBeGreaterThan(bike.position.y + 1.45);
    expect(camera.position.z).toBeLessThan(bike.position.z - 0.18);
    expect(camera.near).toBeCloseTo(0.08, 5);
  });

  it('orbits the chase camera when look yaw and pitch change', () => {
    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 6, z: 0 }, 0);
    bike.speed = 8;
    snapCamera(camera, bike);
    const restX = camera.position.x;
    const restY = camera.position.y;

    setCameraLookDragging(true);
    setCameraLook(0.7, 0.28);
    for (let i = 0; i < 24; i += 1) {
      applyBikeCamera(camera, bike, 1 / 60);
    }

    expect(getCameraLook().yaw).toBeCloseTo(0.7, 5);
    expect(camera.position.x).not.toBeCloseTo(restX, 2);
    expect(camera.position.y).toBeGreaterThan(bike.position.y + 0.6);
    expect(Math.abs(camera.position.y - restY)).toBeGreaterThan(0.05);
  });

  it('clamps mouse-look pitch so the camera never flips or goes underground', () => {
    setCameraLook(0, 4);
    expect(getCameraLook().pitch).toBeCloseTo(LOOK_PITCH_MAX, 6);
    setCameraLook(0, -4);
    expect(getCameraLook().pitch).toBeCloseTo(LOOK_PITCH_MIN, 6);

    applyCameraLookDelta(0, -4000);
    expect(getCameraLook().pitch).toBeLessThanOrEqual(LOOK_PITCH_MAX);
    applyCameraLookDelta(0, 4000);
    expect(getCameraLook().pitch).toBeGreaterThanOrEqual(LOOK_PITCH_MIN);

    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 5, z: 0 }, 0);
    bike.speed = 6;
    setCameraLookDragging(true);
    setCameraLook(0.2, LOOK_PITCH_MIN);
    snapCamera(camera, bike);
    setCameraLookDragging(true);
    setCameraLook(0.2, LOOK_PITCH_MIN);
    applyBikeCamera(camera, bike, 1 / 60);
    expect(camera.position.y).toBeGreaterThan(bike.position.y + 0.55);
  });

  it('recenters look toward forward after release while riding', () => {
    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 6, z: 0 }, 0);
    bike.speed = 9;
    snapCamera(camera, bike);

    setCameraLookDragging(true);
    setCameraLook(0.85, 0.3);
    applyBikeCamera(camera, bike, 1 / 60);
    expect(getCameraLook().yaw).toBeCloseTo(0.85, 5);

    setCameraLookDragging(false);
    for (let i = 0; i < 90; i += 1) {
      applyBikeCamera(camera, bike, 1 / 60);
    }
    expect(Math.abs(getCameraLook().yaw)).toBeLessThan(0.08);
    expect(Math.abs(getCameraLook().pitch)).toBeLessThan(0.05);
  });

  it('holds the look offset while dragging and while stopped', () => {
    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 6, z: 0 }, 0);
    bike.speed = 8;
    snapCamera(camera, bike);
    setCameraLookDragging(true);
    setCameraLook(0.6, -0.2);
    for (let i = 0; i < 30; i += 1) {
      applyBikeCamera(camera, bike, 1 / 60);
    }
    expect(getCameraLook().yaw).toBeCloseTo(0.6, 5);

    setCameraLookDragging(false);
    bike.speed = 0;
    for (let i = 0; i < 30; i += 1) {
      applyBikeCamera(camera, bike, 1 / 60);
    }
    expect(getCameraLook().yaw).toBeCloseTo(0.6, 5);
  });

  it('lets first-person mouse look yaw the view without dropping below the road', () => {
    const camera = new PerspectiveCamera(BASE_FOV, 1.6, 0.12, 12000);
    const bike = createBikeState({ x: 0, y: 6, z: 0 }, 0);
    bike.cameraMode = 'firstPerson';
    bike.speed = 7;
    snapCamera(camera, bike);

    setCameraLookDragging(true);
    setCameraLook(0.65, 0.2);
    for (let i = 0; i < 12; i += 1) {
      applyBikeCamera(camera, bike, 1 / 60);
    }

    const look = camera.getWorldDirection(camera.position.clone());
    expect(look.x).toBeGreaterThan(0.25);
    expect(camera.position.y).toBeGreaterThan(bike.position.y + 1.1);
  });
});
