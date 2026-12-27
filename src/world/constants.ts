import type { GeoPoint } from '../types';

/** Local ENU origin: Ferry Building / Embarcadero, San Francisco. */
export const SF_ORIGIN: GeoPoint = {
  lat: 37.7955,
  lon: -122.3937,
  height: 0,
};

export const WGS84_A = 6378137;
export const WGS84_F = 1 / 298.257223563;
export const WGS84_E2 = WGS84_F * (2 - WGS84_F);

/** Expanded so Lands End, Sutro Baths, and Hawk Hill sit inside the fallback mesh. */
export const FALLBACK_WORLD_SIZE = 24000;
export const FALLBACK_WORLD_SEGMENTS = 280;
