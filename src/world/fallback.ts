import {
  CanvasTexture,
  Color,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  GridHelper,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
} from 'three';
import { FALLBACK_WORLD_SEGMENTS, FALLBACK_WORLD_SIZE } from './constants';
import { sampleFallbackHeight } from './fallbackTerrain';
import { geodeticToEnu } from './coordinates';
import { LANDMARKS, landmarkEnu } from './landmarks';

export interface FallbackWorld {
  group: Group;
  ground: Mesh;
  dispose(): void;
}

function createGroundTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to create fallback ground texture.');
  }

  ctx.fillStyle = '#6f7d62';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1400; i += 1) {
    const shade = 90 + Math.floor(Math.random() * 50);
    ctx.fillStyle = `rgba(${shade}, ${shade + 12}, ${shade - 18}, 0.35)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(48, 48);
  texture.anisotropy = 4;
  return texture;
}

export function createFallbackWorld(): FallbackWorld {
  const group = new Group();
  group.name = 'fallback-world';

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

  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    positions.setY(i, sampleFallbackHeight(x, z));
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  const ground = new Mesh(
    geometry,
    new MeshStandardMaterial({
      map: createGroundTexture(),
      color: new Color(0xc5d0b8),
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  ground.receiveShadow = true;
  ground.name = 'fallback-ground';
  group.add(ground);

  const water = new Mesh(
    new PlaneGeometry(FALLBACK_WORLD_SIZE * 0.55, FALLBACK_WORLD_SIZE),
    new MeshLambertMaterial({
      color: 0x2b6f8a,
      transparent: true,
      opacity: 0.82,
      side: DoubleSide,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(FALLBACK_WORLD_SIZE * 0.28, 0.2, 0);
  water.name = 'fallback-water';
  water.raycast = () => {};
  group.add(water);

  const south = geodeticToEnu(37.8086, -122.4756, 0);
  const north = geodeticToEnu(37.8324, -122.4795, 0);
  const deckLength = Math.hypot(north.x - south.x, north.z - south.z);
  const deck = new Mesh(
    new BoxGeometry(18, 1.2, deckLength),
    new MeshStandardMaterial({ color: 0xc4502a, roughness: 0.7 }),
  );
  deck.position.set((south.x + north.x) / 2, 66.4, (south.z + north.z) / 2);
  deck.rotation.y = Math.atan2(north.x - south.x, north.z - south.z);
  deck.name = 'golden-gate-deck';
  group.add(deck);

  const grid = new GridHelper(FALLBACK_WORLD_SIZE, 90, 0xd9c48a, 0x8aa0ad);
  grid.position.y = 0.35;
  const gridMaterial = grid.material;
  if (!Array.isArray(gridMaterial)) {
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.45;
  }
  grid.raycast = () => {};
  group.add(grid);

  for (const landmark of LANDMARKS) {
    const point = landmarkEnu(landmark);
    const marker = new Group();
    // Offset markers so the spawn pose and chase camera stay clear of the pole.
    const markerX = point.x + 10;
    const markerZ = point.z + 10;
    marker.position.set(markerX, sampleFallbackHeight(markerX, markerZ), markerZ);

    const pole = new Mesh(
      new CylinderGeometry(0.18, 0.22, 7.5, 10),
      new MeshStandardMaterial({ color: 0xf4c15d, roughness: 0.45 }),
    );
    pole.position.y = 3.75;
    marker.add(pole);

    const cap = new Mesh(
      new SphereGeometry(0.55, 16, 12),
      new MeshStandardMaterial({ color: 0xf07a3a, roughness: 0.35 }),
    );
    cap.position.y = 7.8;
    marker.add(cap);
    marker.traverse((object) => {
      object.raycast = () => {};
    });
    group.add(marker);
  }

  return {
    group,
    ground,
    dispose() {
      group.traverse((object) => {
        if (object instanceof Mesh) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) {
            material.forEach((entry) => entry.dispose());
          } else {
            material.dispose();
          }
        }
      });
    },
  };
}
