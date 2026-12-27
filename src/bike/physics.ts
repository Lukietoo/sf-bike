import type { BikeInput, BikeState, TerrainHit, Vec3 } from '../types';

export const WHEEL_RADIUS = 0.337;
export const WHEELBASE = 0.995;

export const BIKE_PHYSICS = {
  gravity: 9.81,
  mass: 82,
  airDensity: 1.225,
  crr: 0.0048,
  cdA: 0.34,
  sprintCdA: 0.31,
  cruisePower: 265,
  sprintPower: 540,
  maxDriveForce: 248,
  sprintMaxDriveForce: 335,
  brakeForce: 860,
  rollingDeadzone: 0.04,
  maxSpeed: 22.5,
  sprintMaxSpeed: 26.5,
  descentMaxSpeed: 29.5,
  reverseLimit: -1.15,
  wheelbase: WHEELBASE,
  wheelRadius: WHEEL_RADIUS,
  maxSteerAngle: 0.34,
  minSteerFactor: 0.2,
  maxYawRate: 1.28,
  maxLean: 0.52,
  hillHoldGrade: 0.03,
  hillHoldSpeed: 0.5,
  snapFollow: 13,
  snapTeleport: 6.5,
  pedalAttack: 14,
  sprintAttack: 9,
} as const;

export interface BikeRideState extends BikeState {
  lean: number;
  steerAngle: number;
  wheelAngle: number;
  cadence: number;
  pedalPhase: number;
  pedalBlend: number;
  sprintBlend: number;
  pitch: number;
  snapHeight: number;
  snapReady: boolean;
  hillHold: boolean;
}

export interface BikeRideView {
  lean: number;
  steerAngle: number;
  wheelAngle: number;
  cadence: number;
  pedalPhase: number;
  pedalBlend: number;
  sprintBlend: number;
  pitch: number;
  hillHold: boolean;
}

export function createBikeState(position: Vec3, heading: number): BikeState {
  return createBikeRideState(position, heading);
}

export function createBikeRideState(position: Vec3, heading: number): BikeRideState {
  return {
    position: { ...position },
    heading,
    speed: 0,
    grade: 0,
    elevation: position.y,
    cameraMode: 'chase',
    nearestLandmarkId: null,
    lean: 0,
    steerAngle: 0,
    wheelAngle: 0,
    cadence: 0,
    pedalPhase: 0,
    pedalBlend: 0,
    sprintBlend: 0,
    pitch: 0,
    snapHeight: position.y,
    snapReady: false,
    hillHold: false,
  };
}

export function getBikeRide(state: BikeState): BikeRideView {
  const ride = state as BikeState & Partial<BikeRideState>;
  return {
    lean: ride.lean ?? 0,
    steerAngle: ride.steerAngle ?? 0,
    wheelAngle: ride.wheelAngle ?? 0,
    cadence: ride.cadence ?? 0,
    pedalPhase: ride.pedalPhase ?? 0,
    pedalBlend: ride.pedalBlend ?? 0,
    sprintBlend: ride.sprintBlend ?? 0,
    pitch: ride.pitch ?? Math.atan(state.grade),
    hillHold: ride.hillHold ?? false,
  };
}

