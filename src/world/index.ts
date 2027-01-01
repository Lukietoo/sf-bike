import { Scene, type Camera, type WebGLRenderer } from 'three';
import {
  ATMOSPHERE_EVENT,
  atmosphereEventTarget,
  parseAtmosphereEventDetail,
  writeAtmospherePreset,
} from './atmosphere';
import { SF_ORIGIN } from './constants';
import { createFallbackWorld, type FallbackWorld } from './fallback';
import {
  applyFallbackWorldVisibility,
  fallbackRootForSampling,
  shouldShowFallbackWorld,
} from './handoff';
import { getLandmark, landmarkEnu, nearestLandmark } from './landmarks';
import { createSkyRig, type SkyRig } from './sky';
import { createTerrainSmoother } from './terrainFilter';
import { sampleWorldTerrain } from './terrainQuery';
import { createPhotorealisticTiles, type PhotorealisticTiles } from './tiles';
import type { Landmark, LandmarkPose, TerrainHit, TilesProvider, WorldRuntime, WorldState } from '../types';

export { LANDMARKS, getLandmark, nearestLandmark } from './landmarks';
export { geodeticToEnu, enuToGeodetic, geodeticToEcef, ecefToGeodetic } from './coordinates';
export { sampleFallbackHeight, sampleFallbackTerrain } from './fallbackTerrain';
export { SF_ORIGIN } from './constants';
export {
  ATMOSPHERE_EVENT,
  ATMOSPHERE_PRESET_IDS,
  ATMOSPHERE_STORAGE_KEY,
  DEFAULT_ATMOSPHERE,
  readAtmospherePreset,
} from './atmosphere';

export interface CreateWorldOptions {
  scene: Scene;
  renderer: WebGLRenderer;
  apiKey: string | null;
  provider?: TilesProvider;
}

export function createWorld(options: CreateWorldOptions): WorldRuntime {
  const { scene, renderer } = options;
  const sky: SkyRig = createSkyRig(scene, renderer);
  const fallback: FallbackWorld = createFallbackWorld();
  scene.add(fallback.group);
  const smoother = createTerrainSmoother();

  let tiles: PhotorealisticTiles | null = null;
  let apiKey = options.apiKey;

  const state: WorldState = {
    mode: 'fallback',
    apiKeyConfigured: Boolean(apiKey),
    tilesProvider: options.provider ?? 'google',
    tilesReady: false,
    attributions: [],
    origin: SF_ORIGIN,
    statusMessage: apiKey
      ? 'Loading Google Photorealistic 3D Tiles…'
      : 'San Francisco · Procedural city',
  };

  const syncFallbackVisibility = (retriesExhausted = false) => {
    const fallbackVisible = shouldShowFallbackWorld({
      mode: state.mode,
      tilesReady: state.tilesReady,
      retriesExhausted,
    });
    applyFallbackWorldVisibility(fallback.group, fallbackVisible);
    // Never draw the procedural and Google worlds together.
    if (tiles) tiles.group.visible = !fallbackVisible;
  };

  const activateFallback = (message: string | null) => {
    if (tiles) {
      scene.remove(tiles.group);
      tiles.dispose();
      tiles = null;
    }
    state.mode = 'fallback';
    state.tilesReady = false;
    state.attributions = [];
    state.statusMessage = message;
    syncFallbackVisibility();
    smoother.reset();
  };

  const activateTiles = (key: string) => {
    try {
      if (tiles) activateFallback(null);
      tiles = createPhotorealisticTiles(key, renderer, state.tilesProvider);
      scene.add(tiles.group);
      state.mode = 'photorealistic';
      state.apiKeyConfigured = true;
      state.tilesReady = false;
      state.statusMessage = 'Connecting to Google Photorealistic 3D Tiles…';
      syncFallbackVisibility();
      smoother.reset();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown tile loader error';
      activateFallback(`Photorealistic tiles failed to start (${detail}). Using fallback terrain.`);
    }
  };

  const onAtmosphere = (event: Event) => {
    const preset = parseAtmosphereEventDetail((event as CustomEvent).detail);
    if (!preset) {
      return;
    }
    sky.applyAtmosphere(preset);
    writeAtmospherePreset(preset);
  };

  const eventTarget = atmosphereEventTarget();
  eventTarget?.addEventListener(ATMOSPHERE_EVENT, onAtmosphere);

  if (apiKey) {
    activateTiles(apiKey);
  } else {
    syncFallbackVisibility();
  }

  return {
    get state() {
      return state;
    },
    update(camera, webglRenderer) {
      sky.update(camera as Camera);
      if (fallback.group.visible && Math.abs((camera as Camera).position.x) < 1700) {
        fallback.update(performance.now() / 1000);
      }

      if (!tiles) {
        syncFallbackVisibility();
        return;
      }

      tiles.update(camera as Camera, webglRenderer as WebGLRenderer);
      state.attributions = tiles.getAttributions();
      const loadState = tiles.getLoadState();
      state.tilesReady = loadState.ready;
      state.statusMessage = tiles.getStatusMessage();

      if (tiles.retriesExhausted()) {
        activateFallback(tiles.getStatusMessage());
        return;
      }

      syncFallbackVisibility();
    },
    sampleTerrain(x, z): TerrainHit | null {
      const hit = sampleWorldTerrain(
        x,
        z,
        tiles && state.tilesReady ? tiles.group : null,
        fallbackRootForSampling(fallback.group),
      );
      return smoother.smooth(hit, x, z);
    },
    getLandmarkPose(id): LandmarkPose | null {
      const landmark = getLandmark(id);
      if (!landmark) {
        return null;
      }
      const point = landmarkEnu(landmark);
      const sampled = sampleWorldTerrain(
        point.x,
        point.z,
        tiles && state.tilesReady ? tiles.group : null,
        fallbackRootForSampling(fallback.group),
      );
      smoother.reset();
      return {
        position: { x: point.x, y: sampled.height, z: point.z },
        heading: landmark.heading,
      };
    },
    nearestLandmark(x, z): Landmark | null {
      return nearestLandmark(x, z);
    },
    async setApiKey(nextKey, provider = state.tilesProvider) {
      state.tilesProvider = provider;
      apiKey = nextKey?.trim() ? nextKey.trim() : null;
      state.apiKeyConfigured = Boolean(apiKey);
      if (!apiKey) {
        activateFallback('San Francisco · Procedural city');
        return;
      }
      activateTiles(apiKey);
    },
    dispose() {
      eventTarget?.removeEventListener(ATMOSPHERE_EVENT, onAtmosphere);
      activateFallback(null);
      scene.remove(fallback.group);
      fallback.dispose();
      sky.dispose();
    },
  };
}
