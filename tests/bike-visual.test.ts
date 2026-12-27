import { describe, expect, it } from 'vitest';
import { Mesh, type Object3D } from 'three';
import { WHEEL_RADIUS } from '../src/bike/physics';
import { createBikeVisual } from '../src/bike/visual';

function countMeshes(root: Object3D): number {
  let count = 0;
  root.traverse((node) => {
    if (node instanceof Mesh) {
      count += 1;
    }
  });
  return count;
}

function findNamed(root: Object3D, name: string): Object3D {
  const found = root.getObjectByName(name);
  if (!found) {
    throw new Error(`Missing object ${name}`);
  }
  return found;
}

describe('bike visual', () => {
  it('builds a detailed road bike with spokes, cockpit, and lights', () => {
    const visual = createBikeVisual();
    expect(countMeshes(visual.root)).toBeGreaterThan(40);
    expect(findNamed(visual.root, 'bike-fork')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-handlebars')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-cockpit')).toBeTruthy();
  });

  it('syncs wheel rotation to forward speed and wheel radius', () => {
    const visual = createBikeVisual();
    const speed = 9.5;
    const dt = 1 / 30;
    visual.update(speed, dt);
    expect(visual.wheelAngle).toBeCloseTo((speed * dt) / WHEEL_RADIUS, 8);

    visual.updatePose({
      speed,
      dt,
      steerAngle: 0.2,
      lean: 0.1,
      pitch: 0.05,
      cadence: 88,
      pedalPhase: 1.2,
      wheelAngle: 3.4,
    });
    expect(visual.wheelAngle).toBeCloseTo(3.4, 8);
  });

  it('steers the front fork with steering input', () => {
    const visual = createBikeVisual();
    visual.updatePose({
      speed: 7,
      dt: 1 / 60,
      steerAngle: 0.31,
      lean: 0.18,
      pitch: 0,
      cadence: 80,
      pedalPhase: 0.4,
    });
    expect(findNamed(visual.root, 'bike-fork').rotation.y).toBeCloseTo(0.31, 6);
    expect(findNamed(visual.root, 'bike-pose').rotation.z).toBeCloseTo(0.18, 6);
  });

  it('hides the frame in first person while keeping the handlebar cockpit', () => {
    const visual = createBikeVisual();
    visual.setFirstPerson(true);
    expect(visual.body.visible).toBe(false);
    expect(visual.handlebars.visible).toBe(true);
    expect(findNamed(visual.root, 'bike-cockpit').visible).toBe(true);
    expect(findNamed(visual.root, 'bike-front-assembly').visible).toBe(false);

    visual.setFirstPerson(false);
    expect(visual.body.visible).toBe(true);
  });
});
