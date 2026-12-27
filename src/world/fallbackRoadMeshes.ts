import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { ROAD_CORRIDORS, type RoadCorridor } from './fallbackRoads';
import {
  GOLDEN_GATE_DECK_HEIGHT,
  sampleFallbackGroundHeight,
} from './fallbackTerrain';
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

function corridorMesh(corridor: RoadCorridor, color: number, yLift: number): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const yFor = corridor.draped
    ? (x: number, z: number) => sampleFallbackGroundHeight(x, z) + yLift
    : () => GOLDEN_GATE_DECK_HEIGHT + yLift;

  for (let i = 0; i < corridor.points.length - 1; i += 1) {
    const a = corridor.points[i]!;
    const b = corridor.points[i + 1]!;
    appendRoadQuad(positions, indices, a[0], a[1], b[0], b[1], corridor.width, yFor);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({
      color,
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
    embarcadero: 0.34,
    market: 0.36,
    lombard: 0.38,
    'golden-gate-deck': 0.12,
  };

  for (const corridor of ROAD_CORRIDORS) {
    group.add(corridorMesh(corridor, colors[corridor.id], lifts[corridor.id]));
  }

  disableDecorativeRaycast(group);
  return group;
}
