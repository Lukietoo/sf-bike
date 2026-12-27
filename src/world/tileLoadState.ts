export interface TileStreamSnapshot {
  progress: number;
  visibleTiles: number;
  failedTiles: number;
  retryAttempt: number;
  maxRetries: number;
  retrying: boolean;
  ready: boolean;
  exhausted: boolean;
  rootFailed: boolean;
  retryDelayMs: number;
}

export interface TileRetryController {
  readonly snapshot: TileStreamSnapshot;
  noteFailure(isRoot: boolean, nowMs: number): void;
  noteProgress(progress: number, visibleTiles: number, failedTiles: number): void;
  shouldRetry(nowMs: number): boolean;
  markRetryStarted(nowMs: number): void;
  markHealthy(): void;
  statusMessage(): string | null;
}

const DEFAULT_MAX_RETRIES = 8;
const BASE_BACKOFF_MS = 450;
const MAX_BACKOFF_MS = 8000;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

/** Exponential backoff for transient Map Tiles / 3D Tiles failures. */
export function retryDelayMs(attempt: number, baseMs = BASE_BACKOFF_MS, maxMs = MAX_BACKOFF_MS): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return Math.min(maxMs, baseMs * 2 ** (safeAttempt - 1));
}

export function formatTileStreamStatus(snapshot: TileStreamSnapshot): string | null {
  if (snapshot.exhausted) {
    return 'Photorealistic tiles failed after retries. Riding fallback terrain.';
  }

  if (snapshot.retrying || snapshot.failedTiles > 0 || snapshot.rootFailed) {
    const waitSeconds = Math.max(0, snapshot.retryDelayMs) / 1000;
    const attempt = Math.min(snapshot.maxRetries, snapshot.retryAttempt + 1);
    return `Retrying Google 3D Tiles (attempt ${attempt}/${snapshot.maxRetries}, ${waitSeconds.toFixed(1)}s)…`;
  }

  if (snapshot.ready) {
    return null;
  }

  const percent = Math.round(clamp01(snapshot.progress) * 100);
  if (snapshot.visibleTiles > 0) {
    return `Streaming Google Photorealistic 3D Tiles… ${percent}% (${snapshot.visibleTiles} tiles visible)`;
  }
  if (percent > 0) {
    return `Streaming Google Photorealistic 3D Tiles… ${percent}%`;
  }
  return 'Connecting to Google Photorealistic 3D Tiles…';
}

export function createTileRetryController(maxRetries = DEFAULT_MAX_RETRIES): TileRetryController {
  let progress = 0;
  let visibleTiles = 0;
  let failedTiles = 0;
  let retryAttempt = 0;
  let retrying = false;
  let ready = false;
  let exhausted = false;
  let rootFailed = false;
  let nextRetryAt = 0;
  let delayMs = 0;

  const snapshot = (): TileStreamSnapshot => ({
    progress,
    visibleTiles,
    failedTiles,
    retryAttempt,
    maxRetries,
    retrying,
    ready,
    exhausted,
    rootFailed,
    retryDelayMs: delayMs,
  });

  return {
    get snapshot() {
      return snapshot();
    },
    noteFailure(isRoot, nowMs) {
      if (exhausted) {
        return;
      }
      if (isRoot) {
        rootFailed = true;
      }
      failedTiles = Math.max(failedTiles, 1);
      ready = false;
      retrying = true;
      if (retryAttempt >= maxRetries) {
        exhausted = true;
        retrying = false;
        delayMs = 0;
        return;
      }
      delayMs = retryDelayMs(retryAttempt + 1);
      nextRetryAt = nowMs + delayMs;
    },
    noteProgress(nextProgress, nextVisible, nextFailed) {
      progress = clamp01(nextProgress);
      visibleTiles = Math.max(0, nextVisible);
      failedTiles = Math.max(0, nextFailed);
      ready = visibleTiles > 0 && failedTiles === 0 && !rootFailed && !exhausted;
      if (ready) {
        retrying = false;
        delayMs = 0;
      }
    },
    shouldRetry(nowMs) {
      return retrying && !exhausted && nowMs >= nextRetryAt;
    },
    markRetryStarted(nowMs) {
      retryAttempt += 1;
      retrying = true;
      rootFailed = false;
      delayMs = retryDelayMs(Math.min(maxRetries, retryAttempt + 1));
      nextRetryAt = nowMs + delayMs;
    },
    markHealthy() {
      failedTiles = 0;
      rootFailed = false;
      retrying = false;
      delayMs = 0;
      if (visibleTiles > 0) {
        ready = true;
        retryAttempt = 0;
        exhausted = false;
      }
    },
    statusMessage() {
      return formatTileStreamStatus(snapshot());
    },
  };
}
