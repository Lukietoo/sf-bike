export const ATMOSPHERE_PRESET_IDS = ['goldenHour', 'daylight', 'morningFog', 'dusk'] as const;

export type AtmospherePresetId = (typeof ATMOSPHERE_PRESET_IDS)[number];

export const DEFAULT_ATMOSPHERE: AtmospherePresetId = 'goldenHour';
export const ATMOSPHERE_STORAGE_KEY = 'sf-bike.atmosphere';
export const ATMOSPHERE_EVENT = 'sf-bike:atmosphere';

export interface AtmospherePreset {
  id: AtmospherePresetId;
  sunDirection: { x: number; y: number; z: number };
  zenithColor: number;
  horizonColor: number;
  nadirColor: number;
  sunColor: number;
  scatterColor: number;
  scatterStrength: number;
  sunGlow: number;
  fogColor: number;
  fogDensity: number;
  sunLightColor: number;
  sunIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  ambientColor: number;
  ambientIntensity: number;
  exposure: number;
}

export const ATMOSPHERE_PRESETS: Record<AtmospherePresetId, AtmospherePreset> = {
  goldenHour: {
    id: 'goldenHour',
    sunDirection: { x: -0.74, y: 0.36, z: 0.18 },
    zenithColor: 0x4f86b8,
    horizonColor: 0xf0c39a,
    nadirColor: 0x8aa0aa,
    sunColor: 0xffe1b0,
    scatterColor: 0xff853d,
    scatterStrength: 0.42,
    sunGlow: 1,
    fogColor: 0xc5d0d4,
    fogDensity: 0.000145,
    sunLightColor: 0xffc48a,
    sunIntensity: 1.72,
    hemiSkyColor: 0xffe2c4,
    hemiGroundColor: 0x6a5b48,
    hemiIntensity: 0.92,
    ambientColor: 0xc9d6dc,
    ambientIntensity: 0.28,
    exposure: 1.08,
  },
  daylight: {
    id: 'daylight',
    sunDirection: { x: -0.28, y: 0.86, z: 0.18 },
    zenithColor: 0x2f74c0,
    horizonColor: 0xb7d4ee,
    nadirColor: 0x8eacb8,
    sunColor: 0xfff6dc,
    scatterColor: 0xd7e8f6,
    scatterStrength: 0.18,
    sunGlow: 0.72,
    fogColor: 0xd4e2ea,
    fogDensity: 0.000088,
    sunLightColor: 0xfff3d4,
    sunIntensity: 2.12,
    hemiSkyColor: 0xd8ebf8,
    hemiGroundColor: 0x7c786c,
    hemiIntensity: 1.08,
    ambientColor: 0xd5e4ee,
    ambientIntensity: 0.34,
    exposure: 1.14,
  },
  morningFog: {
    id: 'morningFog',
    sunDirection: { x: -0.52, y: 0.4, z: 0.1 },
    zenithColor: 0x9aafbc,
    horizonColor: 0xc9d3d6,
    nadirColor: 0xaeb8bc,
    sunColor: 0xe7eef0,
    scatterColor: 0xd5dee2,
    scatterStrength: 0.12,
    sunGlow: 0.28,
    fogColor: 0xc5ced2,
    fogDensity: 0.00039,
    sunLightColor: 0xd4dce0,
    sunIntensity: 0.68,
    hemiSkyColor: 0xd0d8dc,
    hemiGroundColor: 0x7a8084,
    hemiIntensity: 1.18,
    ambientColor: 0xc8d2d6,
    ambientIntensity: 0.46,
    exposure: 0.98,
  },
  dusk: {
    id: 'dusk',
    sunDirection: { x: -0.94, y: 0.11, z: 0.06 },
    zenithColor: 0x1b2748,
    horizonColor: 0xd4786c,
    nadirColor: 0x3a3342,
    sunColor: 0xffb070,
    scatterColor: 0xe07088,
    scatterStrength: 0.5,
    sunGlow: 1.15,
    fogColor: 0x6c5c6a,
    fogDensity: 0.00022,
    sunLightColor: 0xff9a62,
    sunIntensity: 0.92,
    hemiSkyColor: 0xc48a7a,
    hemiGroundColor: 0x3a3040,
    hemiIntensity: 0.6,
    ambientColor: 0x8a7388,
    ambientIntensity: 0.22,
    exposure: 0.9,
  },
};

const ATMOSPHERE_ALIASES: Record<string, AtmospherePresetId> = {
  goldenHour: 'goldenHour',
  'golden-hour': 'goldenHour',
  daylight: 'daylight',
  morningFog: 'morningFog',
  'morning-fog': 'morningFog',
  dusk: 'dusk',
};

export function isAtmospherePresetId(value: unknown): value is AtmospherePresetId {
  return typeof value === 'string' && (ATMOSPHERE_PRESET_IDS as readonly string[]).includes(value);
}

/** Accepts world camelCase ids and the kebab-case ids dispatched by Settings. */
export function normalizeAtmospherePresetId(value: unknown): AtmospherePresetId | null {
  return typeof value === 'string' ? (ATMOSPHERE_ALIASES[value] ?? null) : null;
}

export function parseAtmospherePreset(value: unknown): AtmospherePresetId {
  return normalizeAtmospherePresetId(value) ?? DEFAULT_ATMOSPHERE;
}

export function getAtmospherePreset(id: AtmospherePresetId = DEFAULT_ATMOSPHERE): AtmospherePreset {
  return ATMOSPHERE_PRESETS[id];
}

function canUseLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

export function readAtmospherePreset(): AtmospherePresetId {
  if (!canUseLocalStorage()) {
    return DEFAULT_ATMOSPHERE;
  }
  try {
    return parseAtmospherePreset(localStorage.getItem(ATMOSPHERE_STORAGE_KEY));
  } catch {
    return DEFAULT_ATMOSPHERE;
  }
}

export function writeAtmospherePreset(preset: AtmospherePresetId): void {
  if (!canUseLocalStorage()) {
    return;
  }
  try {
    localStorage.setItem(ATMOSPHERE_STORAGE_KEY, preset);
  } catch {
    // Ignore quota / privacy-mode storage failures.
  }
}

/**
 * Accepts a preset string or `{ preset }` / `{ atmosphere }` payloads so UI
 * settings can dispatch camelCase or kebab-case ids on `sf-bike:atmosphere`.
 */
export function parseAtmosphereEventDetail(detail: unknown): AtmospherePresetId | null {
  const direct = normalizeAtmospherePresetId(detail);
  if (direct) {
    return direct;
  }
  if (!detail || typeof detail !== 'object') {
    return null;
  }
  const record = detail as { preset?: unknown; atmosphere?: unknown };
  return normalizeAtmospherePresetId(record.preset) ?? normalizeAtmospherePresetId(record.atmosphere);
}

export function atmosphereEventTarget(): Window | null {
  try {
    return typeof window !== 'undefined' ? window : null;
  } catch {
    return null;
  }
}
