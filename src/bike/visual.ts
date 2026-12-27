import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { WHEEL_RADIUS, advanceWheelAngle } from './physics';
import { createRiderVisual, type RiderVisual } from './rider';

export interface BikeVisualPose {
  speed: number;
  dt: number;
  steerAngle: number;
  lean: number;
  pitch: number;
  cadence: number;
  pedalPhase: number;
  wheelAngle?: number;
}

export interface BikeVisual {
  root: Group;
  body: Group;
  handlebars: Group;
  wheelAngle: number;
  setFirstPerson(firstPerson: boolean): void;
  syncAfterMove(): void;
  update(speed: number, dt: number): void;
  updatePose(pose: BikeVisualPose): void;
}

const UP = new Vector3(0, 1, 0);

export function createBikeVisual(): BikeVisual {
  const root = new Group();
  root.name = 'bike';

  const pose = new Group();
  pose.name = 'bike-pose';
  root.add(pose);

  const body = new Group();
  body.name = 'bike-body';
  const cockpit = new Group();
  cockpit.name = 'bike-cockpit';

  const frameMat = new MeshStandardMaterial({ color: 0xd94b3d, roughness: 0.34, metalness: 0.38 });
  const metalMat = new MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.24, metalness: 0.78 });
  const darkMetalMat = new MeshStandardMaterial({ color: 0x8b939e, roughness: 0.32, metalness: 0.7 });
  const tireMat = new MeshStandardMaterial({ color: 0x16181d, roughness: 0.86 });
  const rimMat = new MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.28, metalness: 0.82 });
  const accentMat = new MeshStandardMaterial({ color: 0xf4c15d, roughness: 0.42 });
  const saddleMat = new MeshStandardMaterial({ color: 0x2a211c, roughness: 0.62 });
  const hoodMat = new MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.55 });
  const headlightMat = new MeshStandardMaterial({
    color: 0xf7fbff,
    emissive: 0xeaf4ff,
    emissiveIntensity: 2.4,
    roughness: 0.18,
    metalness: 0.1,
  });
  const taillightMat = new MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xff1d1d,
    emissiveIntensity: 2.1,
    roughness: 0.22,
    metalness: 0.08,
  });

  const rearWheel = createWheel(tireMat, rimMat, darkMetalMat);
  rearWheel.group.position.set(0, WHEEL_RADIUS, -0.52);
  body.add(rearWheel.group);

  const fork = new Group();
  fork.name = 'bike-fork';
  fork.position.set(0, 0, 0.5);

  const frontAssembly = new Group();
  frontAssembly.name = 'bike-front-assembly';
  const frontWheel = createWheel(tireMat, rimMat, darkMetalMat);
  frontWheel.group.position.set(0, WHEEL_RADIUS, 0.02);
  frontAssembly.add(frontWheel.group);

  const forkCrown = new Mesh(new CylinderGeometry(0.018, 0.018, 0.12, 8), metalMat);
  forkCrown.rotation.z = Math.PI / 2;
  forkCrown.position.set(0, 0.62, 0.02);
  const bladeL = strut(new Vector3(-0.045, 0.62, 0.02), new Vector3(-0.045, WHEEL_RADIUS, 0.02), 0.012, metalMat);
  const bladeR = strut(new Vector3(0.045, 0.62, 0.02), new Vector3(0.045, WHEEL_RADIUS, 0.02), 0.012, metalMat);
  frontAssembly.add(forkCrown, bladeL, bladeR);
  fork.add(frontAssembly);

  const headTube = strut(new Vector3(0, 0.62, 0.5), new Vector3(0, 0.86, 0.46), 0.022, frameMat);
  const downTube = strut(new Vector3(0, 0.34, -0.02), new Vector3(0, 0.62, 0.48), 0.024, frameMat);
  const topTube = strut(new Vector3(0, 0.84, -0.2), new Vector3(0, 0.86, 0.44), 0.02, frameMat);
  const seatTube = strut(new Vector3(0, 0.34, -0.04), new Vector3(0, 0.86, -0.22), 0.022, frameMat);
  const seatStayL = strut(new Vector3(-0.04, 0.84, -0.22), new Vector3(-0.045, WHEEL_RADIUS, -0.52), 0.011, frameMat);
  const seatStayR = strut(new Vector3(0.04, 0.84, -0.22), new Vector3(0.045, WHEEL_RADIUS, -0.52), 0.011, frameMat);
  const chainStayL = strut(new Vector3(-0.04, 0.34, -0.04), new Vector3(-0.045, WHEEL_RADIUS, -0.52), 0.012, frameMat);
  const chainStayR = strut(new Vector3(0.04, 0.34, -0.04), new Vector3(0.045, WHEEL_RADIUS, -0.52), 0.012, frameMat);
  body.add(headTube, downTube, topTube, seatTube, seatStayL, seatStayR, chainStayL, chainStayR);

  const seatPost = strut(new Vector3(0, 0.86, -0.22), new Vector3(0, 0.98, -0.24), 0.012, metalMat);
  const saddle = new Mesh(new BoxGeometry(0.13, 0.03, 0.24), saddleMat);
  saddle.position.set(0, 1.0, -0.26);
  const saddleNose = new Mesh(new BoxGeometry(0.06, 0.024, 0.1), saddleMat);
  saddleNose.position.set(0, 0.995, -0.12);
  body.add(seatPost, saddle, saddleNose);

  const crank = new Group();
  crank.name = 'bike-crank';
  crank.position.set(0, 0.34, -0.04);
  const chainring = new Mesh(new TorusGeometry(0.09, 0.01, 8, 18), darkMetalMat);
  chainring.rotation.y = Math.PI / 2;
  const crankArmL = new Mesh(new BoxGeometry(0.018, 0.17, 0.028), metalMat);
  crankArmL.position.set(-0.07, -0.02, 0);
  const crankArmR = crankArmL.clone();
  crankArmR.position.x = 0.07;
  crankArmR.position.y = 0.02;
  const pedalL = new Mesh(new BoxGeometry(0.08, 0.016, 0.07), accentMat);
  pedalL.position.set(-0.1, -0.1, 0);
  const pedalR = pedalL.clone();
  pedalR.position.set(0.1, 0.1, 0);
  crank.add(chainring, crankArmL, crankArmR, pedalL, pedalR);
  body.add(crank);

  const taillight = new Mesh(new SphereGeometry(0.028, 10, 8), taillightMat);
  taillight.position.set(0, 0.9, -0.3);
  const taillightGlow = new Mesh(
    new SphereGeometry(0.045, 10, 8),
    new MeshStandardMaterial({
      color: 0xff5555,
      emissive: 0xff2222,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.28,
      roughness: 0.4,
    }),
  );
  taillightGlow.position.copy(taillight.position);
  body.add(taillight, taillightGlow);

  const handlebars = new Group();
  handlebars.name = 'bike-handlebars';
  handlebars.position.set(0, 0.9, 0.0);

  const stem = strut(new Vector3(0, -0.08, -0.02), new Vector3(0, 0.02, 0.1), 0.014, metalMat);
  const barTop = new Mesh(new CylinderGeometry(0.013, 0.013, 0.4, 10), metalMat);
  barTop.rotation.z = Math.PI / 2;
  barTop.position.set(0, 0.03, 0.1);
  const dropL = createDropBar(-1, metalMat, hoodMat, accentMat);
  const dropR = createDropBar(1, metalMat, hoodMat, accentMat);
  handlebars.add(stem, barTop, dropL, dropR);

  const headlight = new Mesh(new CylinderGeometry(0.028, 0.034, 0.05, 12), headlightMat);
  headlight.name = 'bike-headlight';
  headlight.rotation.x = Math.PI / 2;
  headlight.position.set(0, -0.02, 0.14);
  const headlightGlow = new Mesh(
    new SphereGeometry(0.05, 10, 8),
    new MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdcecff,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.3,
      roughness: 0.3,
    }),
  );
  headlightGlow.name = 'bike-headlight-glow';
  headlightGlow.position.set(0, -0.02, 0.17);
  handlebars.add(headlight, headlightGlow);

  fork.add(handlebars);
  cockpit.add(fork);

  const rider: RiderVisual = createRiderVisual();
  body.add(rider.root);

  pose.add(body);
  pose.add(cockpit);
  disableBikeFrustumCulling(root);

  let wheelAngle = 0;
  let firstPerson = false;

  const applyPose = (next: BikeVisualPose) => {
    if (typeof next.wheelAngle === 'number') {
      wheelAngle = next.wheelAngle;
    } else {
      wheelAngle = advanceWheelAngle(wheelAngle, next.speed, next.dt);
    }
    rearWheel.spin.rotation.x = wheelAngle;
    frontWheel.spin.rotation.x = wheelAngle;
    fork.rotation.y = next.steerAngle;
    pose.rotation.z = next.lean;
    pose.rotation.x = -next.pitch;
    crank.rotation.x = next.pedalPhase;
    rider.update({
      pedalPhase: next.pedalPhase,
      cadence: next.cadence,
      lean: next.lean,
      steerAngle: next.steerAngle,
      speed: next.speed,
    });
    if (firstPerson) {
      cockpit.position.set(0, 0.26, 0.0);
      cockpit.scale.setScalar(1);
    } else {
      cockpit.position.set(0, 0, 0);
      cockpit.scale.setScalar(1);
    }
  };

  return {
    root,
    body,
    handlebars,
    get wheelAngle() {
      return wheelAngle;
    },
    setFirstPerson(nextFirstPerson: boolean) {
      firstPerson = nextFirstPerson;
      const thirdPersonVisible = !firstPerson;
      body.visible = thirdPersonVisible;
      rider.setVisible(thirdPersonVisible);
      frontAssembly.visible = thirdPersonVisible;
      cockpit.visible = true;
      handlebars.visible = true;
      // Headlight housing and glow sit in the first-person eye line as a white disk.
      headlight.visible = thirdPersonVisible;
      headlightGlow.visible = thirdPersonVisible;
    },
    syncAfterMove() {
      root.updateMatrixWorld(true);
      body.visible = !firstPerson;
      rider.setVisible(!firstPerson);
      frontAssembly.visible = !firstPerson;
      cockpit.visible = true;
      handlebars.visible = true;
      headlight.visible = !firstPerson;
      headlightGlow.visible = !firstPerson;
    },
    update(speed: number, dt: number) {
      applyPose({
        speed,
        dt,
        steerAngle: 0,
        lean: 0,
        pitch: 0,
        cadence: 0,
        pedalPhase: 0,
      });
    },
    updatePose(next: BikeVisualPose) {
      applyPose(next);
    },
  };
}

