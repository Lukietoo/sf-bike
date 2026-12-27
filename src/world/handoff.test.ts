import { Group, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyFallbackWorldVisibility,
  fallbackRootForSampling,
  shouldShowFallbackWorld,
} from './handoff';

describe('photorealistic tiles handoff', () => {
  it('keeps fallback visible until photorealistic tiles are ready', () => {
    expect(shouldShowFallbackWorld({ mode: 'fallback', tilesReady: false })).toBe(true);
    expect(shouldShowFallbackWorld({ mode: 'photorealistic', tilesReady: false })).toBe(true);
    expect(shouldShowFallbackWorld({ mode: 'photorealistic', tilesReady: true })).toBe(false);
  });

  it('restores fallback when tile loading fails, resets, or the key is cleared', () => {
    expect(
      shouldShowFallbackWorld({
        mode: 'photorealistic',
        tilesReady: true,
        retriesExhausted: true,
      }),
    ).toBe(true);
    expect(shouldShowFallbackWorld({ mode: 'fallback', tilesReady: false })).toBe(true);
  });

  it('hides fallback terrain from rendering and sampling once tiles are ready', () => {
    const fallback = new Group();
    fallback.name = 'fallback-world';
    applyFallbackWorldVisibility(fallback, shouldShowFallbackWorld({ mode: 'photorealistic', tilesReady: true }));
    expect(fallback.visible).toBe(false);
    expect(fallback.userData.handoffHidden).toBe(true);
    expect(fallbackRootForSampling(fallback)).toBeNull();

    applyFallbackWorldVisibility(fallback, shouldShowFallbackWorld({ mode: 'fallback', tilesReady: false }));
    expect(fallback.visible).toBe(true);
    expect(fallbackRootForSampling(fallback)).toBe(fallback);
  });

  it('leaves sky, sun, hemisphere fill, and fog in the scene during handoff', () => {
    const scene = new Scene();
    const sky = new Group();
    sky.name = 'sf-sky-dome';
    const fallback = new Group();
    fallback.name = 'fallback-world';
    scene.add(sky);
    scene.add(fallback);
    scene.fog = { name: 'coastal-fog' } as Scene['fog'];

    applyFallbackWorldVisibility(fallback, false);

    expect(scene.getObjectByName('sf-sky-dome')?.visible).not.toBe(false);
    expect(fallback.visible).toBe(false);
    expect(scene.fog).not.toBeNull();
  });
});
