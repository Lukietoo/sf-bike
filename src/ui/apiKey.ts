import type { TilesProvider } from '../types';

const API_KEY_STORAGE_KEY = 'sf-bike.googleMapsApiKey';
const TILE_ACCESS_STORAGE_KEY = 'sf-bike.tileAccess';

export interface TileAccess {
  key: string;
  provider: TilesProvider;
}

export function parseTileAccess(value: string | null): TileAccess | null {
  if (!value) return null;
  try {
    const access = JSON.parse(value);
    if ((access.provider === 'google' || access.provider === 'cesium') &&
        typeof access.key === 'string' && access.key.trim()) {
      return { key: access.key.trim(), provider: access.provider };
    }
  } catch {
    // Malformed saved state is ignored.
  }
  return null;
}

export function readConfiguredTileAccess(): TileAccess | null {
  try {
    const stored = parseTileAccess(localStorage.getItem(TILE_ACCESS_STORAGE_KEY));
    if (stored) return stored;
    const legacy = localStorage.getItem(API_KEY_STORAGE_KEY)?.trim();
    if (legacy) return { key: legacy, provider: 'google' };
  } catch {
    // Browser storage can be unavailable.
  }
  const ion = import.meta.env.VITE_CESIUM_ION_ACCESS_TOKEN?.trim();
  if (ion) return { key: ion, provider: 'cesium' };
  const google = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  return google ? { key: google, provider: 'google' } : null;
}

export function storeApiKey(key: string, provider: TilesProvider): void {
  localStorage.setItem(TILE_ACCESS_STORAGE_KEY, JSON.stringify({ key: key.trim(), provider }));
  localStorage.removeItem(API_KEY_STORAGE_KEY);
}

export function clearStoredApiKey(): void {
  localStorage.removeItem(TILE_ACCESS_STORAGE_KEY);
  localStorage.removeItem(API_KEY_STORAGE_KEY);
}
