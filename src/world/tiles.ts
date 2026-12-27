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
  GLTFExtensionsPlugin,
  GoogleCloudAuthPlugin,
  TileCompressionPlugin,
  TilesFadePlugin,
  UnloadTilesPlugin,
  UpdateOnChangePlugin,
} from '3d-tiles-renderer/plugins';
import { SF_ORIGIN } from './constants';
import { ecefToEnuMatrixElements } from './coordinates';

export interface PhotorealisticTiles {
  renderer: TilesRenderer;
  group: Object3D;
  update(camera: Camera, renderer: WebGLRenderer): void;
  getAttributions(): string[];
  dispose(): void;
}

export function createPhotorealisticTiles(apiKey: string, renderer: WebGLRenderer): PhotorealisticTiles {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/decoders/draco/');

  const ktx2Loader = new KTX2Loader();
  ktx2Loader.setTranscoderPath('/decoders/basis/');
  ktx2Loader.detectSupport(renderer);

  const tiles = new TilesRenderer();
  tiles.registerPlugin(
    new GoogleCloudAuthPlugin({
      apiToken: apiKey,
      autoRefreshToken: true,
    }),
  );
  tiles.registerPlugin(new TileCompressionPlugin());
  tiles.registerPlugin(new UpdateOnChangePlugin());
  tiles.registerPlugin(new UnloadTilesPlugin());
  tiles.registerPlugin(new TilesFadePlugin());
  tiles.registerPlugin(
    new GLTFExtensionsPlugin({
      dracoLoader,
      ktxLoader: ktx2Loader,
    }),
  );

  tiles.errorTarget = 12;
  tiles.group.matrixAutoUpdate = false;
  tiles.group.matrix.copy(new Matrix4().fromArray(ecefToEnuMatrixElements(SF_ORIGIN)));
  tiles.group.matrixWorldNeedsUpdate = true;

  return {
    renderer: tiles,
    group: tiles.group,
    update(camera, webglRenderer) {
      camera.updateMatrixWorld();
      tiles.setResolutionFromRenderer(camera, webglRenderer);
      tiles.setCamera(camera);
      tiles.update();
    },
    getAttributions() {
      return tiles
        .getAttributions()
        .map((entry) => String(entry.value ?? '').trim())
        .filter((value) => value.length > 0);
    },
    dispose() {
      tiles.dispose();
      dracoLoader.dispose();
      ktx2Loader.dispose();
    },
  };
}
