const API_KEY_STORAGE_KEY = 'sf-bike.googleMapsApiKey';

export function readConfiguredApiKey(): string | null {
  const stored = readStoredApiKey();
  if (stored) {
    return stored;
  }

  const fromEnv = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  return fromEnv ? fromEnv : null;
}

export function readStoredApiKey(): string | null {
  try {
    const stored = localStorage.getItem(API_KEY_STORAGE_KEY)?.trim();
    return stored ? stored : null;
  } catch {
    return null;
  }
}

export function storeApiKey(apiKey: string): void {
  localStorage.setItem(API_KEY_STORAGE_KEY, apiKey.trim());
}

export function clearStoredApiKey(): void {
  localStorage.removeItem(API_KEY_STORAGE_KEY);
}
