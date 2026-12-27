import { Scene, type Camera, type WebGLRenderer } from 'three';
import { SF_ORIGIN } from './constants';
import { createFallbackWorld, type FallbackWorld } from './fallback';
import { getLandmark, landmarkEnu, nearestLandmark } from './landmarks';
import { createSkyRig, type SkyRig } from './sky';
import { createTerrainSmoother } from './terrainFilter';
import { sampleWorldTerrain } from './terrainQuery';
import { createPhotorealisticTiles, type PhotorealisticTiles } from './tiles';
import type { Landmark, LandmarkPose, TerrainHit, WorldRuntime, WorldState } from '../types';

export { LANDMARKS, getLandmark, nearestLandmark } from './landmarks';
export { geodeticToEnu, enuToGeodetic, geodeticToEcef, ecefToGeodetic } from './coordinates';
export { sampleFallbackHeight, sampleFallbackTerrain } from './fallbackTerrain';
export { SF_ORIGIN } from './constants';

export interface CreateWorldOptions {
  scene: Scene;
  renderer: WebGLRenderer;
  apiKey: string | null;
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
    tilesReady: false,
    attributions: [],
    origin: SF_ORIGIN,
    statusMessage: apiKey
      ? 'Loading Google Photorealistic 3D Tiles…'
      : 'Procedural San Francisco fallback — add a Map Tiles API key for photorealistic 3D.',
  };

  const activateFallback = (message: string | null) => {
    if (tiles) {
      scene.remove(tiles.group);
      tiles.dispose();
      tiles = null;
    }
    fallback.group.visible = true;
    state.mode = 'fallback';
    state.tilesReady = false;
    state.attributions = [];
    state.statusMessage = message;
    smoother.reset();
  };

  const activateTiles = (key: string) => {
    try {
      tiles = createPhotorealisticTiles(key, renderer);
      scene.add(tiles.group);
      fallback.group.visible = true;
      state.mode = 'photorealistic';
      state.apiKeyConfigured = true;
      state.tilesReady = false;
      state.statusMessage = 'Connecting to Google Photorealistic 3D Tiles…';
      smoother.reset();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown tile loader error';
      activateFallback(`Photorealistic tiles failed to start (${detail}). Using fallback terrain.`);
    }
  };

  if (apiKey) {
    activateTiles(apiKey);
  }

  return {
    get state() {
      return state;
    },
    update(camera, webglRenderer) {
      sky.update(camera as Camera);

      if (!tiles) {
        return;
      }

      tiles.update(camera as Camera, webglRenderer as WebGLRenderer);
      state.attributions = tiles.getAttributions();
      const loadState = tiles.getLoadState();
      state.tilesReady = loadState.ready;
      state.statusMessage = tiles.getStatusMessage();

      if (loadState.ready) {
        fallback.group.visible = false;
      } else {
        fallback.group.visible = true;
      }

      if (tiles.retriesExhausted()) {
        fallback.group.visible = true;
        state.mode = 'fallback';
        state.tilesReady = false;
        state.statusMessage = tiles.getStatusMessage();
      }
    },
    sampleTerrain(x, z): TerrainHit | null {
      const hit = sampleWorldTerrain(
        x,
        z,
        tiles?.group ?? null,
        fallback.group.visible ? fallback.group : null,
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
        tiles?.group ?? null,
        fallback.group,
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
    async setApiKey(nextKey) {
      apiKey = nextKey?.trim() ? nextKey.trim() : null;
      state.apiKeyConfigured = Boolean(apiKey);
      if (!apiKey) {
        activateFallback('Procedural San Francisco fallback — add a Map Tiles API key for photorealistic 3D.');
        return;
      }
      activateTiles(apiKey);
    },
    dispose() {
      activateFallback(null);
      scene.remove(fallback.group);
      fallback.dispose();
      sky.dispose();
    },
  };
}
