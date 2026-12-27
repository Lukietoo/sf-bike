import { describe, expect, it } from 'vitest';
import {
  WHEEL_RADIUS,
  advanceWheelAngle,
  createBikeState,
  getBikeRide,
  gradeFromNormal,
  leanAngleFor,
  slopeAcceleration,
  smoothSurfaceHeight,
  stepBikePhysics,
} from '../src/bike/physics';
import type { BikeInput, BikeState, TerrainHit } from '../src/types';

const flat: TerrainHit = {
  point: { x: 0, y: 4, z: 0 },
  normal: { x: 0, y: 1, z: 0 },
  height: 4,
  source: 'analytic',
};

const idle: BikeInput = { pedal: 0, brake: 0, steer: 0, sprint: false };

function terrainFromGrade(grade: number, height = 10, heading = 0): TerrainHit {
  const ny = 1 / Math.sqrt(1 + grade * grade);
  const slope = grade * ny;
  return {
    point: { x: 0, y: height, z: 0 },
    normal: {
      x: -Math.sin(heading) * slope,
      y: ny,
      z: -Math.cos(heading) * slope,
    },
    height,
    source: 'analytic',
  };
}

function uphillNorth(): TerrainHit {
  return terrainFromGrade(0.12);
}

function downhillNorth(): TerrainHit {
  return terrainFromGrade(-0.12);
}

function steepUphillNorth(): TerrainHit {
  return terrainFromGrade(0.22, 58);
}

function simulate(
  start: BikeState,
  input: BikeInput,
  terrain: TerrainHit,
  frames: number,
  dt = 1 / 60,
): BikeState {
  let state = start;
  for (let i = 0; i < frames; i += 1) {
    state = stepBikePhysics(state, input, terrain, dt);
  }
  return state;
}

describe('bike physics', () => {
  it('reports a flat grade on a vertical normal', () => {
    expect(gradeFromNormal(flat.normal, 0)).toBeCloseTo(0, 6);
  });

  it('reports a positive grade when climbing north', () => {
    expect(gradeFromNormal(uphillNorth().normal, 0)).toBeCloseTo(0.12, 5);
  });

  it('reports a negative grade when descending north', () => {
    expect(gradeFromNormal(downhillNorth().normal, 0)).toBeCloseTo(-0.12, 5);
  });

  it('computes a stronger downhill pull on steeper slopes', () => {
    expect(slopeAcceleration(0)).toBeCloseTo(0, 6);
    expect(slopeAcceleration(0.12)).toBeLessThan(slopeAcceleration(0.04));
    expect(slopeAcceleration(-0.12)).toBeGreaterThan(0.9);
  });

  it('accelerates forward while pedaling on flat ground', () => {
    let state = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    for (let i = 0; i < 40; i += 1) {
      state = stepBikePhysics(state, { ...idle, pedal: 1 }, flat, 1 / 60);
    }
    expect(state.speed).toBeGreaterThan(1.5);
    expect(state.position.z).toBeGreaterThan(0.4);
  });

  it('slows down under braking', () => {
    let state = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    state.speed = 8;
    for (let i = 0; i < 20; i += 1) {
      state = stepBikePhysics(state, { ...idle, brake: 1 }, flat, 1 / 60);
    }
    expect(state.speed).toBeLessThan(6);
  });

  it('climbs more slowly on a steep grade than on the flat', () => {
    const start = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    let flatState = start;
    let hillState = start;
    const pedal: BikeInput = { ...idle, pedal: 1 };

    for (let i = 0; i < 50; i += 1) {
      flatState = stepBikePhysics(flatState, pedal, flat, 1 / 60);
      hillState = stepBikePhysics(hillState, pedal, uphillNorth(), 1 / 60);
    }

    expect(hillState.speed).toBeLessThan(flatState.speed);
    expect(hillState.grade).toBeGreaterThan(0.1);
  });

  it('lets sprint exceed the normal top speed', () => {
    let cruise = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    let sprint = createBikeState({ x: 0, y: 4, z: 0 }, 0);

    for (let i = 0; i < 240; i += 1) {
      cruise = stepBikePhysics(cruise, { ...idle, pedal: 1 }, flat, 1 / 60);
      sprint = stepBikePhysics(sprint, { ...idle, pedal: 1, sprint: true }, flat, 1 / 60);
    }

    expect(sprint.speed).toBeGreaterThan(cruise.speed);
  });
});

describe('hill-grade riding', () => {
  it('is faster on a descent than on the flat when coasting from the same speed', () => {
    const start = createBikeState({ x: 0, y: 10, z: 0 }, 0);
    start.speed = 6;
    const flatState = simulate(start, idle, flat, 90);
    const downState = simulate({ ...start, position: { ...start.position } }, idle, downhillNorth(), 90);

    expect(downState.speed).toBeGreaterThan(flatState.speed);
    expect(downState.grade).toBeLessThan(-0.1);
  });

  it('loses speed on a climb when coasting', () => {
    const start = createBikeState({ x: 0, y: 10, z: 0 }, 0);
    start.speed = 7;
    const climbed = simulate(start, idle, uphillNorth(), 70);
    expect(climbed.speed).toBeLessThan(7);
    expect(climbed.grade).toBeGreaterThan(0.1);
  });

  it('still climbs a steep San Francisco hill while pedaling and sprinting', () => {
    const start = createBikeState({ x: 0, y: 58, z: 0 }, 0);
    const climbed = simulate(start, { ...idle, pedal: 1, sprint: true }, steepUphillNorth(), 180);
    expect(climbed.speed).toBeGreaterThan(1.1);
    expect(climbed.position.z).toBeGreaterThan(1.5);
    expect(climbed.grade).toBeGreaterThan(0.18);
  });
});

