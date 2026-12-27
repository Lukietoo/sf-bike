import { PerspectiveCamera, Vector3 } from 'three';
import { getBikeRide } from './physics';
import type { BikeState, CameraMode } from '../types';

export const BASE_FOV = 62;
export const MAX_FOV_BOOST = 9.5;
export const LOOK_YAW_LIMIT = Math.PI * 0.92;
export const LOOK_PITCH_MIN = -0.72;
export const LOOK_PITCH_MAX = 0.62;
export const LOOK_RECENTER_SPEED = 0.38;
export const LOOK_RECENTER_OMEGA = 1.85;
export const LOOK_YAW_SENSITIVITY = 0.0052;
export const LOOK_PITCH_SENSITIVITY = 0.0042;

export interface CameraLookState {
  yaw: number;
  pitch: number;
  dragging: boolean;
}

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

const look: CameraLookState = {
  yaw: 0,
  pitch: 0,
  dragging: false,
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

export function clampLookPitch(pitch: number): number {
  return clamp(pitch, LOOK_PITCH_MIN, LOOK_PITCH_MAX);
}

export function clampLookYaw(yaw: number): number {
  return clamp(yaw, -LOOK_YAW_LIMIT, LOOK_YAW_LIMIT);
}

export function getCameraLook(): CameraLookState {
  return { yaw: look.yaw, pitch: look.pitch, dragging: look.dragging };
}

export function setCameraLook(yaw: number, pitch: number): void {
  look.yaw = clampLookYaw(yaw);
  look.pitch = clampLookPitch(pitch);
}

export function setCameraLookDragging(dragging: boolean): void {
  look.dragging = dragging;
}

export function applyCameraLookDelta(dx: number, dy: number): void {
  look.yaw = clampLookYaw(look.yaw + dx * LOOK_YAW_SENSITIVITY);
  look.pitch = clampLookPitch(look.pitch - dy * LOOK_PITCH_SENSITIVITY);
}

export function resetCameraLook(): void {
  look.yaw = 0;
  look.pitch = 0;
  look.dragging = false;
}

export function recenterCameraLook(dt: number, speed: number): void {
  if (look.dragging || Math.abs(speed) < LOOK_RECENTER_SPEED) {
    return;
  }
  const step = clamp(dt, 0, 0.05);
  const blend = 1 - Math.exp(-LOOK_RECENTER_OMEGA * step);
  look.yaw += (0 - look.yaw) * blend;
  look.pitch += (0 - look.pitch) * blend;
  if (Math.abs(look.yaw) < 1e-4) {
    look.yaw = 0;
  }
  if (Math.abs(look.pitch) < 1e-4) {
    look.pitch = 0;
  }
}

export function applyBikeCamera(camera: PerspectiveCamera, bike: BikeState, dt: number): void {
  const step = clamp(dt, 0, 0.05);
  recenterCameraLook(step, bike.speed);
  const ride = getBikeRide(bike);
  const heading = bike.heading;
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);
  const bob = cadenceBob(ride.pedalPhase, ride.pedalBlend, bike.speed);
  const firstPerson = bike.cameraMode === 'firstPerson';
  const lookHeading = heading + look.yaw;
  const lookForwardX = Math.sin(lookHeading);
  const lookForwardZ = Math.cos(lookHeading);
  const lookRightX = Math.cos(lookHeading);
  const lookRightZ = -Math.sin(lookHeading);

  if (firstPerson) {
    desired.set(
      bike.position.x - forwardX * 0.22 + rightX * (bob.sway + ride.lean * 0.03),
      bike.position.y + 1.48 + bob.y + ride.pitch * 0.03,
      bike.position.z - forwardZ * 0.22 + rightZ * (bob.sway + ride.lean * 0.03),
    );
    const lookDistance = 12;
    const basePitch = Math.atan2(-0.16, 12.18);
    const pitch = clampLookPitch(basePitch + look.pitch);
    lookTarget.set(
      desired.x + lookForwardX * Math.cos(pitch) * lookDistance + lookRightX * ride.lean * 0.22,
      desired.y + Math.sin(pitch) * lookDistance + ride.pitch * 1.4 + bob.y * 0.25,
      desired.z + lookForwardZ * Math.cos(pitch) * lookDistance + lookRightZ * ride.lean * 0.22,
    );
  } else {
    const shoulder = 1.05 + ride.lean * 0.4;
    const horiz = 4.9 * Math.cos(look.pitch);
    chaseOffset.set(
      -lookForwardX * horiz + lookRightX * shoulder,
      2.35 - Math.sin(look.pitch) * 2.55,
      -lookForwardZ * horiz + lookRightZ * shoulder,
    );
    desired.set(
      bike.position.x + chaseOffset.x,
      Math.max(bike.position.y + 0.62, bike.position.y + chaseOffset.y + bob.y * 0.45),
      bike.position.z + chaseOffset.z,
    );
    lookTarget.set(
      bike.position.x + lookForwardX * 4.5,
      bike.position.y + 1.15 + ride.pitch * 0.8 + Math.sin(look.pitch) * 5.4,
      bike.position.z + lookForwardZ * 4.5,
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
  camera.near = firstPerson ? 0.08 : 0.12;
  camera.far = 12000;
  camera.updateProjectionMatrix();
}

export function nextCameraMode(mode: CameraMode): CameraMode {
  return mode === 'chase' ? 'firstPerson' : 'chase';
}

export function snapCamera(camera: PerspectiveCamera, bike: BikeState): void {
  rig.initialized = false;
  rig.fov = BASE_FOV;
  resetCameraLook();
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
  resetCameraLook();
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
