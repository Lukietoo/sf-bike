import { describe, expect, it } from 'vitest';
import { Mesh, Vector3, type Object3D } from 'three';
import { WHEEL_RADIUS } from '../src/bike/physics';
import { crankPedalPosition, handlebarGripPosition } from '../src/bike/rider';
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
    expect(findNamed(visual.root, 'bike-headlight').visible).toBe(false);
    expect(findNamed(visual.root, 'bike-headlight-glow').visible).toBe(false);

    visual.setFirstPerson(false);
    expect(visual.body.visible).toBe(true);
    expect(findNamed(visual.root, 'bike-headlight').visible).toBe(true);
    expect(findNamed(visual.root, 'bike-headlight-glow').visible).toBe(true);
  });

  it('adds a bareheaded cyclist in a suit with articulated limbs', () => {
    const visual = createBikeVisual();
    expect(findNamed(visual.root, 'bike-rider')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-rider-head')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-rider-torso')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-rider-hair')).toBeTruthy();
    expect(visual.root.getObjectByName('bike-rider-helmet')).toBeUndefined();
    expect(findNamed(visual.root, 'bike-rider-suit-jacket')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-rider-tie')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-rider-shirt-collar')).toBeTruthy();
    const jacket = findNamed(visual.root, 'bike-rider-suit-jacket') as Mesh;
    // Both trouser legs and both sleeve bones use the wool material, not skin.
    for (const limbName of ['bike-leg-left', 'bike-leg-right', 'bike-arm-left', 'bike-arm-right']) {
      const limb = findNamed(visual.root, limbName);
      expect((limb.children[0] as Mesh).material).toBe(jacket.material);
      expect((limb.children[1] as Mesh).material).toBe(jacket.material);
    }
    expect(findNamed(visual.root, 'bike-leg-left')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-leg-right')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-arm-left')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-arm-right')).toBeTruthy();
    expect(findNamed(visual.root, 'bike-crank')).toBeTruthy();
  });

  it('syncs crank rotation and pedaling legs to pedal phase', () => {
    const visual = createBikeVisual();
    visual.updatePose({
      speed: 8,
      dt: 1 / 60,
      steerAngle: 0,
      lean: 0,
      pitch: 0,
      cadence: 88,
      pedalPhase: 0.2,
    });
    visual.root.updateMatrixWorld(true);
    const leftShoe = findNamed(visual.root, 'bike-leg-left-shoe');
    const rightShoe = findNamed(visual.root, 'bike-leg-right-shoe');
    const leftA = leftShoe.getWorldPosition(new Vector3());
    const rightA = rightShoe.getWorldPosition(new Vector3());
    expect(findNamed(visual.root, 'bike-crank').rotation.x).toBeCloseTo(0.2, 6);

    visual.updatePose({
      speed: 8,
      dt: 1 / 60,
      steerAngle: 0,
      lean: 0,
      pitch: 0,
      cadence: 88,
      pedalPhase: 0.2 + Math.PI,
    });
    visual.root.updateMatrixWorld(true);
    const leftB = leftShoe.getWorldPosition(new Vector3());
    const rightB = rightShoe.getWorldPosition(new Vector3());

    expect(findNamed(visual.root, 'bike-crank').rotation.x).toBeCloseTo(0.2 + Math.PI, 6);
    expect(leftA.distanceTo(leftB)).toBeGreaterThan(0.08);
    expect(rightA.distanceTo(rightB)).toBeGreaterThan(0.08);
    expect(Math.abs(leftA.y - rightA.y)).toBeGreaterThan(0.04);

    const leftPedal = crankPedalPosition(0.2 + Math.PI, -1);
    const rightPedal = crankPedalPosition(0.2 + Math.PI, 1);
    expect(leftB.y).toBeGreaterThan(leftPedal.y - 0.02);
    expect(rightB.y).toBeGreaterThan(rightPedal.y - 0.02);
  });

  it('keeps the rider visible in chase view and hidden in first person', () => {
    const visual = createBikeVisual();
    const rider = findNamed(visual.root, 'bike-rider');
    const head = findNamed(visual.root, 'bike-rider-head');
    const torso = findNamed(visual.root, 'bike-rider-torso');

    visual.setFirstPerson(false);
    expect(rider.visible).toBe(true);
    expect(head.visible).toBe(true);
    expect(torso.visible).toBe(true);
    expect(visual.body.visible).toBe(true);

    visual.setFirstPerson(true);
    expect(rider.visible).toBe(false);
    expect(head.visible).toBe(false);
    expect(torso.visible).toBe(false);
    expect(findNamed(visual.root, 'bike-rider-hair').visible).toBe(false);
    expect(visual.body.visible).toBe(false);
    expect(visual.handlebars.visible).toBe(true);
  });

  it('keeps bike meshes unculled and restores chase visibility after a teleport-scale move', () => {
    const visual = createBikeVisual();
    visual.setFirstPerson(true);
    visual.root.position.set(-3612, 69, -2130);
    visual.syncAfterMove();

    expect(visual.body.visible).toBe(false);
    expect(findNamed(visual.root, 'bike-rider').visible).toBe(false);
    expect(findNamed(visual.root, 'bike-headlight').visible).toBe(false);
    expect(findNamed(visual.root, 'bike-headlight-glow').visible).toBe(false);

    visual.setFirstPerson(false);
    visual.root.position.set(-7410, 67, 2434);
    visual.syncAfterMove();

    expect(visual.body.visible).toBe(true);
    expect(findNamed(visual.root, 'bike-rider').visible).toBe(true);
    expect(findNamed(visual.root, 'bike-rider-hair').visible).toBe(true);
    expect(findNamed(visual.root, 'bike-front-assembly').visible).toBe(true);
    expect(findNamed(visual.root, 'bike-headlight').visible).toBe(true);
    expect(findNamed(visual.root, 'bike-headlight-glow').visible).toBe(true);

    let culled = 0;
    visual.root.traverse((node) => {
      if (node.frustumCulled) {
        culled += 1;
      }
    });
    expect(culled).toBe(0);
    expect(visual.root.position.x).toBeCloseTo(-7410, 5);
  });

  it('keeps sleeves connected to animated shoulders while pedaling and turning', () => {
    const visual = createBikeVisual();
    for (const steerAngle of [-0.3, 0, 0.3]) {
      visual.updatePose({ speed: 7, dt: 1 / 60, steerAngle, lean: steerAngle * 0.5,
        pitch: 0.05, cadence: 90, pedalPhase: 1.4 });
      visual.root.updateMatrixWorld(true);
      for (const side of ['left', 'right']) {
        const cap = findNamed(visual.root, `bike-rider-shoulder-${side}`);
        const upper = findNamed(visual.root, `bike-arm-${side}-upper`);
        expect(cap.getWorldPosition(new Vector3()).distanceTo(upper.getWorldPosition(new Vector3()))).toBeLessThan(1e-6);
      }
    }
  });

  it('moves the rider hands with handlebar steering', () => {
    const visual = createBikeVisual();
    visual.updatePose({
      speed: 7,
      dt: 1 / 60,
      steerAngle: 0,
      lean: 0,
      pitch: 0,
      cadence: 80,
      pedalPhase: 0.4,
    });
    visual.root.updateMatrixWorld(true);
    const leftHand = findNamed(visual.root, 'bike-arm-left-hand');
    const rest = leftHand.getWorldPosition(new Vector3());

    visual.updatePose({
      speed: 7,
      dt: 1 / 60,
      steerAngle: 0.3,
      lean: 0,
      pitch: 0,
      cadence: 80,
      pedalPhase: 0.4,
    });
    visual.root.updateMatrixWorld(true);
    const steered = leftHand.getWorldPosition(new Vector3());
    const grip = handlebarGripPosition(0.3, -1);

    expect(steered.distanceTo(rest)).toBeGreaterThan(0.02);
    expect(steered.x).toBeCloseTo(grip.x, 1);
    expect(steered.z).toBeCloseTo(grip.z, 1);

    visual.updatePose({
      speed: 7,
      dt: 1 / 60,
      steerAngle: 0.3,
      lean: 0.16,
      pitch: 0,
      cadence: 80,
      pedalPhase: 0.4,
    });
    expect(findNamed(visual.root, 'bike-rider-torso').rotation.z).toBeCloseTo(0.16 * 0.42, 5);
  });
});
