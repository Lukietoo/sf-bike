import type { BikeInput, BikeState, TerrainHit, Vec3 } from '../types';

export const BIKE_PHYSICS = {
  gravity: 9.81,
  pedalAccel: 3.8,
  sprintMultiplier: 1.6,
  brakeDecel: 8.2,
  rollingResistance: 0.22,
  dragCoeff: 0.014,
  maxSpeed: 13.5,
  sprintMaxSpeed: 19.5,
  steerRate: 1.45,
  minSteerFactor: 0.18,
} as const;

export function createBikeState(position: Vec3, heading: number): BikeState {
  return {
    position: { ...position },
    heading,
    speed: 0,
    grade: 0,
    elevation: position.y,
    cameraMode: 'chase',
    nearestLandmarkId: null,
  };
}

export function gradeFromNormal(normal: Vec3, heading: number): number {
  const ny = Math.max(normal.y, 0.15);
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  return -(normal.x * forwardX + normal.z * forwardZ) / ny;
}

export function gradePercent(grade: number): number {
  return grade * 100;
}

export function metersPerSecondToMph(speed: number): number {
  return speed * 2.2369362920544;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function stepBikePhysics(
  state: BikeState,
  input: BikeInput,
  terrain: TerrainHit,
  dt: number,
): BikeState {
  const step = clamp(dt, 0, 0.05);
  const grade = gradeFromNormal(terrain.normal, state.heading);
  const slopeAccel = -BIKE_PHYSICS.gravity * (grade / Math.sqrt(1 + grade * grade));

  const pedal = clamp(input.pedal, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const sprint = input.sprint && pedal > 0;
  const maxSpeed = sprint ? BIKE_PHYSICS.sprintMaxSpeed : BIKE_PHYSICS.maxSpeed;

  let accel = pedal * BIKE_PHYSICS.pedalAccel * (sprint ? BIKE_PHYSICS.sprintMultiplier : 1);
  accel -= brake * BIKE_PHYSICS.brakeDecel;
  accel += slopeAccel;

  if (state.speed > 0.05) {
    accel -= BIKE_PHYSICS.rollingResistance;
    accel -= BIKE_PHYSICS.dragCoeff * state.speed * state.speed;
  } else if (state.speed < -0.05) {
    accel += BIKE_PHYSICS.rollingResistance;
  }

  let speed = state.speed + accel * step;
  if (speed > maxSpeed) {
    speed = maxSpeed;
  }
  if (pedal === 0 && brake === 0 && Math.abs(speed) < 0.08 && Math.abs(slopeAccel) < 0.35) {
    speed = 0;
  }
  if (brake > 0 && Math.abs(speed) < 0.12) {
    speed = 0;
  }
  speed = Math.max(speed, -2.2);

  const steerFactor = clamp(Math.abs(speed) / 4.5, BIKE_PHYSICS.minSteerFactor, 1);
  const heading = state.heading + input.steer * BIKE_PHYSICS.steerRate * steerFactor * step * Math.sign(speed || 1);

  const position = {
    x: state.position.x + Math.sin(heading) * speed * step,
    y: terrain.height,
    z: state.position.z + Math.cos(heading) * speed * step,
  };

  return {
    ...state,
    position,
    heading,
    speed,
    grade,
    elevation: terrain.height,
  };
}