describe('braking and hill-hold', () => {
  it('comes to a firm stop on the flat without reversing', () => {
    const start = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    start.speed = 8;
    const stopped = simulate(start, { ...idle, brake: 1 }, flat, 80);
    expect(stopped.speed).toBe(0);
    const held = simulate(stopped, { ...idle, brake: 1 }, flat, 40);
    expect(held.speed).toBe(0);
  });

  it('stops firmly from a fast descent under full braking', () => {
    const start = createBikeState({ x: 0, y: 40, z: 0 }, 0);
    start.speed = 16;
    const stopped = simulate(start, { ...idle, brake: 1 }, downhillNorth(), 110);
    expect(stopped.speed).toBeLessThan(0.2);
  });

  it('holds a stopped bike on a steep hill instead of sliding backward', () => {
    const start = createBikeState({ x: 0, y: 58, z: 0 }, 0);
    const held = simulate(start, idle, steepUphillNorth(), 150);
    expect(held.speed).toBeCloseTo(0, 5);
    expect(Math.abs(held.position.z)).toBeLessThan(0.05);
    expect(getBikeRide(held).hillHold).toBe(true);
  });

  it('holds on a Lombard-like 5.4% grade after teleporting to a stop', () => {
    const start = createBikeState({ x: 0, y: 83.6, z: 0 }, 0);
    const held = simulate(start, idle, terrainFromGrade(0.054, 83.6), 120);
    expect(held.speed).toBeCloseTo(0, 5);
    expect(Math.abs(held.position.z)).toBeLessThan(0.04);
    expect(getBikeRide(held).hillHold).toBe(true);
  });

  it('holds after braking to a stop on a steep descent heading', () => {
    const start = createBikeState({ x: 0, y: 40, z: 0 }, 0);
    start.speed = 5;
    const braked = simulate(start, { ...idle, brake: 1 }, downhillNorth(), 80);
    const held = simulate(braked, idle, downhillNorth(), 90);
    expect(Math.abs(held.speed)).toBeLessThan(0.05);
    expect(getBikeRide(held).hillHold).toBe(true);
  });
});

describe('steering and lean', () => {
  it('turns heading with steering input while moving', () => {
    const start = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    start.speed = 8;
    const turned = simulate(start, { ...idle, pedal: 1, steer: 1 }, flat, 40);
    expect(turned.heading).toBeGreaterThan(0.15);
  });

  it('leans more at higher speed for the same steering input', () => {
    const slow = leanAngleFor(3, 1);
    const fast = leanAngleFor(12, 1);
    expect(Math.abs(fast)).toBeGreaterThan(Math.abs(slow));
    expect(Math.abs(leanAngleFor(12, 0))).toBeLessThan(1e-6);
    expect(Math.abs(leanAngleFor(18, 1))).toBeLessThanOrEqual(0.52);
  });

  it('builds a speed-dependent lean while carving a turn', () => {
    const slowStart = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    slowStart.speed = 3;
    const fastStart = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    fastStart.speed = 12;
    const slowTurn = simulate(slowStart, { ...idle, pedal: 0.4, steer: 1 }, flat, 45);
    const fastTurn = simulate(fastStart, { ...idle, pedal: 0.4, steer: 1 }, flat, 45);
    expect(Math.abs(getBikeRide(fastTurn).lean)).toBeGreaterThan(Math.abs(getBikeRide(slowTurn).lean));
    expect(getBikeRide(fastTurn).lean).toBeGreaterThan(0.04);
  });
});

describe('surface snap and wheel rotation', () => {
  it('smooths small terrain height jitter instead of popping', () => {
    const first = smoothSurfaceHeight(10, 10.18, 1 / 60, true);
    expect(first.height).toBeGreaterThan(10);
    expect(first.height).toBeLessThan(10.18);

    let state = createBikeState({ x: 0, y: 10, z: 0 }, 0);
    state = stepBikePhysics(state, idle, { ...flat, height: 10, point: { x: 0, y: 10, z: 0 } }, 1 / 60);
    const jittered = stepBikePhysics(
      state,
      idle,
      { ...flat, height: 10.22, point: { x: 0, y: 10.22, z: 0 } },
      1 / 60,
    );
    expect(jittered.position.y).toBeGreaterThan(10);
    expect(jittered.position.y).toBeLessThan(10.22);
  });

  it('snaps immediately across a large teleport-sized height change', () => {
    const snapped = smoothSurfaceHeight(10, 40, 1 / 60, true);
    expect(snapped.height).toBe(40);
  });

  it('advances wheel angle with travelled distance over wheel radius', () => {
    const dt = 0.25;
    const speed = 8;
    expect(advanceWheelAngle(0, speed, dt)).toBeCloseTo((speed * dt) / WHEEL_RADIUS, 8);

    const start = createBikeState({ x: 0, y: 4, z: 0 }, 0);
    start.speed = speed;
    const next = stepBikePhysics(start, idle, flat, dt > 0.05 ? 0.05 : dt);
    expect(getBikeRide(next).wheelAngle).toBeCloseTo((next.speed * 0.05) / WHEEL_RADIUS, 5);
    expect(getBikeRide(next).wheelAngle).toBeGreaterThan(0);
  });
});
