import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  type Object3D,
} from 'three';

export interface BikeVisual {
  root: Group;
  body: Group;
  handlebars: Group;
  setFirstPerson(firstPerson: boolean): void;
  update(speed: number, dt: number): void;
}

export function createBikeVisual(): BikeVisual {
  const root = new Group();
  root.name = 'bike';

  const body = new Group();
  const frameMat = new MeshStandardMaterial({ color: 0xd94b3d, roughness: 0.38, metalness: 0.25 });
  const metalMat = new MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.28, metalness: 0.7 });
  const tireMat = new MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.8 });
  const accentMat = new MeshStandardMaterial({ color: 0xf4c15d, roughness: 0.4 });

  const wheelGeo = new TorusGeometry(0.34, 0.035, 10, 22);
  const rear = new Mesh(wheelGeo, tireMat);
  rear.rotation.y = Math.PI / 2;
  rear.position.set(0, 0.34, -0.52);
  const front = rear.clone();
  front.position.z = 0.52;
  body.add(rear, front);

  const downTube = tube(0.03, 0.92, frameMat);
  downTube.position.set(0, 0.52, 0);
  downTube.rotation.x = Math.PI / 2.35;
  body.add(downTube);

  const seatTube = tube(0.028, 0.5, frameMat);
  seatTube.position.set(0, 0.62, -0.22);
  body.add(seatTube);

  const topTube = tube(0.026, 0.62, frameMat);
  topTube.rotation.x = Math.PI / 2;
  topTube.position.set(0, 0.78, 0.02);
  body.add(topTube);

  const seat = new Mesh(new CylinderGeometry(0.05, 0.08, 0.16, 8), accentMat);
  seat.rotation.z = Math.PI / 2;
  seat.position.set(0, 0.9, -0.24);
  body.add(seat);

  const crank = new Mesh(new CylinderGeometry(0.03, 0.03, 0.16, 8), metalMat);
  crank.rotation.z = Math.PI / 2;
  crank.position.set(0, 0.34, -0.04);
  body.add(crank);

  const handlebars = new Group();
  handlebars.position.set(0, 0.92, 0.38);
  const bar = new Mesh(new CylinderGeometry(0.018, 0.018, 0.52, 8), metalMat);
  bar.rotation.z = Math.PI / 2;
  handlebars.add(bar);
  const stem = tube(0.02, 0.18, metalMat);
  stem.position.set(0, -0.08, -0.04);
  handlebars.add(stem);
  const gripL = new Mesh(new CylinderGeometry(0.024, 0.024, 0.1, 8), accentMat);
  gripL.rotation.z = Math.PI / 2;
  gripL.position.set(-0.26, 0, 0);
  const gripR = gripL.clone();
  gripR.position.x = 0.26;
  handlebars.add(gripL, gripR);

  root.add(body);
  root.add(handlebars);

  let wheelSpin = 0;

  return {
    root,
    body,
    handlebars,
    setFirstPerson(firstPerson: boolean) {
      body.visible = !firstPerson;
      handlebars.visible = true;
      handlebars.position.set(0, firstPerson ? 1.16 : 0.92, firstPerson ? 0.58 : 0.38);
      handlebars.scale.setScalar(firstPerson ? 1.15 : 1);
    },
    update(speed: number, dt: number) {
      wheelSpin += (speed / 0.34) * dt;
      rear.rotation.x = wheelSpin;
      front.rotation.x = wheelSpin;
    },
  };
}

function tube(radius: number, length: number, material: MeshStandardMaterial): Mesh {
  return new Mesh(new CylinderGeometry(radius, radius, length, 8), material);
}

export function bikeObject(visual: BikeVisual): Object3D {
  return visual.root;
}
