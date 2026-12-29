import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Object3D,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { waterfrontCenter } from './fallbackRoads';
import { sampleFallbackGroundHeight } from './fallbackTerrain';

// Background traffic stays in the four motor lanes, clear of the green lanes.
// Each lane uses a fixed speed, so cars keep their spacing without overtaking.
const lanes = [
  { x: 2.24, speed: 12.4, offset: 36 },
  { x: 6.56, speed: 9.2, offset: 12 },
  { x: -2.24, speed: -12.1, offset: 48 },
  { x: -6.56, speed: -9.7, offset: 30 },
];
const perLane = 24;
const spacing = 96;
const paint = [0x9b3028, 0xdce3e7, 0x25344b, 0x728795, 0x363636, 0xe8e5da, 0xe7ae37];

export function trafficPose(index: number, time: number) {
  const lane = lanes[Math.floor(index / perLane)]!;
  const length = perLane * spacing;
  const distance = (index % perLane) * spacing + lane.speed * time + lane.offset;
  const z = ((((distance + length / 2) % length) + length) % length) - length / 2;
  const x = waterfrontCenter(z) + lane.x;
  const heading = Math.atan((waterfrontCenter(z + 1) - waterfrontCenter(z - 1)) / 2);
  return { x, z, heading: lane.speed > 0 ? heading : heading + Math.PI };
}

// Bake the pieces into two instanced draws shared by every sedan: painted
// body panels and a fixed-color assembly for lights, tires, rims and windows.
function carGeometry() {
  const body: BufferGeometry[] = [],
    details: BufferGeometry[] = [];
  function part(g: BufferGeometry, x: number, y: number, z: number, color?: number) {
    g.translate(x, y, z);
    if (color === undefined) {
      body.push(g);
      return;
    }
    const shade = new Color(color);
    const count = g.getAttribute('position').count;
    const values = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) shade.toArray(values, i * 3);
    g.setAttribute('color', new Float32BufferAttribute(values, 3));
    details.push(g);
  }
  part(new BoxGeometry(1.84, 0.55, 4.55), 0, 0.56, 0);
  part(new BoxGeometry(1.74, 0.17, 4.26), 0, 0.88, 0);
  part(new BoxGeometry(1.48, 0.085, 1.89), 0, 1.43, -0.15);
  const windows = new BoxGeometry(1.71, 0.51, 2.88);
  const positions = windows.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) > 0) {
      positions.setX(i, positions.getX(i) * 0.85);
      positions.setZ(i, positions.getZ(i) * 0.65);
    }
  }
  windows.computeVertexNormals();
  part(windows, 0, 1.18, -0.15, 0x253340);
  part(new BoxGeometry(1.82, 0.14, 4.62), 0, 0.32, 0, 0x1e2123);
  part(new BoxGeometry(0.85, 0.24, 0.06), 0, 0.6, 2.28, 0x171b21);
  part(new BoxGeometry(0.42, 0.18, 0.055), 0, 0.56, -2.28, 0xe5e3cf);
  for (const side of [-1, 1]) {
    part(new BoxGeometry(0.42, 0.15, 0.07), side * 0.65, 0.75, -2.28, 0xff3020);
    part(new BoxGeometry(0.47, 0.13, 0.07), side * 0.64, 0.76, 2.28, 0xfff6cd);
    part(new BoxGeometry(0.2, 0.11, 0.19), side * 0.95, 1.02, 0.95);
    part(new BoxGeometry(0.055, 0.52, 0.11).rotateZ(side * 0.22), side * 0.8, 1.18, -0.28, 0x111519);
    for (const end of [-1, 1]) {
      part(
        new CylinderGeometry(0.34, 0.34, 0.24, 14).rotateZ(Math.PI / 2),
        side * 0.85,
        0.34,
        end * 1.44,
        0x17191c,
      );
      part(
        new CylinderGeometry(0.21, 0.21, 0.25, 12).rotateZ(Math.PI / 2),
        side * 0.85,
        0.34,
        end * 1.44,
        0xa1a5a7,
      );
    }
  }
  return [mergeGeometries(body), mergeGeometries(details)] as const;
}

export function createTraffic() {
  const group = new Group();
  group.name = 'waterfront-traffic';
  const count = lanes.length * perLane;
  const [panels, trim] = carGeometry();
  const cars = new InstancedMesh(
    panels,
    new MeshStandardMaterial({ roughness: 0.32, metalness: 0.22 }),
    count,
  );
  const details = new InstancedMesh(
    trim,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }),
    count,
  );
  group.add(cars, details);
  for (const mesh of [cars, details]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
  }
  const transform = new Object3D();
  for (let i = 0; i < count; i++) cars.setColorAt(i, new Color(paint[(i * 17) % paint.length]!));
  function update(seconds: number) {
    for (let i = 0; i < count; i++) {
      const { x, z, heading } = trafficPose(i, seconds);
      transform.position.set(x, sampleFallbackGroundHeight(x, z) + 0.07, z);
      transform.rotation.y = heading;
      transform.scale.set(1, i % 3 === 0 ? 1.13 : 1, i % 3 === 0 ? 1.06 : 1);
      transform.updateMatrix();
      cars.setMatrixAt(i, transform.matrix);
      details.setMatrixAt(i, transform.matrix);
    }
    cars.instanceMatrix.needsUpdate = details.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { group, update };
}
