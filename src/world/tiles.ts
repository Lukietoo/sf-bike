import {
  Matrix4,
  type Camera,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { TilesRenderer } from '3d-tiles-renderer/three';
import {
  CesiumIonAuthPlugin,
  GLTFExtensionsPlugin,
  GoogleCloudAuthPlugin,
  TileCompressionPlugin,
  TilesFadePlugin,
  UnloadTilesPlugin,
  UpdateOnChangePlugin,
} from '3d-tiles-renderer/plugins';
import type { TilesProvider } from '../types';
import { SF_ORIGIN } from './constants';
import { ecefToEnuMatrixElements } from './coordinates';
import {
  createTileRetryController,
  type TileRetryController,
  type TileStreamSnapshot,
} from './tileLoadState';

export interface PhotorealisticTiles {
  renderer: TilesRenderer;
  group: Object3D;
  update(camera: Camera, renderer: WebGLRenderer): void;
  getAttributions(): string[];
  getLoadState(): TileStreamSnapshot;
  getStatusMessage(): string | null;
  retriesExhausted(): boolean;
  dispose(): void;
}

// Official Google Photorealistic 3D Tiles asset in Cesium ion.
export const GOOGLE_ION_ASSET_ID = '2275207';
const GIGABYTE = 2 ** 30;

function enableTileShadows(root: Object3D): void {
  root.traverse((object) => {
    const mesh = object as Object3D & { isMesh?: boolean; castShadow?: boolean; receiveShadow?: boolean };
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
}

function tuneTilesForCycling(tiles: TilesRenderer): void {
  // Google's plugin recommends 20; 15 keeps street-level detail while leaving
  // headroom for a locked 60 fps ride camera.
  tiles.errorTarget = 15;
  tiles.errorFalloff = 0.28;
  tiles.errorFalloffDensity = 0.00016;
  tiles.maxTilesProcessed = 180;
  tiles.loadSiblings = true;
  tiles.loadAncestors = true;
  tiles.parseQueue.maxJobs = 4;
  tiles.processNodeQueue.maxJobs = 8;
  tiles.downloadQueue.maxJobsPerOrigin = 12;
  tiles.lruCache.maxBytesSize = 0.38 * GIGABYTE;
  tiles.lruCache.minBytesSize = 0.22 * GIGABYTE;
  tiles.lruCache.maxSize = 6500;
  tiles.lruCache.minSize = 4500;
}

export function createPhotorealisticTiles(apiKey: string, renderer: WebGLRenderer, provider: TilesProvider = 'google'): PhotorealisticTiles {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/decoders/draco/');

  const ktx2Loader = new KTX2Loader();
  ktx2Loader.setTranscoderPath('/decoders/basis/');
  ktx2Loader.detectSupport(renderer);

  const tiles = new TilesRenderer();
  tiles.registerPlugin(
    provider === 'cesium'
      ? new CesiumIonAuthPlugin({
          apiToken: apiKey,
          assetId: GOOGLE_ION_ASSET_ID,
          autoRefreshToken: true,
          useRecommendedSettings: false,
        })
      : new GoogleCloudAuthPlugin({ apiToken: apiKey, autoRefreshToken: true }),
  );
  tiles.registerPlugin(new TileCompressionPlugin());
  tiles.registerPlugin(new UpdateOnChangePlugin());
  tiles.registerPlugin(new UnloadTilesPlugin({ bytesTarget: 0.32 * GIGABYTE }));
  tiles.registerPlugin(
    new TilesFadePlugin({
      fadeDuration: 180,
      maximumFadeOutTiles: 40,
    }),
  );
  tiles.registerPlugin(
    new GLTFExtensionsPlugin({
      dracoLoader,
      ktxLoader: ktx2Loader,
    }),
  );

  tuneTilesForCycling(tiles);
  tiles.group.name = 'photorealistic-tiles';
  tiles.group.visible = true;
  tiles.group.matrixAutoUpdate = false;
  tiles.group.matrix.copy(new Matrix4().fromArray(ecefToEnuMatrixElements(SF_ORIGIN)));
  tiles.group.matrixWorldNeedsUpdate = true;

  const retry: TileRetryController = createTileRetryController();
  let failuresSinceRetry = 0;
  let accessFailure: string | null = null;

  const onLoadError = (event: { tile: unknown; error: Error; url: string | URL }) => {
    // Credential/permission/quota failures need user action, not more requests.
    if (event.tile == null && /\b(401|403|404|429)\b/.test(event.error.message)) {
      accessFailure = 'Real imagery unavailable. Check access token, asset permission or quota.';
      return;
    }
    failuresSinceRetry += 1;
    retry.noteFailure(event.tile == null, performance.now());
  };
  const onLoadModel = (event: { scene: Object3D }) => {
    enableTileShadows(event.scene);
  };

  tiles.addEventListener('load-error', onLoadError);
  tiles.addEventListener('load-model', onLoadModel);

  return {
    renderer: tiles,
    group: tiles.group,
    update(camera, webglRenderer) {
      const now = performance.now();
      if (retry.shouldRetry(now)) {
        tiles.resetFailedTiles();
        retry.markRetryStarted(now);
        failuresSinceRetry = 0;
      }

      camera.updateMatrixWorld();
      tiles.setResolutionFromRenderer(camera, webglRenderer);
      tiles.setCamera(camera);
      tiles.update();

      retry.noteProgress(tiles.loadProgress, tiles.visibleTiles.size, failuresSinceRetry);
      if (tiles.visibleTiles.size > 0 && failuresSinceRetry === 0) {
        retry.markHealthy();
      }
    },
    getAttributions() {
      return tiles
        .getAttributions()
        .map((entry) => String(entry.value ?? '').trim())
        .filter((value) => value.length > 0);
    },
    getLoadState() {
      return retry.snapshot;
    },
    getStatusMessage() {
      return accessFailure ?? retry.statusMessage();
    },
    retriesExhausted() {
      return Boolean(accessFailure) || retry.snapshot.exhausted;
    },
    dispose() {
      tiles.removeEventListener('load-error', onLoadError);
      tiles.removeEventListener('load-model', onLoadModel);
      tiles.dispose();
      dracoLoader.dispose();
      ktx2Loader.dispose();
    },
  };
}
