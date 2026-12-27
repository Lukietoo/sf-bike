import { describe, expect, it } from 'vitest';
import { createBikeState, gradeFromNormal, stepBikePhysics } from '../src/bike/physics';
import type { BikeInput, TerrainHit } from '../src/types';

const flat: TerrainHit = {
  point: { x: 0, y: 4, z: 0 },
  normal: { x: 0, y: 1, z: 0 },
  height: 4,
  source: 'analytic',
};

const idle: BikeInput = { pedal: 0, brake: 0, steer: 0, sprint: false };

function uphillNorth(): TerrainHit {
  const grade = 0.12;
  const ny = 1 / Math.sqrt(1 + grade * grade);
  const nz = -grade * ny;
  return {
    point: { x: 0, y: 10, z: 0 },
    normal: { x: 0, y: ny, z: nz },
    height: 10,
    source: 'analytic',
  };
}

describe('bike physics', () => {
  it('reports a flat grade on a vertical normal', () => {
    expect(gradeFromNormal(flat.normal, 0)).toBeCloseTo(0, 6);
  });

  it('reports a positive grade when climbing north', () => {
    expect(gradeFromNormal(uphillNorth().normal, 0)).toBeCloseTo(0.12, 5);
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