function createWheel(
  tireMat: MeshStandardMaterial,
  rimMat: MeshStandardMaterial,
  spokeMat: MeshStandardMaterial,
): { group: Group; spin: Group } {
  const group = new Group();
  const spin = new Group();
  const tire = new Mesh(new TorusGeometry(WHEEL_RADIUS - 0.018, 0.02, 10, 28), tireMat);
  tire.rotation.y = Math.PI / 2;
  const rim = new Mesh(new TorusGeometry(WHEEL_RADIUS - 0.042, 0.01, 8, 28), rimMat);
  rim.rotation.y = Math.PI / 2;
  const hub = new Mesh(new CylinderGeometry(0.028, 0.028, 0.08, 10), spokeMat);
  hub.rotation.z = Math.PI / 2;
  spin.add(tire, rim, hub);

  const spokeCount = 18;
  for (let i = 0; i < spokeCount; i += 1) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const rimY = Math.cos(angle) * (WHEEL_RADIUS - 0.05);
    const rimZ = Math.sin(angle) * (WHEEL_RADIUS - 0.05);
    const spoke = strut(new Vector3(0, 0, 0), new Vector3(0, rimY, rimZ), 0.0032, spokeMat);
    spin.add(spoke);
  }

  group.add(spin);
  return { group, spin };
}

