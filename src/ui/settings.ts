export type RadarMode = 'heading-up' | 'north-up';
export type AtmospherePreset = 'golden-hour' | 'daylight' | 'morning-fog' | 'dusk';

export const RADAR_MODE_STORAGE_KEY = 'sf-bike.radarMode';
export const ATMOSPHERE_STORAGE_KEY = 'sf-bike.atmosphere';
export const SOUND_STORAGE_KEY = 'sf-bike.sound';
export const CLEAN_HUD_STORAGE_KEY = 'sf-bike.cleanHud';

export const ATMOSPHERE_EVENT = 'sf-bike:atmosphere';
export const SOUND_EVENT = 'sf-bike:sound';

export const ATMOSPHERE_PRESETS: ReadonlyArray<{ id: AtmospherePreset; label: string }> = [
  { id: 'golden-hour', label: 'Golden Hour' },
  { id: 'daylight', label: 'Daylight' },
  { id: 'morning-fog', label: 'Morning Fog' },
  { id: 'dusk', label: 'Dusk' },
];

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface UiPreferences {
  radarMode: RadarMode;
  atmosphere: AtmospherePreset;
  soundEnabled: boolean;
  cleanHud: boolean;
  atmosphereSaved: boolean;
  soundSaved: boolean;
}

export function parseRadarMode(value: string | null | undefined): RadarMode {
  return value === 'north-up' ? 'north-up' : 'heading-up';
}

export function parseAtmosphere(value: string | null | undefined): AtmospherePreset | null {
  if (value === 'golden-hour' || value === 'goldenHour') {
    return 'golden-hour';
  }
  if (value === 'morning-fog' || value === 'morningFog') {
    return 'morning-fog';
  }
  if (value === 'daylight' || value === 'dusk') {
    return value;
  }
  return null;
}

export function parseSoundEnabled(value: string | null | undefined): boolean | null {
  if (value === 'on' || value === 'true' || value === '1') {
    return true;
  }
  if (value === 'off' || value === 'false' || value === '0') {
    return false;
  }
  return null;
}

export function parseCleanHud(value: string | null | undefined): boolean {
  return value !== 'off' && value !== 'false' && value !== '0';
}

export function radarModeLabel(mode: RadarMode): string {
  return mode === 'north-up' ? 'North-up' : 'Heading-up';
}

export function atmosphereLabel(preset: AtmospherePreset): string {
  return ATMOSPHERE_PRESETS.find((entry) => entry.id === preset)?.label ?? 'Golden Hour';
}

export function browserStore(): KeyValueStore | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

export function readRadarMode(store: KeyValueStore | null = browserStore()): RadarMode {
  try {
    return parseRadarMode(store?.getItem(RADAR_MODE_STORAGE_KEY));
  } catch {
    return 'heading-up';
  }
}

export function storeRadarMode(mode: RadarMode, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(RADAR_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage failures in private browsing or blocked environments.
  }
}

export function readSavedAtmosphere(store: KeyValueStore | null = browserStore()): AtmospherePreset | null {
  try {
    return parseAtmosphere(store?.getItem(ATMOSPHERE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function readAtmosphere(store: KeyValueStore | null = browserStore()): AtmospherePreset {
  return readSavedAtmosphere(store) ?? 'golden-hour';
}

export function storeAtmosphere(preset: AtmospherePreset, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(ATMOSPHERE_STORAGE_KEY, preset);
  } catch {
    // Ignore storage failures in private browsing or blocked environments.
  }
}

export function readSavedSoundEnabled(store: KeyValueStore | null = browserStore()): boolean | null {
  try {
    return parseSoundEnabled(store?.getItem(SOUND_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function readSoundEnabled(store: KeyValueStore | null = browserStore()): boolean {
  return readSavedSoundEnabled(store) ?? true;
}

export function storeSoundEnabled(enabled: boolean, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(SOUND_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage failures in private browsing or blocked environments.
  }
}

export function readCleanHud(store: KeyValueStore | null = browserStore()): boolean {
  try {
    return parseCleanHud(store?.getItem(CLEAN_HUD_STORAGE_KEY));
  } catch {
    return true;
  }
}

export function storeCleanHud(enabled: boolean, store: KeyValueStore | null = browserStore()): void {
  try {
    store?.setItem(CLEAN_HUD_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage failures in private browsing or blocked environments.
  }
}

export function readUiPreferences(store: KeyValueStore | null = browserStore()): UiPreferences {
  const savedAtmosphere = readSavedAtmosphere(store);
  const savedSound = readSavedSoundEnabled(store);
  return {
    radarMode: readRadarMode(store),
    atmosphere: savedAtmosphere ?? 'golden-hour',
    soundEnabled: savedSound ?? true,
    cleanHud: readCleanHud(store),
    atmosphereSaved: savedAtmosphere !== null,
    soundSaved: savedSound !== null,
  };
}

export function dispatchAtmosphere(
  preset: AtmospherePreset,
  target: EventTarget | null = typeof window === 'undefined' ? null : window,
): void {
  target?.dispatchEvent(new CustomEvent(ATMOSPHERE_EVENT, { detail: preset }));
}

export function dispatchSound(
  enabled: boolean,
  target: EventTarget | null = typeof window === 'undefined' ? null : window,
): void {
  target?.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: enabled }));
}

/** Apply a newly chosen atmosphere preset, persist it, and notify the world. */
export function applyAtmosphere(
  preset: AtmospherePreset,
  store: KeyValueStore | null = browserStore(),
  target: EventTarget | null = typeof window === 'undefined' ? null : window,
): void {
  storeAtmosphere(preset, store);
  dispatchAtmosphere(preset, target);
}

/** Apply bike audio, persist it, and notify the bike module. */
export function applySound(
  enabled: boolean,
  store: KeyValueStore | null = browserStore(),
  target: EventTarget | null = typeof window === 'undefined' ? null : window,
): void {
  storeSoundEnabled(enabled, store);
  dispatchSound(enabled, target);
}

/**
 * Restore saved atmosphere / sound and notify listeners when a saved value exists.
 * Defaults stay local until the rider actually changes them.
 */
export function hydrateWorldPreferences(
  store: KeyValueStore | null = browserStore(),
  target: EventTarget | null = typeof window === 'undefined' ? null : window,
): UiPreferences {
  const prefs = readUiPreferences(store);
  if (prefs.atmosphereSaved) {
    dispatchAtmosphere(prefs.atmosphere, target);
  }
  if (prefs.soundSaved) {
    dispatchSound(prefs.soundEnabled, target);
  }
  return prefs;
}
