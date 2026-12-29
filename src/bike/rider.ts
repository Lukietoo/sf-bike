import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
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
const UPPER_ARM = 0.37;
const FOREARM = 0.35;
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
  // Matte wool rather than glossy sportswear. Keep the palette legible at chase-camera distance.
  const suitMat = new MeshStandardMaterial({ color: 0x455464, roughness: 0.92 });
  const lapelMat = new MeshStandardMaterial({ color: 0x536171, roughness: 0.9 });
  const shirtMat = new MeshStandardMaterial({ color: 0xe9e7df, roughness: 0.88 });
  const tieMat = new MeshStandardMaterial({ color: 0x773a3b, roughness: 0.82 });
  const hairMat = new MeshStandardMaterial({ color: 0x352a25, roughness: 0.92 });
  const shoeMat = new MeshStandardMaterial({ color: 0x241f1c, roughness: 0.63 });
  const seamMat = new MeshStandardMaterial({ color: 0x34414d, roughness: 0.95 });

  const hips = new Group();
  hips.name = 'bike-rider-hips';
  hips.position.copy(HIP);
  root.add(hips);

  const pelvis = new Mesh(new SphereGeometry(1, 12, 8), suitMat);
  pelvis.scale.set(0.123, 0.078, 0.094);
  pelvis.position.set(0, -0.02, 0.01);
  hips.add(pelvis);

  const torso = new Group();
  torso.name = 'bike-rider-torso';
  torso.position.set(0, 0.04, 0.02);
  torso.rotation.x = 0.92;
  hips.add(torso);

  // A tapered, rounded jacket: wider across the shoulder blades, fitted at the
  // waist, with a hem that overlaps the trouser hips as the legs pedal.
  const jacket = new Mesh(new LatheGeometry([
    new Vector2(0, -0.075), new Vector2(0.128, -0.075),
    new Vector2(0.135, 0.005), new Vector2(0.128, 0.11),
    new Vector2(0.145, 0.24), new Vector2(0.175, 0.34),
    new Vector2(0.158, 0.38), new Vector2(0.067, 0.407),
    new Vector2(0, 0.407),
  ], 20), suitMat);
  jacket.name = 'bike-rider-suit-jacket';
  jacket.scale.z = 0.58;
  torso.add(jacket);
  // The sleeve roots must come from the animated jacket shoulders, not a
  // separate fixed world point. Rounded caps keep the arm joins continuous.
  const shoulderLocalL = new Vector3(-0.15, 0.34, 0.027);
  const shoulderLocalR = new Vector3(0.15, 0.34, 0.027);
  for (const [side, position] of [['left', shoulderLocalL], ['right', shoulderLocalR]] as const) {
    const cap = new Mesh(new SphereGeometry(0.053, 12, 8), suitMat);
    cap.position.copy(position);
    cap.name = `bike-rider-shoulder-${side}`;
    torso.add(cap);
  }

  // Rear collar is readable in third-person; the shirt, lapels and tie define
  // the same suit from the side and front when the camera orbits.
  const collar = new Mesh(new CylinderGeometry(0.055, 0.064, 0.035, 16), shirtMat);
  collar.name = 'bike-rider-shirt-collar';
  collar.position.set(0, 0.411, 0.01);
  torso.add(collar);
  torso.add(panel('bike-rider-shirt', shirtMat, [
    [-0.064, 0.382, 0.090], [-0.036, 0.27, 0.095], [0.036, 0.27, 0.095],
    [-0.064, 0.382, 0.090], [0.036, 0.27, 0.095], [0.064, 0.382, 0.090],
    [-0.036, 0.27, 0.095], [0, 0.13, 0.080], [0.036, 0.27, 0.095],
  ]));
  torso.add(panel('bike-rider-left-lapel', lapelMat, [
    [-0.087, 0.378, 0.092], [-0.047, 0.319, 0.101], [-0.091, 0.30, 0.092],
    [-0.091, 0.30, 0.092], [-0.047, 0.319, 0.101], [0, 0.13, 0.081],
  ]));
  torso.add(panel('bike-rider-right-lapel', lapelMat, [
    [0.087, 0.378, 0.092], [0.091, 0.30, 0.092], [0.047, 0.319, 0.101],
    [0.091, 0.30, 0.092], [0, 0.13, 0.081], [0.047, 0.319, 0.101],
  ]));
  torso.add(panel('bike-rider-tie', tieMat, [
    [-0.016, 0.375, 0.098], [0, 0.35, 0.108], [0.016, 0.375, 0.098],
    [-0.010, 0.35, 0.108], [-0.014, 0.27, 0.103], [0.014, 0.27, 0.103],
    [-0.014, 0.27, 0.103], [-0.017, 0.19, 0.095], [0.017, 0.19, 0.095],
    [-0.017, 0.19, 0.095], [0, 0.165, 0.091], [0.017, 0.19, 0.095],
    [-0.014, 0.27, 0.103], [0.017, 0.19, 0.095], [0.014, 0.27, 0.103],
    [-0.010, 0.35, 0.108], [0.014, 0.27, 0.103], [0.010, 0.35, 0.108],
  ]));
  // A subtle rear vent, not a bright jersey stripe.
  const vent = new Mesh(new BoxGeometry(0.008, 0.071, 0.006), seamMat);
  vent.position.set(0, -0.029, -0.079);
  torso.add(vent);

  const neck = new Mesh(new CylinderGeometry(0.038, 0.042, 0.07, 8), skinMat);
  neck.position.set(0, 0.448, 0.01);
  torso.add(neck);

  const head = new Group();
  head.name = 'bike-rider-head';
  head.position.set(0, 0.52, 0.03);
  head.rotation.x = -0.55;
  torso.add(head);

  const skull = new Mesh(new SphereGeometry(1, 20, 14), skinMat);
  skull.name = 'bike-rider-face';
  skull.scale.set(0.079, 0.105, 0.086);
  // A close-cropped scalp with a higher hairline at the forehead and
  // shorter sides at the temples. It conforms to the head (no helmet shell).
  const hairGeometry = new SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const positions = hairGeometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const theta = Math.acos(Math.min(1, Math.max(0, y)));
    const horizontal = Math.hypot(x, z);
    if (horizontal < 1e-6) continue;
    const forward = z / horizontal;
    const edge = 1.63 - 0.57 * forward;
    const angle = theta * edge / (Math.PI / 2);
    positions.setXYZ(i, x / horizontal * Math.sin(angle), Math.cos(angle), forward * Math.sin(angle));
  }
  hairGeometry.computeVertexNormals();
  const hair = new Mesh(hairGeometry, hairMat);
  hair.name = 'bike-rider-hair';
  hair.scale.set(0.081, 0.111, 0.088);
  head.add(skull, hair);

  for (const side of [-1, 1]) {
    const ear = new Mesh(new SphereGeometry(1, 8, 6), skinMat);
    ear.scale.set(0.016, 0.024, 0.015);
    ear.position.set(side * 0.079, -0.006, -0.002);
    const eye = new Mesh(new SphereGeometry(0.005, 8, 6), hairMat);
    eye.position.set(side * 0.031, 0.009, 0.08);
    head.add(ear, eye);
  }
  const nose = new Mesh(new SphereGeometry(1, 8, 6), skinMat);
  nose.scale.set(0.014, 0.024, 0.015);
  nose.position.set(0, -0.011, 0.085);
  head.add(nose);

  const leftLeg = createLimb('bike-leg-left', suitMat, suitMat, shoeMat, 0.063, 0.045, true);
  const rightLeg = createLimb('bike-leg-right', suitMat, suitMat, shoeMat, 0.063, 0.045, true);
  const leftArm = createLimb('bike-arm-left', suitMat, suitMat, skinMat, 0.052, 0.039, false);
  const rightArm = createLimb('bike-arm-right', suitMat, suitMat, skinMat, 0.052, 0.039, false);
  for (const arm of [leftArm, rightArm]) {
    // Parent to the sleeve so each white cuff tracks its moving wrist.
    const cuff = new Mesh(new CylinderGeometry(0.034, 0.034, 0.105, 10), shirtMat);
    cuff.position.y = 0.96;
    cuff.name = 'bike-rider-shirt-cuff';
    arm.lower.add(cuff);
  }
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

    shoulderL.copy(shoulderLocalL).applyQuaternion(torso.quaternion).add(torso.position)
      .applyQuaternion(hips.quaternion).add(hips.position);
    shoulderR.copy(shoulderLocalR).applyQuaternion(torso.quaternion).add(torso.position)
      .applyQuaternion(hips.quaternion).add(hips.position);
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
      root.traverse((node) => {
        node.visible = visible;
      });
    },
    update,
  };
}

function panel(name: string, material: Material, vertices: number[][]): Mesh {
  const geometry = new BufferGeometry();
  const faces: number[] = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const [a, b, c] = vertices.slice(i, i + 3) as [number[], number[], number[]];
    const winding = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!);
    faces.push(...a, ...(winding > 0 ? b : c), ...(winding > 0 ? c : b));
  }
  geometry.setAttribute('position', new Float32BufferAttribute(faces, 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  return mesh;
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
  upper.name = `${name}-upper`;
  lower.name = `${name}-lower`;
  const joint = new Mesh(new SphereGeometry(isLeg ? 0.048 : 0.036, 8, 6), lowerMat);
  joint.name = `${name}-joint`;
  const end = new Mesh(new SphereGeometry(1, 10, 8), endMat);
  if (isLeg) end.scale.set(0.037, 0.025, 0.083);
  else end.scale.set(0.027, 0.023, 0.037);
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