function createDropBar(
  side: -1 | 1,
  metalMat: MeshStandardMaterial,
  hoodMat: MeshStandardMaterial,
  tapeMat: MeshStandardMaterial,
): Group {
  const bar = new Group();
  const hood = new Mesh(new BoxGeometry(0.035, 0.05, 0.07), hoodMat);
  hood.position.set(side * 0.18, 0.05, 0.12);
  const curve = strut(
    new Vector3(side * 0.2, 0.03, 0.1),
    new Vector3(side * 0.2, -0.05, 0.16),
    0.012,
    metalMat,
  );
  const drop = strut(
    new Vector3(side * 0.2, -0.05, 0.16),
    new Vector3(side * 0.2, -0.08, 0.02),
    0.013,
    tapeMat,
  );
  bar.add(hood, curve, drop);
  return bar;
}

function strut(from: Vector3, to: Vector3, radius: number, material: Material): Mesh {
  const direction = new Vector3().subVectors(to, from);
  const length = Math.max(direction.length(), 0.001);
  const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 8), material);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, direction.normalize());
  return mesh;
}

export function bikeObject(visual: BikeVisual): Object3D {
  return visual.root;
}

function disableBikeFrustumCulling(root: Object3D): void {
  root.traverse((node) => {
    node.frustumCulled = false;
    const mesh = node as Mesh;
    if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.computeBoundingSphere();
    }
  });
}
