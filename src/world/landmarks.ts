import { geodeticToEnu } from './coordinates';
import type { Landmark, Vec3 } from '../types';

export const EXISTING_LANDMARK_IDS = [
  'embarcadero',
  'golden-gate',
  'lombard',
  'twin-peaks',
  'alamo-square',
  'mission-dolores',
] as const;

export const LANDMARKS: readonly Landmark[] = [
  {
    id: 'embarcadero',
    name: 'Embarcadero',
    lat: 37.7955,
    lon: -122.3937,
    height: 4,
    heading: 0.084,
    description: 'Ferry Building waterfront, the local ENU origin.',
  },
  {
    id: 'golden-gate',
    name: 'Golden Gate Bridge',
    lat: 37.8174,
    lon: -122.47786,
    height: 67,
    heading: -0.138,
    description: 'South end of the span looking north along the deck.',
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
    heading: -1.38,
    description: 'Summit ridge with a city-wide overlook.',
  },
  {
    id: 'alamo-square',
    name: 'Alamo Square',
    lat: 37.7763,
    lon: -122.4347,
    height: 68,
    heading: Math.PI / 2,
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
  {
    id: 'crissy-field',
    name: 'Crissy Field',
    lat: 37.8039,
    lon: -122.465,
    height: 4,
    heading: -1.35,
    description: 'Waterfront promenade with Golden Gate views and a flat coastal ride.',
  },
  {
    id: 'hawk-hill',
    name: 'Hawk Hill',
    lat: 37.8272,
    lon: -122.4997,
    height: 268,
    heading: 2.55,
    description: 'Marin Headlands overlook above the north tower of the Golden Gate.',
  },
  {
    id: 'presidio',
    name: 'Presidio',
    lat: 37.7989,
    lon: -122.4662,
    height: 32,
    heading: -0.4,
    description: 'Main Post lawns and forested roads inside the Presidio.',
  },
  {
    id: 'coit-tower',
    name: 'Coit Tower',
    lat: 37.8024,
    lon: -122.4058,
    height: 84,
    heading: 0.9,
    description: 'Telegraph Hill summit beside the white Art Deco tower.',
  },
  {
    id: 'sutro-baths',
    name: 'Sutro Baths',
    lat: 37.7804,
    lon: -122.5136,
    height: 8,
    heading: 1.2,
    description: 'Lands End ruins above the Pacific at the western edge of the city.',
  },
  {
    id: 'jfk-promenade',
    name: 'JFK Promenade',
    lat: 37.7694,
    lon: -122.4862,
    height: 68,
    heading: -Math.PI / 2,
    description: 'Car-free JFK Drive through Golden Gate Park, heading west toward the ocean.',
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
