import { geodeticToEnu } from './coordinates';
import type { Landmark, Vec3 } from '../types';

export const LANDMARKS: readonly Landmark[] = [
  {
    id: 'embarcadero',
    name: 'Embarcadero',
    lat: 37.7955,
    lon: -122.3937,
    height: 4,
    heading: Math.PI,
    description: 'Ferry Building waterfront, the local ENU origin.',
  },
  {
    id: 'golden-gate',
    name: 'Golden Gate Bridge',
    lat: 37.8086,
    lon: -122.4756,
    height: 38,
    heading: -Math.PI / 2,
    description: 'South anchorage approach looking west toward the span.',
  },
  {
    id: 'lombard',
    name: 'Lombard Street',
    lat: 37.8021,
    lon: -122.4187,
    height: 58,
    heading: Math.PI / 2,
    description: 'Crooked block on Russian Hill.',
  },
  {
    id: 'twin-peaks',
    name: 'Twin Peaks',
    lat: 37.7544,
    lon: -122.4477,
    height: 280,
    heading: 0.4,
    description: 'Summit ridge with a city-wide overlook.',
  },
  {
    id: 'alamo-square',
    name: 'Alamo Square',
    lat: 37.7763,
    lon: -122.4347,
    height: 68,
    heading: Math.PI,
    description: 'Painted Ladies park on the east slope.',
  },
  {
    id: 'mission-dolores',
    name: 'Mission Dolores',
    lat: 37.7642,
    lon: -122.4269,
    height: 22,
    heading: Math.PI / 2,
    description: 'Mission District streets by the basilica.',
  },
];

export function getLandmark(id: string): Landmark | undefined {
  return LANDMARKS.find((landmark) => landmark.id === id);
}

export function landmarkEnu(landmark: Landmark): Vec3 {
  const point = geodeticToEnu(landmark.lat, landmark.lon, 0);
  return { x: point.x, y: landmark.height, z: point.z };
}

export function nearestLandmark(x: number, z: number): Landmark {
  let best = LANDMARKS[0]!;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const landmark of LANDMARKS) {
    const point = landmarkEnu(landmark);
    const dist = Math.hypot(point.x - x, point.z - z);
    if (dist < bestDist) {
      best = landmark;
      bestDist = dist;
    }
  }

  return best;
}
