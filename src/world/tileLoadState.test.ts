import { describe, expect, it } from 'vitest';
import {
  createTileRetryController,
  formatTileStreamStatus,
  retryDelayMs,
} from './tileLoadState';

describe('tile loading progress and retry state', () => {
  it('uses exponential backoff capped at the maximum delay', () => {
    expect(retryDelayMs(1)).toBe(450);
    expect(retryDelayMs(2)).toBe(900);
    expect(retryDelayMs(3)).toBe(1800);
    expect(retryDelayMs(8)).toBe(8000);
  });

  it('reports connecting, streaming, and ready status messages', () => {
    const controller = createTileRetryController();
    expect(controller.statusMessage()).toBe('Connecting to Google Photorealistic 3D Tiles…');

    controller.noteProgress(0.42, 0, 0);
    expect(controller.statusMessage()).toBe('Streaming Google Photorealistic 3D Tiles… 42%');

    controller.noteProgress(0.8, 0, 0);
    expect(controller.statusMessage()).toBe('Streaming Google Photorealistic 3D Tiles… 80%');

    controller.noteProgress(1, 6, 0);
    controller.markHealthy();
    expect(controller.snapshot.ready).toBe(true);
    expect(controller.statusMessage()).toBeNull();
    expect(
      formatTileStreamStatus({
        ...controller.snapshot,
        ready: false,
        progress: 0.8,
        visibleTiles: 6,
      }),
    ).toBe('Streaming Google Photorealistic 3D Tiles… 80% (6 tiles visible)');
  });

  it('schedules a retry after a transient failure and backs off', () => {
    const controller = createTileRetryController(4);
    controller.noteFailure(false, 1_000);
    expect(controller.snapshot.retrying).toBe(true);
    expect(controller.shouldRetry(1_200)).toBe(false);
    expect(controller.shouldRetry(1_450)).toBe(true);
    expect(controller.statusMessage()).toContain('Retrying Google 3D Tiles');

    controller.markRetryStarted(1_450);
    expect(controller.snapshot.retryAttempt).toBe(1);
    expect(retryDelayMs(2)).toBe(900);
  });

  it('exhausts retries after repeated root tileset failures', () => {
    const controller = createTileRetryController(2);
    controller.noteFailure(true, 0);
    controller.markRetryStarted(500);
    controller.noteFailure(true, 500);
    controller.markRetryStarted(1_400);
    controller.noteFailure(true, 1_400);

    expect(controller.snapshot.exhausted).toBe(true);
    expect(controller.statusMessage()).toBe(
      'Photorealistic tiles failed after retries. Riding fallback terrain.',
    );
    expect(formatTileStreamStatus(controller.snapshot)).toContain('fallback terrain');
  });
});
