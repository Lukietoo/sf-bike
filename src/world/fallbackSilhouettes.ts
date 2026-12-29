import { palmCrownGeometry, palmMaterial } from './streetscape';
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import {
  COIT_TOWER_VISUAL_OFFSET,
  FERRY_BUILDING_VISUAL_OFFSET,
  embarcaderoPalmStations,
  embarcaderoPierStations,
  getFallbackSilhouette,
  goldenGateParkTreeStations,
  paintedLadyOffsets,
} from './fallbackLandmarks';
import { sampleFallbackGroundHeight } from './fallbackTerrain';

const dummyPosition = new Vector3();
const dummyQuaternion = new Quaternion();
const dummyScale = new Vector3();
const dummyMatrix = new Matrix4();
const yAxis = new Vector3(0, 1, 0);

export function disableDecorativeRaycast(object: {
  raycast: Mesh['raycast'];
  traverse?: Group['traverse'];
}): void {
  object.raycast = () => {};
  object.traverse?.((child) => {
    child.raycast = () => {};
  });
}

function standard(color: number, roughness = 0.62, metalness = 0.08): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

function addMesh(
  parent: Group,
  geometry: BufferGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createSalesforceTower(): Group {
  const place = getFallbackSilhouette('salesforce-tower');
  const group = new Group();
  group.name = 'landmark-salesforce-tower';
  group.position.set(place.x, place.groundY, place.z);

  const glass = standard(0x8aa0b4, 0.28, 0.42);
  const crown = standard(0xb7c8d6, 0.22, 0.5);
  addMesh(group, new BoxGeometry(42, 248, 42), glass, 0, 124, 0);

  const crownHeights = [18, 16, 14, 12, 10, 8];
  let y = 248;
  for (let i = 0; i < crownHeights.length; i += 1) {
    const height = crownHeights[i]!;
    const radius = 20.5 - i * 2.15;
    addMesh(group, new CylinderGeometry(radius * 0.86, radius, height, 18), crown, 0, y + height / 2, 0);
    y += height;
  }
  addMesh(group, new SphereGeometry(6.4, 14, 10), crown, 0, y + 3.2, 0, false);

  disableDecorativeRaycast(group);
  return group;
}

function createTransamericaPyramid(): Group {
  const place = getFallbackSilhouette('transamerica-pyramid');
  const group = new Group();
  group.name = 'landmark-transamerica-pyramid';
  group.position.set(place.x, place.groundY, place.z);

  const stone = standard(0xe8eaed, 0.4, 0.12);
  const wing = standard(0xd5d8dc, 0.48, 0.1);
  const pyramid = addMesh(group, new ConeGeometry(26, 248, 4), stone, 0, 124, 0);
  pyramid.rotation.y = Math.PI / 4;
  addMesh(group, new BoxGeometry(10, 92, 18), wing, 16.5, 46, 0);
  addMesh(group, new BoxGeometry(10, 92, 18), wing, -16.5, 46, 0);
  addMesh(group, new CylinderGeometry(0.7, 1.4, 28, 8), stone, 0, 248 + 14, 0, false);

  disableDecorativeRaycast(group);
  return group;
}

function createFerryBuilding(): Group {
  const place = getFallbackSilhouette('ferry-building');
  const group = new Group();
  group.name = 'landmark-ferry-building';
  const ferryX = place.x + FERRY_BUILDING_VISUAL_OFFSET.x;
  const ferryZ = place.z + FERRY_BUILDING_VISUAL_OFFSET.z;
  group.position.set(ferryX, sampleFallbackGroundHeight(ferryX, ferryZ), ferryZ);

  const stone = standard(0xd8cbb8, 0.7, 0.04);
  const trim = standard(0xcbbba6, 0.62, 0.05);
  const clock = standard(0xf4efe4, 0.45, 0.08);
  addMesh(group, new BoxGeometry(28, 16, 196), stone, 0, 8, 0);
  addMesh(group, new BoxGeometry(30, 2.2, 200), trim, 0, 16.6, 0, false);

  const arcade = new InstancedMesh(new BoxGeometry(1.3, 9.5, 1.3), trim, 28);
  arcade.name = 'ferry-building-arcade';
  arcade.castShadow = true;
  for (let i = 0; i < 28; i += 1) {
    const z = -91 + i * (182 / 27);
    dummyPosition.set(-14.4, 5.2, z);
    dummyQuaternion.identity();
    dummyScale.set(1, 1, 1);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    arcade.setMatrixAt(i, dummyMatrix);
  }
  arcade.instanceMatrix.needsUpdate = true;
  group.add(arcade);

  addMesh(group, new BoxGeometry(16, 34, 16), stone, 0, 16 + 17, 0);
  addMesh(group, new CylinderGeometry(5.4, 5.4, 1.2, 20), clock, -8.2, 40, 0, false).rotation.z = Math.PI / 2;
  addMesh(group, new BoxGeometry(12, 7, 12), trim, 0, 16 + 34 + 3.5, 0);
  addMesh(group, new ConeGeometry(8.4, 7, 4), trim, 0, 16 + 34 + 7 + 3.5, 0).rotation.y = Math.PI / 4;

  disableDecorativeRaycast(group);
  return group;
}

function createCoitTower(): Group {
  const place = getFallbackSilhouette('coit-tower');
  const group = new Group();
  group.name = 'landmark-coit-tower';
  const coitX = place.x + COIT_TOWER_VISUAL_OFFSET.x;
  const coitZ = place.z + COIT_TOWER_VISUAL_OFFSET.z;
  group.position.set(coitX, sampleFallbackGroundHeight(coitX, coitZ), coitZ);

  const plaster = standard(0xf3f0e8, 0.46, 0.04);
  const flute = standard(0xe7e2d6, 0.5, 0.04);
  addMesh(group, new CylinderGeometry(5.4, 6.6, 52, 18), plaster, 0, 26, 0);

  const flutes = new InstancedMesh(new BoxGeometry(0.55, 50, 1.15), flute, 12);
  flutes.name = 'coit-tower-flutes';
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    dummyPosition.set(Math.cos(angle) * 6.05, 26, Math.sin(angle) * 6.05);
    dummyQuaternion.setFromAxisAngle(yAxis, -angle);
    dummyScale.set(1, 1, 1);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    flutes.setMatrixAt(i, dummyMatrix);
  }
  flutes.instanceMatrix.needsUpdate = true;
  group.add(flutes);

  addMesh(group, new CylinderGeometry(7.4, 7.4, 4.2, 18), plaster, 0, 54.2, 0);
  addMesh(group, new CylinderGeometry(5.8, 6.4, 6.5, 18), plaster, 0, 59.4, 0);
  addMesh(group, new CylinderGeometry(3.2, 5.2, 3.4, 16), plaster, 0, 64.2, 0, false);

  disableDecorativeRaycast(group);
  return group;
}

