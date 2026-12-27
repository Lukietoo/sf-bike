import type { GeoPoint, Landmark, Vec3 } from '../types';

/** Ferry Building / Embarcadero — matches the simulator's local ENU origin. */
export const SF_UI_ORIGIN: GeoPoint = {
  lat: 37.7955,
  lon: -122.3937,
  height: 0,
};

const WGS84_A = 6378137;
const DEG2RAD = Math.PI / 180;

export interface LocalPoint {
  x: number;
  z: number;
}

/**
 * Convert geodetic coordinates into the local ENU ground plane used by the bike.
 * +X is east, +Z is north. Accurate to a few metres across San Francisco.
 */
export function geodeticToLocal(
  lat: number,
  lon: number,
  origin: GeoPoint = SF_UI_ORIGIN,
): LocalPoint {
  const lat0 = origin.lat * DEG2RAD;
  const metersPerDegLat = (Math.PI / 180) * WGS84_A;
  const metersPerDegLon = metersPerDegLat * Math.cos(lat0);
  return {
    x: (lon - origin.lon) * metersPerDegLon,
    z: (lat - origin.lat) * metersPerDegLat,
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
