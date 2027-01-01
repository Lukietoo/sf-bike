import type { GeoPoint, Landmark, Vec3 } from '../types';

/** Ferry Building / Embarcadero — matches the simulator's local ENU origin. */
export const SF_UI_ORIGIN: GeoPoint = {
  lat: 37.7955,
  lon: -122.3937,
  height: 0,
};

const WGS84_A = 6378137;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = WGS84_F * (2 - WGS84_F);
const DEG2RAD = Math.PI / 180;

export interface LocalPoint {
  x: number;
  z: number;
}

type Ecef = readonly [number, number, number];

function ecef(latDeg: number, lonDeg: number): Ecef {
  const lat = latDeg * DEG2RAD;
  const lon = lonDeg * DEG2RAD;
  const sinLat = Math.sin(lat);
  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const r = n * Math.cos(lat);
  return [r * Math.cos(lon), r * Math.sin(lon), n * (1 - WGS84_E2) * sinLat];
}

interface Frame {
  origin: Ecef;
  east: Ecef;
  north: Ecef;
}

function frameFor(origin: GeoPoint): Frame {
  const lat = origin.lat * DEG2RAD;
  const lon = origin.lon * DEG2RAD;
  return {
    origin: ecef(origin.lat, origin.lon),
    east: [-Math.sin(lon), Math.cos(lon), 0],
    north: [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)],
  };
}

let cachedOrigin: GeoPoint | null = null;
let cachedFrame: Frame | null = null;

/**
 * Convert geodetic coordinates into the local ENU ground plane used by the bike.
 * +X is east, +Z is north. This is the same WGS84 east-north-up projection the world uses
 * (src/world/coordinates.ts), so map pins and the rider's position agree to the millimetre.
 */
export function geodeticToLocal(
  lat: number,
  lon: number,
  origin: GeoPoint = SF_UI_ORIGIN,
): LocalPoint {
  if (origin !== cachedOrigin || !cachedFrame) {
    cachedOrigin = origin;
    cachedFrame = frameFor(origin);
  }
  const { origin: o, east, north } = cachedFrame;
  const p = ecef(lat, lon);
  const dx = p[0] - o[0];
  const dy = p[1] - o[1];
  const dz = p[2] - o[2];
  return {
    x: dx * east[0] + dy * east[1] + dz * east[2],
    z: dx * north[0] + dy * north[1] + dz * north[2],
  };
}

export function landmarkLocal(landmark: Landmark, origin: GeoPoint = SF_UI_ORIGIN): LocalPoint {
  return geodeticToLocal(landmark.lat, landmark.lon, origin);
}

export function planarDistance(a: LocalPoint, b: LocalPoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function riderLocal(position: Vec3): LocalPoint {
  return { x: position.x, z: position.z };
}
