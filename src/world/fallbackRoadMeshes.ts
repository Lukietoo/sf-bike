import { asphalt } from './streetTextures';
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { ROAD_CORRIDORS, type RoadCorridor } from './fallbackRoads';
import { GOLDEN_GATE_DECK_HEIGHT, sampleFallbackGroundHeight } from './fallbackTerrain';
import { disableDecorativeRaycast } from './fallbackSilhouettes';

function appendRoadQuad(
  positions: number[],
  indices: number[],
  ax: number,
  az: number,
  bx: number,
  bz: number,
  width: number,
  yFor: (x: number, z: number) => number,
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
    positions.push(x, yFor(x, z), z);
  }
  indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
}

function corridorMesh(
  corridor: RoadCorridor,
  color: number,
  yLift: number,
  map: ReturnType<typeof asphalt>,
): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  let distance = 0;
  const yFor = corridor.draped
    ? (x: number, z: number) => sampleFallbackGroundHeight(x, z) + yLift
    : () => GOLDEN_GATE_DECK_HEIGHT + yLift;

  for (let i = 0; i < corridor.points.length - 1; i += 1) {
    const a = corridor.points[i]!;
    const b = corridor.points[i + 1]!;
    const next = distance + Math.hypot(b[0] - a[0], b[1] - a[1]) / 24;
    uv.push(0, distance, 1, distance, 1, next, 0, next);
    distance = next;
    appendRoadQuad(positions, indices, a[0], a[1], b[0], b[1], corridor.width, yFor);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({
      map,
      color: map ? 0xffffff : color,
      roughness: 0.88,
      metalness: 0.03,
      side: DoubleSide,
    }),
  );
  mesh.name = `road-${corridor.id}`;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  disableDecorativeRaycast(mesh);
  return mesh;
}

export function createNamedRoadCorridors(): Group {
  const group = new Group();
  group.name = 'fallback-named-roads';
  const colors: Record<RoadCorridor['id'], number> = {
    embarcadero: 0x5a5e62,
    market: 0x3a3e44,
    lombard: 0x8a3a32,
    'golden-gate-deck': 0x2f3236,
  };
  const lifts: Record<RoadCorridor['id'], number> = {
    embarcadero: 0.07,
    market: 0.06,
    lombard: 0.38,
    'golden-gate-deck': 0.025,
  };

  const city = asphalt(false);
  const bridge = asphalt(true);
  for (const corridor of ROAD_CORRIDORS) {
    const map = corridor.id === 'lombard' ? null : corridor.draped ? city : bridge;
    group.add(corridorMesh(corridor, colors[corridor.id], lifts[corridor.id], map));
  }

  disableDecorativeRaycast(group);
  return group;
}
