import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  type Material,
} from 'three';
import {
  sampleFallbackGroundHeight as ground,
  goldenGateSpanHeading,
  goldenGateSpanLength,
  GOLDEN_GATE_DECK_SOUTH as south,
  GOLDEN_GATE_DECK_HEIGHT,
} from './fallbackTerrain';
import { waterfrontCenter as avenue } from './fallbackRoads';
import { facade, seededRandom } from './streetTextures';

type Block = [x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw?: number];

// Batch the repeated architecture and street furniture by material. Geometry is
// local to the visual fallback, so it never participates in terrain probes.
function batch(parent: Group, name: string, blocks: Block[], material: Material) {
  const mesh = new InstancedMesh(new BoxGeometry(), material, blocks.length);
  const transform = new Object3D();
  mesh.name = name;
  blocks.forEach(([x, y, z, w, h, d, color, yaw = 0], i) => {
    transform.position.set(x, y, z);
    transform.rotation.y = yaw;
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    mesh.setColorAt(i, new Color(color));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
}

export function createStreetscape() {
  const city = new Group();
  city.name = 'waterfront-streetscape';
  const random = seededRandom(873);
  const stone: Block[] = [],
    glass: Block[] = [],
    trim: Block[] = [],
    lamps: Block[] = [];
  const colors = [0xd3b699, 0xfff3d3, 0xc1d6db, 0xf9ede7, 0xc59585, 0xfefefe];
  const steel = 0x35424a;
  const yaw = (z: number) => Math.atan((avenue(z + 1) - avenue(z - 1)) / 2);

  // Low masonry frontage and a stepped second row of office towers.
  for (let row = 0; row < 4; row++) {
    for (let z = -790; z < 1250; z += 32) {
      if (Math.abs(z % 128) < 24 || (z < 0 && Math.abs(z + row * 85 + 40) < 45)) continue;
      const x = avenue(z) - 31 - row * 76;
      const angle = yaw(z);
      const base = ground(x, z) - 1;
      const levels = 1 + Math.floor(random() * (row === 0 ? 2 : 3 + row * 2));
      const isGlass = row > 0 && random() > 0.4;
      const color = colors[Math.floor(random() * colors.length)]!;
      const width = row === 0 ? 24 : 30;
      for (let i = 0; i < levels; i++) {
        (isGlass ? glass : stone).push([
          x,
          base + 8 + 16 * i,
          z,
          width,
          16,
          30,
          isGlass ? 0xc3d5e1 : color,
          angle,
        ]);
        if (!isGlass) trim.push([x, base + 16 + 16 * i, z, width + 0.6, 0.45, 30.4, 0xd5cebd, angle]);
      }
      trim.push([x, base + levels * 16 + 1.6, z, 9, 3.2, 12, steel, angle]);
      if (!row) {
        const awning = random() > 0.5 ? 0x214b46 : 0x9c493a;
        trim.push([x + 12, base + 5.6, z - 1, 3.5, 0.55, 27, awning, angle]);
        for (let i = -2; i <= 2; i++) {
          trim.push([
            x + 12 + i * 5 * Math.sin(angle),
            base + 2.7,
            z - 1 + i * 5,
            0.65,
            5.4,
            0.65,
            0xdad0c3,
            angle,
          ]);
        }
      }
    }
  }

  // Windows behind the Ferry Building colonnade, including stone sills.
  const ferryY = ground(52, 78);
  for (let i = 0; i < 27; i++) {
    const z = 78 - 91 + ((i + 0.5) * 182) / 27;
    trim.push([37.94, ferryY + 4.8, z, 0.15, 8.8, 5.4, 0x2b414c]);
    trim.push([37.78, ferryY + 5, z, 0.19, 9, 0.16, 0xb8ab96]);
    trim.push([37.77, ferryY + 6.4, z, 0.2, 0.2, 5.45, 0xb8ab96]);
    trim.push([37.9, ferryY + 12.6, z, 0.25, 3.5, 4.1, 0x435567]);
    trim.push([37.65, ferryY + 10.8, z, 0.7, 0.32, 5.1, 0xb6a897]);
  }
  for (let z = -1200; z < 1460; z += 6) {
    for (const side of [-1, 1]) {
      const x = avenue(z) + side * 14;
      const y = ground(x, z);
      trim.push([x, y - 0.1, z, 6, 0.58, 5.99, 0xbcb7ae, yaw(z)]);
      trim.push([x - side * 2.85, y + 0.13, z, 0.35, 0.26, 6.02, 0xe0d9c9, yaw(z)]);
    }
  }
  function lamp(x: number, y: number, z: number, side: number, angle: number) {
    trim.push([x, y + 4.4, z, 0.15, 8.8, 0.15, steel]);
    trim.push([x, y + 0.55, z, 0.34, 1.1, 0.34, steel]);
    trim.push([x - side * 1.2, y + 8.75, z, 2.55, 0.12, 0.14, steel, angle]);
    trim.push([x - side * 2.5, y + 8.74, z, 1.12, 0.18, 0.44, steel, angle]);
    lamps.push([x - side * 2.5, y + 8.62, z, 1.04, 0.08, 0.4, 0xffefc3, angle]);
  }
  for (let z = -1180; z < 1450; z += 36) {
    for (const side of [-1, 1]) {
      const x = avenue(z) + side * 11.8;
      lamp(x, ground(x, z), z, side, yaw(z));
    }
  }
  // Crossings and signal heads mark the larger gaps between blocks.
  const signals: Block[] = [];
  for (let z = -1000; z < 1200; z += 128) {
    const a = yaw(z);
    for (let i = -9; i <= 9; i++) {
      const x = avenue(z) + i * 1.08;
      const along = z - i * 1.08 * Math.sin(a);
      trim.push([x, ground(x, along) + 0.081, along, 0.5, 0.012, 3.3, 0xe2decf, a]);
    }
    for (const side of [-1, 1]) {
      const x = avenue(z) + side * 11.6;
      const y = ground(x, z);
      trim.push([x, y + 2.95, z, 0.18, 5.9, 0.18, steel]);
      trim.push([x - side * 3.1, y + 5.9, z, 6.4, 0.12, 0.12, steel, a]);
      trim.push([x - side * 6, y + 5.1, z, 0.59, 1.46, 0.47, 0x1b1d22, a]);
      signals.push([x - side * 6, y + 4.68, z, 0.31, 0.31, 0.53, 0x36ffb0, a]);
    }
  }
  batch(
    city,
    'crossing-signals',
    signals,
    new MeshStandardMaterial({ emissive: 0x11d68a, emissiveIntensity: 1.5 }),
  );
  const angle = goldenGateSpanHeading();
  for (let t = 8; t < goldenGateSpanLength(); t += 32) {
    for (const side of [-1, 1]) {
      const x = south.x + Math.sin(angle) * t + side * 10.4 * Math.cos(angle);
      const z = south.z + Math.cos(angle) * t - side * 10.4 * Math.sin(angle);
      lamp(x, GOLDEN_GATE_DECK_HEIGHT, z, side, angle);
    }
  }
  batch(city, 'masonry-frontages', stone, new MeshStandardMaterial({ map: facade(false) }));
  batch(city, 'office-frontages', glass, new MeshStandardMaterial({ map: facade(true), roughness: 0.36 }));
  batch(city, 'street-furniture', trim, new MeshStandardMaterial());
  batch(
    city,
    'street-light-panels',
    lamps,
    new MeshStandardMaterial({ emissive: 0xffcf8c, emissiveIntensity: 2 }),
  );
  city.traverse((child) => {
    child.raycast = () => {};
  });
  return city;
}

// Folded, tapering palm blades with alternating heights and natural droop.
export function palmCrownGeometry() {
  const positions: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39996;
    const reach = 3.85 - i * 0.094;
    const base = positions.length / 3;
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      const radius = 0.04 + reach * t;
      const height = 3 * t - (5.1 - i * 0.21) * t * t;
      for (const side of [-1, 0, 1]) {
        const w = side * (0.02 + 0.43 * Math.sin(Math.PI * t));
        positions.push(
          radius * Math.cos(a) - w * Math.sin(a),
          height - Math.abs(w) * 0.65,
          radius * Math.sin(a) + w * Math.cos(a),
        );
      }
      if (j > 0)
        for (let k = 0; k < 2; k++) {
          const n = base + (j - 1) * 3 + k;
          indices.push(n, n + 1, n + 3, n + 1, n + 4, n + 3);
        }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export const palmMaterial = () => new MeshStandardMaterial({ color: 0x526b31, side: DoubleSide });
