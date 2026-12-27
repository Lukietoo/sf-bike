import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three';

export interface RiderPose {
  pedalPhase: number;
  cadence: number;
  lean: number;
  steerAngle: number;
  speed: number;
}

export interface RiderVisual {
  root: Group;
  head: Group;
  torso: Group;
  crankAngle: number;
  leftShoe: Mesh;
  rightShoe: Mesh;
  leftHand: Mesh;
  rightHand: Mesh;
  setVisible(visible: boolean): void;
  update(pose: RiderPose): void;
}

const UP = new Vector3(0, 1, 0);
const HIP = new Vector3(0, 1.055, -0.235);
const THIGH_LENGTH = 0.4;
const CALF_LENGTH = 0.39;
const UPPER_ARM = 0.32;
const FOREARM = 0.3;
const CRANK_ORIGIN = new Vector3(0, 0.34, -0.04);
const PEDAL_DROP = 0.1;
const PEDAL_HALF_WIDTH = 0.1;

export function crankPedalPosition(phase: number, side: -1 | 1, target = new Vector3()): Vector3 {
  const localY = side < 0 ? -PEDAL_DROP : PEDAL_DROP;
  const cos = Math.cos(phase);
  const sin = Math.sin(phase);
  return target.set(
    side * PEDAL_HALF_WIDTH,
    CRANK_ORIGIN.y + localY * cos,
    CRANK_ORIGIN.z + localY * sin,
  );
}

export function handlebarGripPosition(steerAngle: number, side: -1 | 1, target = new Vector3()): Vector3 {
  const localX = side * 0.18;
  const localY = 0.955;
  const localZ = 0.13;
  const cos = Math.cos(steerAngle);
  const sin = Math.sin(steerAngle);
  return target.set(localX * cos + localZ * sin, localY, 0.5 - localX * sin + localZ * cos);
}

export function solveTwoBoneIK(
  root: Vector3,
  target: Vector3,
  lengthA: number,
  lengthB: number,
  pole: Vector3,
): { joint: Vector3; end: Vector3 } {
  const toTarget = new Vector3().subVectors(target, root);
  let dist = toTarget.length();
  const maxReach = lengthA + lengthB - 1e-4;
  const minReach = Math.abs(lengthA - lengthB) + 1e-4;
  dist = Math.min(maxReach, Math.max(minReach, dist));
  if (toTarget.lengthSq() < 1e-10) {
    toTarget.set(0, -1, 0);
  } else {
    toTarget.normalize();
  }
  const end = root.clone().addScaledVector(toTarget, dist);
  const cosA = (lengthA * lengthA + dist * dist - lengthB * lengthB) / (2 * lengthA * dist);
  const clampedCos = Math.min(1, Math.max(-1, cosA));
  const sinA = Math.sqrt(Math.max(0, 1 - clampedCos * clampedCos));
  const poleDir = pole.clone().sub(root);
  poleDir.addScaledVector(toTarget, -poleDir.dot(toTarget));
  if (poleDir.lengthSq() < 1e-8) {
    poleDir.set(1, 0, 0);
    poleDir.addScaledVector(toTarget, -poleDir.dot(toTarget));
  }
  poleDir.normalize();
  const joint = root
    .clone()
    .addScaledVector(toTarget, clampedCos * lengthA)
    .addScaledVector(poleDir, sinA * lengthA);
  return { joint, end };
}

