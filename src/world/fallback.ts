import { createTraffic } from './traffic';
import { createStreetscape } from './streetscape';
import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Sphere,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { FALLBACK_WORLD_SEGMENTS, FALLBACK_WORLD_SIZE } from './constants';
import { createNamedRoadCorridors } from './fallbackRoadMeshes';
import { createFallbackSilhouettes, disableDecorativeRaycast } from './fallbackSilhouettes';
import {
  GOLDEN_GATE_DECK_HEIGHT,
  GOLDEN_GATE_DECK_THICKNESS,
  GOLDEN_GATE_DECK_WIDTH,
  GOLDEN_GATE_DECK_SOUTH,
  GOLDEN_GATE_NORTH,
  GOLDEN_GATE_NORTH_TOWER,
  GOLDEN_GATE_SOUTH_TOWER,
  GOLDEN_GATE_TOWER_HEIGHT,
  fallbackSurfaceColor,
  goldenGateSpanHeading,
  goldenGateSpanLength,
  oceanX,
  sampleFallbackGroundHeight,
  shorelineX,
} from './fallbackTerrain';
import { geodeticToEnu } from './coordinates';
import { LANDMARKS, landmarkEnu } from './landmarks';

export interface FallbackWorld {
  group: Group;
  ground: Group;
  update(seconds: number): void;
  dispose(): void;
}

const INTERNATIONAL_ORANGE = 0xc7462c;

function createGroundTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  ctx.fillStyle = '#8b9078';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1600; i += 1) {
    const shade = 100 + Math.floor(Math.random() * 50);
    ctx.fillStyle = `rgba(${shade}, ${shade + 8}, ${shade - 16}, 0.28)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1900, 1900);
  texture.anisotropy = 4;
  return texture;
}

function createGroundMesh(): Group {
  const geometry = new PlaneGeometry(
    FALLBACK_WORLD_SIZE,
    FALLBACK_WORLD_SIZE,
    FALLBACK_WORLD_SEGMENTS,
    FALLBACK_WORLD_SEGMENTS,
  );
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  if (!positions) {
    throw new Error('Fallback terrain is missing position data.');
  }

  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    positions.setY(i, sampleFallbackGroundHeight(x, z));
    const color = fallbackSurfaceColor(x, z);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  positions.needsUpdate = true;
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const texture = createGroundTexture();
  const material = new MeshStandardMaterial({
    map: texture,
    vertexColors: true,
    color: new Color(0xffffff),
    roughness: 0.92,
    metalness: 0.02,
  });
  const ground = new Group();
  ground.name = 'fallback-ground';

  // Keep the original grid, UVs and globally computed normals intact. Each
  // draw gets a local bounding volume so Three can skip offscreen terrain.
  // The shared attributes avoid duplicating data along chunk boundaries.
  const segments = FALLBACK_WORLD_SEGMENTS;
  const chunkSize = 40;
  const stride = segments + 1;
  const sourceIndex = geometry.getIndex()!;
  const vertex = new Vector3();
  for (let row = 0; row < segments; row += chunkSize) {
    for (let col = 0; col < segments; col += chunkSize) {
      const endRow = Math.min(row + chunkSize, segments);
      const endCol = Math.min(col + chunkSize, segments);
      const chunk = new BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) {
        chunk.setAttribute(name, attribute);
      }
      const indices: number[] = [];
      const bounds = new Box3();
      for (let y = row; y <= endRow; y++) {
        for (let x = col; x <= endCol; x++) {
          bounds.expandByPoint(vertex.fromBufferAttribute(positions, y * stride + x));
          if (y === endRow || x === endCol) continue;
          const indexOffset = (y * segments + x) * 6;
          for (let i = 0; i < 6; i++) indices.push(sourceIndex.getX(indexOffset + i));
        }
      }
      chunk.setIndex(indices);
      chunk.boundingBox = bounds;
      chunk.boundingSphere = bounds.getBoundingSphere(new Sphere());
      const mesh = new Mesh(chunk, material);
      mesh.receiveShadow = true;
      ground.add(mesh);
    }
  }
  return ground;
}

function createWaterMesh(name: string, width: number, depth: number, x: number, z: number): Mesh {
  const water = new Mesh(
    new PlaneGeometry(width, depth),
    new MeshLambertMaterial({
      color: 0x2b6f8a,
      transparent: true,
      opacity: 0.84,
      side: DoubleSide,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(x, 0.18, z);
  water.name = name;
  water.receiveShadow = true;
  disableDecorativeRaycast(water);
  return water;
}

function addTower(group: Group, x: number, z: number, heading: number): void {
  const tower = new Group();
  tower.position.set(x, 0, z);
  tower.rotation.y = heading;

  const material = new MeshStandardMaterial({
    color: INTERNATIONAL_ORANGE,
    roughness: 0.62,
    metalness: 0.12,
  });

  for (const side of [-1, 1]) {
    const leg = new Mesh(new BoxGeometry(8.5, GOLDEN_GATE_TOWER_HEIGHT, 11), material);
    leg.position.set(side * 12.5, GOLDEN_GATE_TOWER_HEIGHT / 2, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    tower.add(leg);
  }

  for (const y of [78, 128, 178, 214]) {
    const beam = new Mesh(new BoxGeometry(34, 6.5, 8), material);
    beam.position.set(0, y, 0);
    beam.castShadow = true;
    tower.add(beam);
  }

  disableDecorativeRaycast(tower);
  group.add(tower);
}

function cablePoint(along: number, lateral: number): Vector3 {
  const south = GOLDEN_GATE_SOUTH_TOWER;
  const north = GOLDEN_GATE_NORTH_TOWER;
  const dx = north.x - south.x;
  const dz = north.z - south.z;
  const length = Math.hypot(dx, dz) || 1;
  const ux = dx / length;
  const uz = dz / length;
  const t = along / length;
  const sag = 148 * 4 * t * (1 - t);
  const y = GOLDEN_GATE_TOWER_HEIGHT - 8 - sag;
  return new Vector3(
    south.x + ux * along + -uz * lateral,
    Math.max(GOLDEN_GATE_DECK_HEIGHT + 4.5, y),
    south.z + uz * along + ux * lateral,
  );
}

function addCable(group: Group, lateral: number): void {
  const south = GOLDEN_GATE_SOUTH_TOWER;
  const north = GOLDEN_GATE_NORTH_TOWER;
  const length = Math.hypot(north.x - south.x, north.z - south.z);
  const points: Vector3[] = [];
  for (let i = 0; i <= 24; i += 1) {
    points.push(cablePoint((i / 24) * length, lateral));
  }
  const curve = new CatmullRomCurve3(points);
  const cable = new Mesh(
    new TubeGeometry(curve, 48, 0.85, 6, false),
    new MeshStandardMaterial({ color: INTERNATIONAL_ORANGE, roughness: 0.5, metalness: 0.18 }),
  );
  cable.castShadow = true;
  disableDecorativeRaycast(cable);
  group.add(cable);

  const hangerMaterial = new MeshStandardMaterial({ color: 0xb8432c, roughness: 0.55 });
  for (let i = 1; i < 18; i += 1) {
    const point = cablePoint((i / 18) * length, lateral);
    const height = Math.max(2, point.y - GOLDEN_GATE_DECK_HEIGHT);
    const hanger = new Mesh(new CylinderGeometry(0.12, 0.12, height, 5), hangerMaterial);
    hanger.position.set(point.x, GOLDEN_GATE_DECK_HEIGHT + height / 2, point.z);
    disableDecorativeRaycast(hanger);
    group.add(hanger);
  }
}

function createGoldenGateBridge(): Group {
  const bridge = new Group();
  bridge.name = 'golden-gate-bridge';

  const heading = goldenGateSpanHeading();
  const deckLength = goldenGateSpanLength();
  const deck = new Mesh(
    new BoxGeometry(GOLDEN_GATE_DECK_WIDTH, GOLDEN_GATE_DECK_THICKNESS, deckLength + 16),
    new MeshStandardMaterial({ color: INTERNATIONAL_ORANGE, roughness: 0.62, metalness: 0.1 }),
  );
  deck.position.set(
    (GOLDEN_GATE_DECK_SOUTH.x + GOLDEN_GATE_NORTH.x) / 2,
    GOLDEN_GATE_DECK_HEIGHT - GOLDEN_GATE_DECK_THICKNESS / 2,
    (GOLDEN_GATE_DECK_SOUTH.z + GOLDEN_GATE_NORTH.z) / 2,
  );
  deck.rotation.y = heading;
  deck.name = 'golden-gate-deck';
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridge.add(deck);

  const roadway = new Mesh(
    new BoxGeometry(GOLDEN_GATE_DECK_WIDTH - 4.5, 0.18, deckLength + 12),
    new MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.9 }),
  );
  roadway.position.copy(deck.position);
  roadway.position.y = GOLDEN_GATE_DECK_HEIGHT - 0.09;
  roadway.rotation.y = heading;
  roadway.name = 'golden-gate-roadway';
  roadway.receiveShadow = true;
  disableDecorativeRaycast(roadway);
  bridge.add(roadway);

  const railMaterial = new MeshStandardMaterial({ color: INTERNATIONAL_ORANGE, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const rail = new Mesh(
      new BoxGeometry(0.45, 1.35, deckLength + 16),
      railMaterial,
    );
    rail.position.copy(deck.position);
    rail.position.y = GOLDEN_GATE_DECK_HEIGHT + 0.7;
    rail.rotation.y = heading;
    const offset = side * (GOLDEN_GATE_DECK_WIDTH / 2 - 0.4);
    rail.position.x += Math.cos(heading) * offset;
    rail.position.z -= Math.sin(heading) * offset;
    disableDecorativeRaycast(rail);
    bridge.add(rail);
  }

  addTower(bridge, GOLDEN_GATE_SOUTH_TOWER.x, GOLDEN_GATE_SOUTH_TOWER.z, heading);
  addTower(bridge, GOLDEN_GATE_NORTH_TOWER.x, GOLDEN_GATE_NORTH_TOWER.z, heading);
  addCable(bridge, -11.5);
  addCable(bridge, 11.5);

  return bridge;
}

function appendRoadQuad(
  positions: number[],
  indices: number[],
  ax: number,
  az: number,
  bx: number,
  bz: number,
  width: number,
): void {
  const dx = bx - ax;
  const dz = bz - az;
  const length = Math.hypot(dx, dz) || 1;
  const ox = (-dz / length) * (width / 2);
  const oz = (dx / length) * (width / 2);
  const corners: Array<[number, number]> = [
    [ax + ox, az + oz],
    [ax - ox, az - oz],
    [bx - ox, bz - oz],
    [bx + ox, bz + oz],
  ];
  const base = positions.length / 3;
  for (const [x, z] of corners) {
    positions.push(x, sampleFallbackGroundHeight(x, z) + 0.035, z);
  }
  indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
}

function addRoadPolyline(
  positions: number[],
  indices: number[],
  points: Array<[number, number]>,
  width: number,
): void {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    appendRoadQuad(positions, indices, a[0], a[1], b[0], b[1], width);
  }
}

function sampleLine(x0: number, z0: number, x1: number, z1: number, step: number): Array<[number, number]> {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const count = Math.max(1, Math.ceil(length / step));
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    points.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
  }
  return points;
}

function createRoadNetwork(): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let x = -1800; x >= -10200; x -= 110) {
    addRoadPolyline(positions, indices, sampleLine(x, -6200, x, 1800, 28), 9);
  }
  for (let z = -6200; z <= 1800; z += 110) {
    addRoadPolyline(positions, indices, sampleLine(-1800, z, -10200, z, 28), 9);
  }

  for (let x = -4200; x <= 180; x += 96) {
    addRoadPolyline(positions, indices, sampleLine(x, -5200, x, 1600, 28), 10);
  }
  for (let z = -5200; z <= 1600; z += 96) {
    addRoadPolyline(positions, indices, sampleLine(-4200, z, 180, z, 28), 10);
  }

  const jfkStart = [-6200, -2500] as [number, number];
  const jfkEnd = [-9800, -3100] as [number, number];
  addRoadPolyline(positions, indices, sampleLine(jfkStart[0], jfkStart[1], jfkEnd[0], jfkEnd[1], 24), 16);

  const crissyStart = [-5600, 900] as [number, number];
  const crissyEnd = [-7600, 1500] as [number, number];
  addRoadPolyline(positions, indices, sampleLine(crissyStart[0], crissyStart[1], crissyEnd[0], crissyEnd[1], 24), 12);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const roads = new Mesh(
    geometry,
    new MeshStandardMaterial({
      color: 0x3d4146,
      roughness: 0.9,
      metalness: 0.02,
      side: DoubleSide,
    }),
  );
  roads.name = 'fallback-roads';
  roads.receiveShadow = true;
  roads.frustumCulled = false;
  disableDecorativeRaycast(roads);
  return roads;
}

function addSkyline(group: Group): void {
  const towers: Array<{ lat: number; lon: number; w: number; d: number; h: number; color: number }> = [
    { lat: 37.7926, lon: -122.3969, w: 32, d: 26, h: 180, color: 0x7f8d99 },
    { lat: 37.7906, lon: -122.399, w: 24, d: 30, h: 150, color: 0x9aa7b2 },
    { lat: 37.7944, lon: -122.3996, w: 22, d: 22, h: 128, color: 0xb7c0c6 },
    { lat: 37.7884, lon: -122.4012, w: 26, d: 20, h: 112, color: 0x6f7d88 },
    { lat: 37.7918, lon: -122.3939, w: 20, d: 24, h: 96, color: 0xa8b3bb },
    { lat: 37.7872, lon: -122.4048, w: 30, d: 22, h: 88, color: 0x8b7768 },
    { lat: 37.7934, lon: -122.3962, w: 18, d: 18, h: 74, color: 0xc5b7a6 },
    { lat: 37.7911, lon: -122.3954, w: 16, d: 20, h: 62, color: 0xb7a090 },
    { lat: 37.7892, lon: -122.4004, w: 20, d: 16, h: 70, color: 0x9aa3a8 },
    { lat: 37.7948, lon: -122.3988, w: 18, d: 18, h: 54, color: 0xd0c2b2 },
    { lat: 37.7942, lon: -122.3924, w: 18, d: 14, h: 22, color: 0xb9a898 },
    { lat: 37.7966, lon: -122.3944, w: 16, d: 18, h: 34, color: 0xd5c6b4 },
  ];

  for (const tower of towers) {
    const point = geodeticToEnu(tower.lat, tower.lon, 0);
    const mesh = new Mesh(
      new BoxGeometry(tower.w, tower.h, tower.d),
      new MeshStandardMaterial({ color: tower.color, roughness: 0.55, metalness: 0.18 }),
    );
    mesh.position.set(point.x, sampleFallbackGroundHeight(point.x, point.z) + tower.h / 2, point.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    disableDecorativeRaycast(mesh);
    group.add(mesh);
  }
}

function addNeighborhoodBlocks(group: Group): void {
  const clusters: Array<{ lat: number; lon: number; color: number }> = [
    { lat: 37.7642, lon: -122.4269, color: 0xc4a484 },
    { lat: 37.8005, lon: -122.4368, color: 0xc9b7a4 },
    { lat: 37.7599, lon: -122.4148, color: 0xb08978 },
    { lat: 37.7699, lon: -122.4469, color: 0xbfae9a },
  ];

  for (const cluster of clusters) {
    const origin = geodeticToEnu(cluster.lat, cluster.lon, 0);
    for (let i = 0; i < 10; i += 1) {
      const x = origin.x + ((i % 5) - 2) * 46;
      const z = origin.z + (Math.floor(i / 5) - 0.5) * 52;
      const height = 10 + (i % 4) * 3.5;
      const block = new Mesh(
        new BoxGeometry(18, height, 16),
        new MeshStandardMaterial({ color: cluster.color, roughness: 0.78 }),
      );
      block.position.set(x, sampleFallbackGroundHeight(x, z) + height / 2, z);
      block.castShadow = true;
      block.receiveShadow = true;
      disableDecorativeRaycast(block);
      group.add(block);
    }
  }
}

export function createFallbackWorld(): FallbackWorld {
  const group = new Group();
  group.name = 'fallback-world';

  const ground = createGroundMesh();
  group.add(ground);
  group.add(createRoadNetwork());
  group.add(createNamedRoadCorridors());
  group.add(createStreetscape());
  const traffic = createTraffic();
  group.add(traffic.group);

  const bayX = shorelineX(0) + FALLBACK_WORLD_SIZE * 0.22;
  group.add(createWaterMesh('fallback-bay', FALLBACK_WORLD_SIZE * 0.48, FALLBACK_WORLD_SIZE, bayX, 0));

  const pacificX = oceanX(0) - 2300;
  group.add(
    createWaterMesh('fallback-pacific', 4600, FALLBACK_WORLD_SIZE * 0.72, pacificX, -800),
  );

  group.add(createWaterMesh('fallback-strait', 3600, 2100, -7600, 3400));

  group.add(createGoldenGateBridge());
  addSkyline(group);
  addNeighborhoodBlocks(group);
  group.add(createFallbackSilhouettes());

  for (const landmark of LANDMARKS) {
    const point = landmarkEnu(landmark);
    const marker = new Group();
    const markerX = point.x + 28;
    const markerZ = point.z - 22;
    marker.position.set(markerX, sampleFallbackGroundHeight(markerX, markerZ), markerZ);

    const pole = new Mesh(
      new CylinderGeometry(0.12, 0.16, 5.2, 10),
      new MeshStandardMaterial({ color: 0xf4c15d, roughness: 0.45 }),
    );
    pole.position.y = 2.6;
    pole.castShadow = true;
    marker.add(pole);

    const cap = new Mesh(
      new SphereGeometry(0.38, 16, 12),
      new MeshStandardMaterial({ color: 0xf07a3a, roughness: 0.35 }),
    );
    cap.position.y = 5.4;
    marker.add(cap);
    disableDecorativeRaycast(marker);
    group.add(marker);
  }

  return {
    group,
    ground,
    update: traffic.update,
    dispose() {
      const materials = new Set<MeshStandardMaterial>();
      group.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose();
          const material = object.material;
          for (const entry of Array.isArray(material) ? material : [material]) {
            materials.add(entry as MeshStandardMaterial);
          }
        }
      });
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
    },
  };
}
