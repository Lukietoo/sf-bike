import { PerspectiveCamera, Vector3 } from 'three';
import { getBikeRide } from './physics';
import type { BikeState, CameraMode } from '../types';

export const BASE_FOV = 62;
export const MAX_FOV_BOOST = 9.5;

const chaseOffset = new Vector3();
const lookTarget = new Vector3();
const desired = new Vector3();

interface Spring3 {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface CameraRig {
  initialized: boolean;
  mode: CameraMode | null;
  fov: number;
  position: Spring3;
  look: Spring3;
}

const rig: CameraRig = {
  initialized: false,
  mode: null,
  fov: BASE_FOV,
  position: emptySpring(),
  look: emptySpring(),
};

export function targetFovForSpeed(speed: number, grade: number): number {
  const speedT = clamp((Math.abs(speed) - 5.5) / 16, 0, 1);
  const descentT = grade < -0.03 ? clamp((-grade - 0.03) / 0.16, 0, 1) : 0;
  const boost = MAX_FOV_BOOST * (speedT * 0.72 + descentT * 0.28) * Math.max(speedT, descentT * 0.65);
  return BASE_FOV + boost;
}

export function cadenceBob(phase: number, pedalBlend: number, speed: number): { y: number; sway: number } {
  const amount = pedalBlend * clamp(speed / 8, 0.15, 1);
  return {
    y: Math.sin(phase * 2) * 0.012 * amount,
    sway: Math.sin(phase) * 0.006 * amount,
  };
}

export function applyBikeCamera(camera: PerspectiveCamera, bike: BikeState, dt: number): void {
  const step = clamp(dt, 0, 0.05);
  const ride = getBikeRide(bike);
  const heading = bike.heading;
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);
  const bob = cadenceBob(ride.pedalPhase, ride.pedalBlend, bike.speed);
  const firstPerson = bike.cameraMode === 'firstPerson';

  if (firstPerson) {
    desired.set(
      bike.position.x - forwardX * 0.18 + rightX * (bob.sway + ride.lean * 0.03),
      bike.position.y + 1.42 + bob.y + ride.pitch * 0.03,
      bike.position.z - forwardZ * 0.18 + rightZ * (bob.sway + ride.lean * 0.03),
    );
    lookTarget.set(
      bike.position.x + forwardX * 12 + rightX * ride.lean * 0.22,
      bike.position.y + 1.26 + ride.pitch * 1.4 + bob.y * 0.25,
      bike.position.z + forwardZ * 12 + rightZ * ride.lean * 0.22,
    );
  } else {
    chaseOffset.set(
      -forwardX * 4.9 + rightX * (1.05 + ride.lean * 0.4),
      2.35,
      -forwardZ * 4.9 + rightZ * (1.05 + ride.lean * 0.4),
    );
    desired.set(
      bike.position.x + chaseOffset.x,
      bike.position.y + chaseOffset.y + bob.y * 0.45,
      bike.position.z + chaseOffset.z,
    );
    lookTarget.set(
      bike.position.x + forwardX * 4.5,
      bike.position.y + 1.15 + ride.pitch * 0.8,
      bike.position.z + forwardZ * 4.5,
    );
  }

  if (!rig.initialized || rig.mode !== bike.cameraMode) {
    writeSpring(rig.position, desired);
    writeSpring(rig.look, lookTarget);
    camera.position.copy(desired);
    camera.lookAt(lookTarget);
    rig.initialized = true;
    rig.mode = bike.cameraMode;
  } else {
    const xzOmega = firstPerson ? 13.5 : 6.4;
    const yOmega = firstPerson ? 7.2 : 3.6;
    stepSpring(rig.position, desired, step, xzOmega, yOmega);
    stepSpring(rig.look, lookTarget, step, firstPerson ? 12 : 7.5, firstPerson ? 8 : 4.2);
    camera.position.set(rig.position.x, rig.position.y, rig.position.z);
    camera.lookAt(rig.look.x, rig.look.y, rig.look.z);
  }

  if (firstPerson) {
    camera.rotateZ(ride.lean * 0.62);
  }

  const targetFov = targetFovForSpeed(bike.speed, bike.grade);
  rig.fov += (targetFov - rig.fov) * (1 - Math.exp(-3.4 * Math.max(step, 1 / 120)));
  camera.fov = rig.fov;
  camera.near = 0.12;
  camera.far = 12000;
  camera.updateProjectionMatrix();
}

export function nextCameraMode(mode: CameraMode): CameraMode {
  return mode === 'chase' ? 'firstPerson' : 'chase';
}

export function snapCamera(camera: PerspectiveCamera, bike: BikeState): void {
  rig.initialized = false;
  rig.fov = BASE_FOV;
  applyBikeCamera(camera, bike, 1 / 60);
  camera.fov = BASE_FOV;
  camera.updateProjectionMatrix();
}

export function resetCameraRig(): void {
  rig.initialized = false;
  rig.mode = null;
  rig.fov = BASE_FOV;
  writeSpring(rig.position, new Vector3());
  writeSpring(rig.look, new Vector3());
}

function emptySpring(): Spring3 {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
}

function writeSpring(spring: Spring3, target: Vector3): void {
  spring.x = target.x;
  spring.y = target.y;
  spring.z = target.z;
  spring.vx = 0;
  spring.vy = 0;
  spring.vz = 0;
}

function stepSpring(spring: Spring3, target: Vector3, dt: number, xzOmega: number, yOmega: number): void {
  const nextX = dampAxis(spring.x, spring.vx, target.x, dt, xzOmega);
  const nextY = dampAxis(spring.y, spring.vy, target.y, dt, yOmega);
  const nextZ = dampAxis(spring.z, spring.vz, target.z, dt, xzOmega);
  spring.x = nextX.value;
  spring.vx = nextX.velocity;
  spring.y = nextY.value;
  spring.vy = nextY.velocity;
  spring.z = nextZ.value;
  spring.vz = nextZ.velocity;
}

function dampAxis(
  current: number,
  velocity: number,
  target: number,
  dt: number,
  omega: number,
): { value: number; velocity: number } {
  const x = current - target;
  const exp = Math.exp(-omega * dt);
  const temp = (velocity + omega * x) * dt;
  return {
    value: target + (x + temp) * exp,
    velocity: (velocity - omega * temp) * exp,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