export function createRiderVisual(): RiderVisual {
  const root = new Group();
  root.name = 'bike-rider';

  const skinMat = new MeshStandardMaterial({ color: 0xe0b089, roughness: 0.62 });
  const jerseyMat = new MeshStandardMaterial({ color: 0x1f6f8b, roughness: 0.48 });
  const jerseyAccentMat = new MeshStandardMaterial({ color: 0xf4c15d, roughness: 0.42 });
  const shortsMat = new MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.58 });
  const helmetMat = new MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.32, metalness: 0.08 });
  const visorMat = new MeshStandardMaterial({ color: 0x1c2430, roughness: 0.22, metalness: 0.35 });
  const shoeMat = new MeshStandardMaterial({ color: 0x20242c, roughness: 0.5 });
  const gloveMat = new MeshStandardMaterial({ color: 0x2a211c, roughness: 0.55 });

  const hips = new Group();
  hips.name = 'bike-rider-hips';
  hips.position.copy(HIP);
  root.add(hips);

  const pelvis = new Mesh(new BoxGeometry(0.22, 0.1, 0.16), shortsMat);
  pelvis.position.set(0, -0.02, 0.01);
  hips.add(pelvis);

  const torso = new Group();
  torso.name = 'bike-rider-torso';
  torso.position.set(0, 0.04, 0.02);
  torso.rotation.x = 0.92;
  hips.add(torso);

  const chest = new Mesh(new BoxGeometry(0.26, 0.34, 0.15), jerseyMat);
  chest.position.set(0, 0.2, 0);
  const stripe = new Mesh(new BoxGeometry(0.265, 0.05, 0.155), jerseyAccentMat);
  stripe.position.set(0, 0.22, 0);
  const shoulders = new Mesh(new BoxGeometry(0.36, 0.08, 0.14), jerseyMat);
  shoulders.position.set(0, 0.36, 0);
  torso.add(chest, stripe, shoulders);

  const neck = new Mesh(new CylinderGeometry(0.038, 0.042, 0.07, 8), skinMat);
  neck.position.set(0, 0.42, 0.01);
  torso.add(neck);

  const head = new Group();
  head.name = 'bike-rider-head';
  head.position.set(0, 0.52, 0.03);
  head.rotation.x = -0.55;
  torso.add(head);

  const skull = new Mesh(new SphereGeometry(0.095, 12, 10), skinMat);
  const helmet = new Mesh(new SphereGeometry(0.112, 12, 10), helmetMat);
  helmet.name = 'bike-rider-helmet';
  helmet.frustumCulled = false;
  helmet.scale.set(1.02, 0.92, 1.08);
  helmet.position.set(0, 0.03, -0.01);
  const visor = new Mesh(new BoxGeometry(0.12, 0.028, 0.05), visorMat);
  visor.position.set(0, 0.01, 0.09);
  head.add(skull, helmet, visor);

  const leftLeg = createLimb('bike-leg-left', shortsMat, skinMat, shoeMat, 0.055, 0.045, true);
  const rightLeg = createLimb('bike-leg-right', shortsMat, skinMat, shoeMat, 0.055, 0.045, true);
  const leftArm = createLimb('bike-arm-left', jerseyMat, skinMat, gloveMat, 0.042, 0.034, false);
  const rightArm = createLimb('bike-arm-right', jerseyMat, skinMat, gloveMat, 0.042, 0.034, false);
  root.add(leftLeg.root, rightLeg.root, leftArm.root, rightArm.root);

  const hipL = new Vector3();
  const hipR = new Vector3();
  const shoulderL = new Vector3();
  const shoulderR = new Vector3();
  const pedalL = new Vector3();
  const pedalR = new Vector3();
  const gripL = new Vector3();
  const gripR = new Vector3();
  const pole = new Vector3();

  let crankAngle = 0;

  const update = (pose: RiderPose) => {
    crankAngle = pose.pedalPhase;
    const cadenceMotion = pose.cadence > 1 ? Math.min(1, pose.cadence / 90) : 0;
    const bob = Math.sin(pose.pedalPhase * 2) * 0.012 * cadenceMotion;
    const sway = Math.sin(pose.pedalPhase) * 0.01 * cadenceMotion;

    hips.position.set(HIP.x + sway * 0.15, HIP.y + bob, HIP.z);
    hips.rotation.z = pose.lean * 0.18;
    torso.rotation.x = 0.92 + Math.sin(pose.pedalPhase * 2) * 0.025 * cadenceMotion;
    torso.rotation.z = pose.lean * 0.42;
    torso.rotation.y = pose.steerAngle * 0.18;
    head.rotation.y = pose.steerAngle * 0.22;
    head.rotation.z = pose.lean * 0.12;

    hipL.set(-0.085, HIP.y - 0.02 + bob, HIP.z + 0.01);
    hipR.set(0.085, HIP.y - 0.02 + bob, HIP.z + 0.01);
    crankPedalPosition(pose.pedalPhase, -1, pedalL);
    crankPedalPosition(pose.pedalPhase, 1, pedalR);
    pedalL.y += 0.028;
    pedalR.y += 0.028;

    pole.set(-0.16, 0.72, 0.18);
    placeLimb(leftLeg, hipL, pedalL, THIGH_LENGTH, CALF_LENGTH, pole);
    pole.set(0.16, 0.72, 0.18);
    placeLimb(rightLeg, hipR, pedalR, THIGH_LENGTH, CALF_LENGTH, pole);

    const shoulderY = 1.28 + bob * 0.6;
    const shoulderZ = 0.16;
    shoulderL.set(-0.17, shoulderY, shoulderZ);
    shoulderR.set(0.17, shoulderY, shoulderZ);
    handlebarGripPosition(pose.steerAngle, -1, gripL);
    handlebarGripPosition(pose.steerAngle, 1, gripR);

    pole.set(-0.28, 1.05, 0.02);
    placeLimb(leftArm, shoulderL, gripL, UPPER_ARM, FOREARM, pole);
    pole.set(0.28, 1.05, 0.02);
    placeLimb(rightArm, shoulderR, gripR, UPPER_ARM, FOREARM, pole);
  };

  update({ pedalPhase: 0, cadence: 0, lean: 0, steerAngle: 0, speed: 0 });

  return {
    root,
    head,
    torso,
    get crankAngle() {
      return crankAngle;
    },
    leftShoe: leftLeg.end,
    rightShoe: rightLeg.end,
    leftHand: leftArm.end,
    rightHand: rightArm.end,
    setVisible(visible: boolean) {
      root.visible = visible;
      head.visible = visible;
      torso.visible = visible;
      helmet.visible = visible;
      root.traverse((node) => {
        node.visible = visible;
      });
    },
    update,
  };
}