function createSutroTower(): Group {
  const place = getFallbackSilhouette('sutro-tower');
  const group = new Group();
  group.name = 'landmark-sutro-tower';
  group.position.set(place.x, place.groundY, place.z);

  const red = standard(0xc4452d, 0.55, 0.16);
  const white = standard(0xf2f0ea, 0.5, 0.12);
  const steel = standard(0xd8d4cc, 0.42, 0.28);
  const towerHeight = 156;

  const legAngles = [Math.PI / 2, Math.PI / 2 + (Math.PI * 2) / 3, Math.PI / 2 + (Math.PI * 4) / 3];
  for (const angle of legAngles) {
    for (let i = 0; i < 10; i += 1) {
      const t = i / 9;
      const radius = 18 - t * 12;
      const y = 8 + t * (towerHeight - 16);
      const color = i % 2 === 0 ? red : white;
      addMesh(
        group,
        new BoxGeometry(3.4, 16.5, 3.4),
        color,
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius,
      );
    }
  }

  for (let i = 0; i < 8; i += 1) {
    const t = i / 7;
    const y = 14 + t * (towerHeight - 28);
    const radius = 17 - t * 11;
    const band = addMesh(
      group,
      new CylinderGeometry(radius, radius, 1.6, 3),
      i % 2 === 0 ? white : red,
      0,
      y,
      0,
      false,
    );
    band.rotation.y = Math.PI / 6;
  }

  addMesh(group, new CylinderGeometry(5.4, 7.2, 10, 8), white, 0, towerHeight + 2, 0);
  for (const offset of [-4.2, 0, 4.2]) {
    addMesh(group, new CylinderGeometry(0.34, 0.46, 28, 6), steel, offset, towerHeight + 20, 0, false);
  }

  disableDecorativeRaycast(group);
  return group;
}

function createPaintedLadies(): Group {
  const place = getFallbackSilhouette('painted-ladies');
  const group = new Group();
  group.name = 'landmark-painted-ladies';
  group.position.set(place.x, place.groundY, place.z);

  const trim = standard(0xf7f1e6, 0.62, 0.04);
  for (const lady of paintedLadyOffsets()) {
    const house = new Group();
    const localGround = sampleFallbackGroundHeight(place.x, place.z + lady.z) - place.groundY;
    house.position.set(0, localGround, lady.z);
    house.rotation.y = -Math.PI / 2;
    const body = standard(lady.color, 0.7, 0.03);
    addMesh(house, new BoxGeometry(12.4, 15.5, 10.2), body, 0, 7.75, 0);
    addMesh(house, new BoxGeometry(4.2, 8.2, 2.6), body, 0, 5.6, 5.6);
    const roof = addMesh(house, new ConeGeometry(9.2, 6.4, 4), trim, 0, 18.6, 0);
    roof.rotation.y = Math.PI / 4;
    addMesh(house, new BoxGeometry(1.1, 2.4, 1.1), trim, 2.6, 13.4, -1.6, false);
    group.add(house);
  }

  disableDecorativeRaycast(group);
  return group;
}

