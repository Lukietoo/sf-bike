import { Scene, type Object3D } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createBike } from '../src/bike';
import { disposeBikeAudio } from '../src/bike/audio';

function findNamed(root: Object3D, name: string): Object3D {
  const found = root.getObjectByName(name);
  if (!found) {
    throw new Error(`Missing object ${name}`);
  }
  return found;
}

afterEach(() => {
  disposeBikeAudio();
});

describe('bike runtime camera and teleport visibility', () => {
  it('hides the cyclist and headlight glow in first person, then restores them', () => {
    const scene = new Scene();
    const bike = createBike(scene, { x: 0, y: 7, z: 0 }, 0.59);
    const root = bike.object as Object3D;

    bike.toggleCamera();
    expect(bike.state.cameraMode).toBe('firstPerson');
    expect(findNamed(root, 'bike-body').visible).toBe(false);
    expect(findNamed(root, 'bike-rider').visible).toBe(false);
    expect(findNamed(root, 'bike-rider-helmet').visible).toBe(false);
    expect(findNamed(root, 'bike-headlight').visible).toBe(false);
    expect(findNamed(root, 'bike-headlight-glow').visible).toBe(false);
    expect(findNamed(root, 'bike-cockpit').visible).toBe(true);

    bike.toggleCamera();
    expect(bike.state.cameraMode).toBe('chase');
    expect(findNamed(root, 'bike-body').visible).toBe(true);
    expect(findNamed(root, 'bike-rider').visible).toBe(true);
    expect(findNamed(root, 'bike-rider-helmet').visible).toBe(true);
    expect(findNamed(root, 'bike-headlight').visible).toBe(true);
    expect(findNamed(root, 'bike-headlight-glow').visible).toBe(true);
  });

  it('keeps the bicycle and rider visible after a chase-mode landmark teleport', () => {
    const scene = new Scene();
    const bike = createBike(scene, { x: 0, y: 7, z: 0 }, 0.59);
    const root = bike.object as Object3D;

    bike.toggleCamera();
    bike.toggleCamera();
    bike.setPose({ x: -7410.27, y: 67, z: 2434.08 }, -0.138);
    bike.setPose({ x: -3612.04, y: 69.0, z: -2130.26 }, Math.PI / 2);

    expect(bike.state.cameraMode).toBe('chase');
    expect(root.position.x).toBeCloseTo(-3612.04, 5);
    expect(root.position.y).toBeCloseTo(69.0, 5);
    expect(findNamed(root, 'bike-body').visible).toBe(true);
    expect(findNamed(root, 'bike-rider').visible).toBe(true);
    expect(findNamed(root, 'bike-front-assembly').visible).toBe(true);
    expect(findNamed(root, 'bike-cockpit').visible).toBe(true);
  });

  it('preserves first-person hiding when teleporting without a camera toggle', () => {
    const scene = new Scene();
    const bike = createBike(scene, { x: 0, y: 7, z: 0 }, 0);
    const root = bike.object as Object3D;

    bike.toggleCamera();
    bike.setPose({ x: -3612.04, y: 69.0, z: -2130.26 }, Math.PI / 2);

    expect(bike.state.cameraMode).toBe('firstPerson');
    expect(findNamed(root, 'bike-body').visible).toBe(false);
    expect(findNamed(root, 'bike-rider-helmet').visible).toBe(false);
    expect(findNamed(root, 'bike-headlight').visible).toBe(false);
    expect(findNamed(root, 'bike-headlight-glow').visible).toBe(false);
    expect(findNamed(root, 'bike-handlebars').visible).toBe(true);
  });
});
