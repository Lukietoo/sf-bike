import { geodeticToEnu } from './coordinates';

export interface RoadCorridor {
  id: 'embarcadero' | 'market' | 'lombard' | 'golden-gate-deck';
  name: string;
  width: number;
  points: Array<[number, number]>;
  draped: boolean;
}

function enuPoint(lat: number, lon: number): [number, number] {
  const point = geodeticToEnu(lat, lon, 0);
  return [point.x, point.z];
}

function sampleLine(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  step: number,
): Array<[number, number]> {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const count = Math.max(1, Math.ceil(length / step));
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    points.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
  }
  return points;
}

export function waterfrontCenter(z: number): number {
  return -10 + 0.04 * z + 40 * Math.sin(z / 900);
}

function embarcaderoPoints(): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  for (let z = -2100; z <= 1500; z += 36) {
    points.push([waterfrontCenter(z), z]);
  }
  return points;
}

function marketPoints(): Array<[number, number]> {
  const anchors: Array<[number, number]> = [
    enuPoint(37.7955, -122.3937),
    enuPoint(37.7904, -122.3994),
    enuPoint(37.7849, -122.4078),
    enuPoint(37.7793, -122.4148),
    enuPoint(37.7742, -122.4194),
    enuPoint(37.7698, -122.4269),
    enuPoint(37.7644, -122.4328),
  ];
  const points: Array<[number, number]> = [];
  for (let i = 0; i < anchors.length - 1; i += 1) {
    const a = anchors[i]!;
    const b = anchors[i + 1]!;
    const segment = sampleLine(a[0], a[1], b[0], b[1], 28);
    if (i > 0) {
      segment.shift();
    }
    points.push(...segment);
  }
  return points;
}

function lombardPoints(): Array<[number, number]> {
  const origin = geodeticToEnu(37.8021, -122.4187, 0);
  const points: Array<[number, number]> = [];
  const length = 128;
  const amplitude = 9.5;
  const turns = 8;
  const samples = 64;
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const x = origin.x - length / 2 + t * length;
    const z = origin.z + Math.sin(t * turns * Math.PI) * amplitude;
    points.push([x, z]);
  }
  return points;
}

function goldenGateDeckPoints(): Array<[number, number]> {
  const southTower = geodeticToEnu(37.8199, -122.4783, 0);
  const northTower = geodeticToEnu(37.8267, -122.4795, 0);
  const dx = northTower.x - southTower.x;
  const dz = northTower.z - southTower.z;
  const span = Math.hypot(dx, dz) || 1;
  const ux = dx / span;
  const uz = dz / span;
  return sampleLine(
    southTower.x - ux * 320,
    southTower.z - uz * 320,
    northTower.x + ux * 260,
    northTower.z + uz * 260,
    24,
  );
}

export const ROAD_CORRIDORS: readonly RoadCorridor[] = [
  {
    id: 'embarcadero',
    name: 'Embarcadero',
    width: 22,
    points: embarcaderoPoints(),
    draped: true,
  },
  {
    id: 'market',
    name: 'Market Street',
    width: 24,
    points: marketPoints(),
    draped: true,
  },
  {
    id: 'lombard',
    name: 'Lombard Street',
    width: 11,
    points: lombardPoints(),
    draped: true,
  },
  {
    id: 'golden-gate-deck',
    name: 'Golden Gate Bridge deck',
    width: 18,
    points: goldenGateDeckPoints(),
    draped: false,
  },
];

export function getRoadCorridor(id: RoadCorridor['id']): RoadCorridor {
  const corridor = ROAD_CORRIDORS.find((entry) => entry.id === id);
  if (!corridor) {
    throw new Error(`Missing road corridor: ${id}`);
  }
  return corridor;
}

export function distanceToPolyline(x: number, z: number, points: ReadonlyArray<readonly [number, number]>): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length2 = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / length2));
    const px = a[0] + dx * t;
    const pz = a[1] + dz * t;
    best = Math.min(best, Math.hypot(x - px, z - pz));
  }
  return best;
}

export function isOnRoadCorridor(x: number, z: number, corridor: RoadCorridor, padding = 0): boolean {
  return distanceToPolyline(x, z, corridor.points) <= corridor.width / 2 + padding;
}

export function isNamedCyclingCorridor(x: number, z: number): boolean {
  return ROAD_CORRIDORS.some((corridor) => corridor.draped && isOnRoadCorridor(x, z, corridor));
}

export function lombardCrookAmplitude(): number {
  const corridor = getRoadCorridor('lombard');
  const zs = corridor.points.map((point) => point[1]);
  return (Math.max(...zs) - Math.min(...zs)) / 2;
}