function createEmbarcaderoPiersAndPalms(): Group {
  const group = new Group();
  group.name = 'landmark-embarcadero-piers';

  const pierMaterial = standard(0x8a8174, 0.82, 0.04);
  const pileMaterial = standard(0x5d564c, 0.88, 0.03);
  const palmTrunk = standard(0x8a6a42, 0.78, 0.02);
  const palmCrown = palmMaterial();

  const piers = embarcaderoPierStations();
  const pierMesh = new InstancedMesh(new BoxGeometry(46, 1.4, 12), pierMaterial, piers.length);
  pierMesh.name = 'embarcadero-piers';
  pierMesh.castShadow = true;
  pierMesh.receiveShadow = true;
  const pileMesh = new InstancedMesh(new CylinderGeometry(0.45, 0.55, 6, 6), pileMaterial, piers.length * 2);
  pileMesh.name = 'embarcadero-pier-piles';

  piers.forEach((station, index) => {
    dummyQuaternion.setFromAxisAngle(yAxis, station.heading);
    dummyScale.set(1, 1, 1);
    dummyPosition.set(station.x, 1.15, station.z);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    pierMesh.setMatrixAt(index, dummyMatrix);

    dummyQuaternion.identity();
    dummyPosition.set(station.x + 16, -1.4, station.z - 3.4);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    pileMesh.setMatrixAt(index * 2, dummyMatrix);
    dummyPosition.set(station.x + 16, -1.4, station.z + 3.4);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    pileMesh.setMatrixAt(index * 2 + 1, dummyMatrix);
  });
  pierMesh.instanceMatrix.needsUpdate = true;
  pileMesh.instanceMatrix.needsUpdate = true;
  group.add(pierMesh);
  group.add(pileMesh);

  const palms = embarcaderoPalmStations();
  const trunks = new InstancedMesh(new CylinderGeometry(0.28, 0.42, 8.4, 6), palmTrunk, palms.length);
  const crowns = new InstancedMesh(palmCrownGeometry(), palmCrown, palms.length);
  trunks.name = 'embarcadero-palm-trunks';
  crowns.name = 'embarcadero-palm-crowns';
  palms.forEach((station, index) => {
    const ground = sampleFallbackGroundHeight(station.x, station.z);
    dummyQuaternion.identity();
    dummyScale.set(1, 1, 1);
    dummyPosition.set(station.x, ground + 4.2, station.z);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    trunks.setMatrixAt(index, dummyMatrix);
    dummyPosition.set(station.x, ground + 8.32, station.z);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    crowns.setMatrixAt(index, dummyMatrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  group.add(trunks);
  group.add(crowns);

  disableDecorativeRaycast(group);
  return group;
}

function createGoldenGateParkTrees(): Group {
  const group = new Group();
  group.name = 'landmark-golden-gate-park-trees';

  const stations = goldenGateParkTreeStations();
  const trunks = new InstancedMesh(
    new CylinderGeometry(0.32, 0.48, 5.4, 5),
    standard(0x6b4e32, 0.86, 0.02),
    stations.length,
  );
  const crowns = new InstancedMesh(
    new SphereGeometry(3.1, 7, 6),
    standard(0x3d6b38, 0.78, 0.02),
    stations.length,
  );
  trunks.name = 'ggp-tree-trunks';
  crowns.name = 'ggp-tree-crowns';
  trunks.castShadow = true;
  crowns.castShadow = true;

  stations.forEach((station, index) => {
    const ground = sampleFallbackGroundHeight(station.x, station.z);
    dummyQuaternion.identity();
    dummyScale.set(station.scale, station.scale, station.scale);
    dummyPosition.set(station.x, ground + 2.7 * station.scale, station.z);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    trunks.setMatrixAt(index, dummyMatrix);
    dummyPosition.set(station.x, ground + 6.6 * station.scale, station.z);
    dummyMatrix.compose(dummyPosition, dummyQuaternion, dummyScale);
    crowns.setMatrixAt(index, dummyMatrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  group.add(trunks);
  group.add(crowns);

  disableDecorativeRaycast(group);
  return group;
}

export function createFallbackSilhouettes(): Group {
  const group = new Group();
  group.name = 'fallback-silhouettes';
  group.add(createSalesforceTower());
  group.add(createTransamericaPyramid());
  group.add(createFerryBuilding());
  group.add(createCoitTower());
  group.add(createSutroTower());
  group.add(createPaintedLadies());
  group.add(createEmbarcaderoPiersAndPalms());
  group.add(createGoldenGateParkTrees());
  disableDecorativeRaycast(group);
  return group;
}
