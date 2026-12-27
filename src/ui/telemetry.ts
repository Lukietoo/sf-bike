export const MPS_TO_MPH = 2.2369362920544;
export const MPS_TO_KMH = 3.6;

export type SpeedUnit = 'mph' | 'kmh';

export const SPEED_UNIT_STORAGE_KEY = 'sf-bike.speedUnit';

export function metersPerSecondToMph(speedMps: number): number {
  return speedMps * MPS_TO_MPH;
}

export function metersPerSecondToKmh(speedMps: number): number {
  return speedMps * MPS_TO_KMH;
}

export function formatSpeedValue(speedMps: number, unit: SpeedUnit): string {
  const value = unit === 'kmh' ? metersPerSecondToKmh(speedMps) : metersPerSecondToMph(speedMps);
  return Math.abs(value).toFixed(1);
}

export function speedUnitLabel(unit: SpeedUnit): string {
  return unit === 'kmh' ? 'km/h' : 'mph';
}

export function parseSpeedUnit(value: string | null | undefined): SpeedUnit {
  return value === 'kmh' ? 'kmh' : 'mph';
}

export function readSpeedUnit(): SpeedUnit {
  try {
    return parseSpeedUnit(localStorage.getItem(SPEED_UNIT_STORAGE_KEY));
  } catch {
    return 'mph';
  }
}

export function storeSpeedUnit(unit: SpeedUnit): void {
  try {
    localStorage.setItem(SPEED_UNIT_STORAGE_KEY, unit);
  } catch {
    // Ignore storage failures in private browsing or blocked environments.
  }
}

export function cameraModeLabel(mode: 'chase' | 'firstPerson'): string {
  return mode === 'firstPerson' ? 'First person' : 'Third person';
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

/** Ask the existing bike input controller to toggle camera without changing main.ts. */
export function requestCameraToggle(): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', bubbles: true }));
}