interface LimbRig {
  root: Group;
  upper: Mesh;
  lower: Mesh;
  joint: Mesh;
  end: Mesh;
}

function createLimb(
  name: string,
  upperMat: Material,
  lowerMat: Material,
  endMat: Material,
  upperRadius: number,
  lowerRadius: number,
  isLeg: boolean,
): LimbRig {
  const root = new Group();
  root.name = name;
  const upper = boneMesh(upperRadius, upperMat);
  const lower = boneMesh(lowerRadius, lowerMat);
  const joint = new Mesh(new SphereGeometry(isLeg ? 0.048 : 0.036, 8, 6), lowerMat);
  joint.name = `${name}-joint`;
  const end = isLeg
    ? new Mesh(new BoxGeometry(0.07, 0.045, 0.16), endMat)
    : new Mesh(new BoxGeometry(0.055, 0.04, 0.07), endMat);
  end.name = isLeg ? `${name}-shoe` : `${name}-hand`;
  root.add(upper, lower, joint, end);
  return { root, upper, lower, joint, end };
}

function boneMesh(radius: number, material: Material): Mesh {
  const mesh = new Mesh(new CylinderGeometry(radius, radius * 0.88, 1, 8), material);
  mesh.geometry.translate(0, 0.5, 0);
  return mesh;
}

function placeLimb(
  limb: LimbRig,
  root: Vector3,
  target: Vector3,
  lengthA: number,
  lengthB: number,
  pole: Vector3,
): void {
  const solved = solveTwoBoneIK(root, target, lengthA, lengthB, pole);
  orientBone(limb.upper, root, solved.joint);
  orientBone(limb.lower, solved.joint, solved.end);
  limb.joint.position.copy(solved.joint);
  limb.end.position.copy(solved.end);
}

function orientBone(mesh: Mesh, from: Vector3, to: Vector3): void {
  const direction = new Vector3().subVectors(to, from);
  const length = Math.max(direction.length(), 0.001);
  mesh.position.copy(from);
  mesh.scale.set(1, length, 1);
  mesh.quaternion.setFromUnitVectors(UP, direction.normalize());
}
