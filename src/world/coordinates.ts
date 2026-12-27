import { SF_ORIGIN, WGS84_A, WGS84_E2 } from './constants';
import type { GeoPoint, Vec3 } from '../types';

export interface EcefPoint {
  x: number;
  y: number;
  z: number;
}

interface EnuBasis {
  origin: EcefPoint;
  east: EcefPoint;
  north: EcefPoint;
  up: EcefPoint;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function degToRad(degrees: number): number {
  return degrees * DEG2RAD;
}

function radToDeg(radians: number): number {
  return radians * RAD2DEG;
}

export function geodeticToEcef(latDeg: number, lonDeg: number, height: number): EcefPoint {
  const lat = degToRad(latDeg);
  const lon = degToRad(lonDeg);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);
  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);

  return {
    x: (n + height) * cosLat * cosLon,
    y: (n + height) * cosLat * sinLon,
    z: (n * (1 - WGS84_E2) + height) * sinLat,
  };
}

export function ecefToGeodetic(x: number, y: number, z: number): GeoPoint {
  const lon = Math.atan2(y, x);
  const p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - WGS84_E2));

  for (let i = 0; i < 8; i += 1) {
    const sinLat = Math.sin(lat);
    const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
    lat = Math.atan2(z + WGS84_E2 * n * sinLat, p);
  }

  const sinLat = Math.sin(lat);
  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const height = p / Math.cos(lat) - n;

  return {
    lat: radToDeg(lat),
    lon: radToDeg(lon),
    height,
  };
}

function enuBasis(origin: GeoPoint): EnuBasis {
  const lat = degToRad(origin.lat);
  const lon = degToRad(origin.lon);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  return {
    origin: geodeticToEcef(origin.lat, origin.lon, origin.height),
    east: { x: -sinLon, y: cosLon, z: 0 },
    north: { x: -sinLat * cosLon, y: -sinLat * sinLon, z: cosLat },
    up: { x: cosLat * cosLon, y: cosLat * sinLon, z: sinLat },
  };
}

const SF_BASIS = enuBasis(SF_ORIGIN);

function dot(a: EcefPoint, b: EcefPoint): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Convert a geodetic point into the local ENU frame used by the simulator.
 * +X is east, +Y is up, +Z is north. The Ferry Building origin maps to (0, 0, 0)
 * when height is 0.
 */
export function geodeticToEnu(
  lat: number,
  lon: number,
  height: number,
  origin: GeoPoint = SF_ORIGIN,
): Vec3 {
  const basis = origin === SF_ORIGIN ? SF_BASIS : enuBasis(origin);
  const ecef = geodeticToEcef(lat, lon, height);
  const delta = {
    x: ecef.x - basis.origin.x,
    y: ecef.y - basis.origin.y,
    z: ecef.z - basis.origin.z,
  };

  return {
    x: dot(delta, basis.east),
    y: dot(delta, basis.up),
    z: dot(delta, basis.north),
  };
}

export function enuToGeodetic(x: number, y: number, z: number, origin: GeoPoint = SF_ORIGIN): GeoPoint {
  const basis = origin === SF_ORIGIN ? SF_BASIS : enuBasis(origin);
  const ecef = {
    x: basis.origin.x + basis.east.x * x + basis.up.x * y + basis.north.x * z,
    y: basis.origin.y + basis.east.y * x + basis.up.y * y + basis.north.y * z,
    z: basis.origin.z + basis.east.z * x + basis.up.z * y + basis.north.z * z,
  };
  return ecefToGeodetic(ecef.x, ecef.y, ecef.z);
}

/**
 * Column-major 4x4 matrix that maps ECEF coordinates into the local ENU frame.
 * Suitable for `THREE.Matrix4.fromArray`.
 */
export function ecefToEnuMatrixElements(origin: GeoPoint = SF_ORIGIN): number[] {
  const basis = origin === SF_ORIGIN ? SF_BASIS : enuBasis(origin);
  const { east, up, north, origin: o } = basis;

  return [
    east.x, up.x, north.x, 0,
    east.y, up.y, north.y, 0,
    east.z, up.z, north.z, 0,
    -dot(east, o), -dot(up, o), -dot(north, o), 1,
  ];
}

export function headingFromEnuDelta(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

export function forwardFromHeading(heading: number): Vec3 {
  return {
    x: Math.sin(heading),
    y: 0,
    z: Math.cos(heading),
  };
}