export function resetBikeRide(state: BikeState, height = state.position.y): void {
  const ride = asRideState(state, height);
  ride.lean = 0;
  ride.steerAngle = 0;
  ride.cadence = 0;
  ride.pedalBlend = 0;
  ride.sprintBlend = 0;
  ride.pitch = 0;
  ride.snapHeight = height;
  ride.snapReady = false;
  ride.hillHold = false;
  ride.speed = 0;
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

export function slopeAcceleration(grade: number): number {
  return -BIKE_PHYSICS.gravity * (grade / Math.sqrt(1 + grade * grade));
}

export function leanAngleFor(speed: number, steer: number, steerAngle = steer * BIKE_PHYSICS.maxSteerAngle): number {
  const speedFactor = clamp(Math.abs(speed) / 3.2, 0, 1);
  const kinematic = Math.atan((speed * speed * Math.tan(steerAngle)) / (BIKE_PHYSICS.gravity * BIKE_PHYSICS.wheelbase));
  const blended = kinematic * 0.72 + steer * speed * 0.028;
  const signed = Math.sign(steer || steerAngle || 1) * Math.abs(blended);
  return clamp(signed * speedFactor, -BIKE_PHYSICS.maxLean, BIKE_PHYSICS.maxLean);
}

export function advanceWheelAngle(angle: number, speed: number, dt: number, radius = WHEEL_RADIUS): number {
  return angle + (speed / Math.max(radius, 1e-4)) * dt;
}

export function cadenceFromSpeed(speed: number, pedaling: boolean): number {
  if (!pedaling || Math.abs(speed) < 0.15) {
    return pedaling ? 48 : 0;
  }
  const wheelRpm = (Math.abs(speed) / (2 * Math.PI * WHEEL_RADIUS)) * 60;
  const gear = clamp(86 / Math.max(wheelRpm, 8), 1.6, 4.4);
  return clamp(wheelRpm * gear, 52, 118);
}

export function cadenceEfficiency(cadence: number): number {
  if (cadence <= 0) {
    return 0.55;
  }
  const delta = (cadence - 88) / 38;
  return clamp(1 - delta * delta * 0.45, 0.58, 1);
}

export function smoothSurfaceHeight(
  current: number,
  target: number,
  dt: number,
  ready: boolean,
): { height: number; ready: boolean } {
  if (!ready || Math.abs(target - current) > BIKE_PHYSICS.snapTeleport) {
    return { height: target, ready: true };
  }
  const follow = 1 - Math.exp(-BIKE_PHYSICS.snapFollow * dt);
  return { height: current + (target - current) * follow, ready: true };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function approach(current: number, target: number, rate: number, dt: number): number {
  const t = 1 - Math.exp(-rate * dt);
  return current + (target - current) * t;
}

function asRideState(state: BikeState, fallbackHeight = state.elevation): BikeRideState {
  const ride = state as BikeRideState;
  if (typeof ride.lean !== 'number') {
    ride.lean = 0;
  }
  if (typeof ride.steerAngle !== 'number') {
    ride.steerAngle = 0;
  }
  if (typeof ride.wheelAngle !== 'number') {
    ride.wheelAngle = 0;
  }
  if (typeof ride.cadence !== 'number') {
    ride.cadence = 0;
  }
  if (typeof ride.pedalPhase !== 'number') {
    ride.pedalPhase = 0;
  }
  if (typeof ride.pedalBlend !== 'number') {
    ride.pedalBlend = 0;
  }
  if (typeof ride.sprintBlend !== 'number') {
    ride.sprintBlend = 0;
  }
  if (typeof ride.pitch !== 'number') {
    ride.pitch = Math.atan(state.grade);
  }
  if (typeof ride.snapHeight !== 'number') {
    ride.snapHeight = fallbackHeight;
  }
  if (typeof ride.snapReady !== 'boolean') {
    ride.snapReady = false;
  }
  if (typeof ride.hillHold !== 'boolean') {
    ride.hillHold = false;
  }
  return ride;
}

export function stepBikePhysics(
  state: BikeState,
  input: BikeInput,
  terrain: TerrainHit,
  dt: number,
): BikeState {
  const ride = asRideState(state);
  const step = clamp(dt, 0, 0.05);
  const grade = gradeFromNormal(terrain.normal, ride.heading);
  const slopeAccel = slopeAcceleration(grade);
  const gradeAngle = Math.atan(grade);
  const cosGrade = Math.cos(gradeAngle);

  const pedal = clamp(input.pedal, 0, 1);
  const brake = clamp(input.brake, 0, 1);
  const wantsSprint = Boolean(input.sprint) && pedal > 0;
  ride.pedalBlend = approach(ride.pedalBlend, pedal, BIKE_PHYSICS.pedalAttack, step);
  ride.sprintBlend = approach(ride.sprintBlend, wantsSprint ? 1 : 0, BIKE_PHYSICS.sprintAttack, step);

  const mass = BIKE_PHYSICS.mass;
  const speed = ride.speed;
  const absSpeed = Math.abs(speed);
  const pedaling = ride.pedalBlend > 0.04;
  ride.cadence = cadenceFromSpeed(speed, pedaling);
  if (pedaling) {
    ride.pedalPhase += ((ride.cadence / 60) * Math.PI * 2) * step;
  }

  const power =
    ride.pedalBlend *
    (BIKE_PHYSICS.cruisePower + (BIKE_PHYSICS.sprintPower - BIKE_PHYSICS.cruisePower) * ride.sprintBlend) *
    cadenceEfficiency(ride.cadence);
  const maxForce =
    BIKE_PHYSICS.maxDriveForce +
    (BIKE_PHYSICS.sprintMaxDriveForce - BIKE_PHYSICS.maxDriveForce) * ride.sprintBlend;
  const driveForce = absSpeed < 0.85 ? maxForce * ride.pedalBlend : Math.min(maxForce * ride.pedalBlend, power / absSpeed);

  const brakeForce = brake * BIKE_PHYSICS.brakeForce * Math.sign(speed || 1);
  const gravityForce = -mass * BIKE_PHYSICS.gravity * Math.sin(gradeAngle);
  const rollingForce =
    absSpeed > BIKE_PHYSICS.rollingDeadzone
      ? -Math.sign(speed) * BIKE_PHYSICS.crr * mass * BIKE_PHYSICS.gravity * Math.max(cosGrade, 0.2)
      : 0;
  const cdA = BIKE_PHYSICS.cdA + (BIKE_PHYSICS.sprintCdA - BIKE_PHYSICS.cdA) * ride.sprintBlend;
  const dragForce = -0.5 * BIKE_PHYSICS.airDensity * cdA * speed * absSpeed;

  let accel = (driveForce - brakeForce + gravityForce + rollingForce + dragForce) / mass;
  if (brake > 0 && absSpeed < 0.55) {
    accel -= Math.sign(speed || 1) * brake * 6;
  }

  let nextSpeed = speed + accel * step;

  const steep = Math.abs(grade) >= BIKE_PHYSICS.hillHoldGrade;
  const nearlyStopped = Math.abs(nextSpeed) <= BIKE_PHYSICS.hillHoldSpeed || Math.abs(speed) <= BIKE_PHYSICS.hillHoldSpeed;
  const holdingBrake = brake >= 0.18;
  const idleOnHill = pedal < 0.12 && brake < 0.18;
  ride.hillHold = steep && nearlyStopped && (holdingBrake || idleOnHill);

  if (holdingBrake && (Math.abs(speed) < 0.22 || speed * nextSpeed <= 0 || Math.abs(nextSpeed) < 0.16)) {
    nextSpeed = 0;
  } else if (ride.hillHold) {
    nextSpeed = 0;
  } else if (!steep && pedal === 0 && brake === 0 && Math.abs(nextSpeed) < 0.07 && Math.abs(slopeAccel) < 0.28) {
    nextSpeed = 0;
  }

  const downhillBoost = grade < -0.04 ? clamp((-grade - 0.04) * 18, 0, 4.5) : 0;
  const maxSpeed =
    (ride.sprintBlend > 0.45 ? BIKE_PHYSICS.sprintMaxSpeed : BIKE_PHYSICS.maxSpeed) + downhillBoost;
  nextSpeed = clamp(nextSpeed, BIKE_PHYSICS.reverseLimit, Math.min(maxSpeed, BIKE_PHYSICS.descentMaxSpeed));

  const steer = clamp(input.steer, -1, 1);
  const speedSteer = 1 / (1 + absSpeed * 0.055);
  const steerFactor = clamp(absSpeed / 4.2, BIKE_PHYSICS.minSteerFactor, 1) * speedSteer;
  const targetSteerAngle = steer * BIKE_PHYSICS.maxSteerAngle * steerFactor;
  ride.steerAngle = approach(ride.steerAngle, targetSteerAngle, 14, step);

  const direction = nextSpeed === 0 ? Math.sign(speed || 1) : Math.sign(nextSpeed);
  const rawYawRate =
    absSpeed < 0.05
      ? steer * 0.95 * steerFactor * direction
      : (nextSpeed / BIKE_PHYSICS.wheelbase) * Math.tan(ride.steerAngle);
  const yawRate = clamp(rawYawRate, -BIKE_PHYSICS.maxYawRate, BIKE_PHYSICS.maxYawRate);
  const heading = ride.heading + yawRate * step;

  const targetLean = leanAngleFor(nextSpeed, steer, ride.steerAngle);
  ride.lean = approach(ride.lean, ride.hillHold ? targetLean * 0.35 : targetLean, 10, step);

  ride.wheelAngle = advanceWheelAngle(ride.wheelAngle, nextSpeed, step);
  ride.pitch = approach(ride.pitch, gradeAngle, 8, step);

  const snapped = smoothSurfaceHeight(ride.snapHeight, terrain.height, step, ride.snapReady);
  ride.snapHeight = snapped.height;
  ride.snapReady = snapped.ready;

  const position = {
    x: ride.position.x + Math.sin(heading) * nextSpeed * step,
    y: ride.snapHeight,
    z: ride.position.z + Math.cos(heading) * nextSpeed * step,
  };

  return {
    ...ride,
    position,
    heading,
    speed: nextSpeed,
    grade,
    elevation: ride.snapHeight,
  };
}
