import './style.css';
import {
  ACESFilmicToneMapping,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { createBike, createInputController, snapBikeCamera } from './bike';
import { createWorld, LANDMARKS } from './world';
import { createUi, clearStoredApiKey, readConfiguredTileAccess, storeApiKey } from './ui';
import type { BikeRuntime, UiRuntime, WorldRuntime } from './types';

const canvas = document.querySelector<HTMLCanvasElement>('#viewport');
const uiRoot = document.querySelector<HTMLElement>('#ui-root');
if (!canvas || !uiRoot) {
  throw new Error('SF Bike failed to find the viewport canvas or UI root.');
}

const renderer = new WebGLRenderer({
  canvas,
  antialias: true,
  logarithmicDepthBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping;

const scene = new Scene();
const camera = new PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 12000);

const tileAccess = readConfiguredTileAccess();
const world: WorldRuntime = createWorld({ scene, renderer, apiKey: tileAccess?.key ?? null, provider: tileAccess?.provider ?? 'cesium' });
const start = world.getLandmarkPose('embarcadero');
if (!start) {
  throw new Error('Embarcadero landmark pose is missing.');
}

const bike: BikeRuntime = createBike(scene, start.position, start.heading);
snapBikeCamera(camera, bike.state);

const input = createInputController();
const ui: UiRuntime = createUi(uiRoot, {
  onRideControlsBlocked(blocked) {
    input.setBlocked(blocked);
  },
  onSetCameraMode(mode) {
    if (bike.state.cameraMode !== mode) {
      bike.toggleCamera();
    }
  },
  onTeleport(landmarkId) {
    const pose = world.getLandmarkPose(landmarkId);
    if (!pose) {
      return;
    }
    bike.setPose(pose.position, pose.heading);
    snapBikeCamera(camera, bike.state);
  },
  onSubmitApiKey(nextKey, provider) {
    storeApiKey(nextKey, provider);
    void world.setApiKey(nextKey, provider);
  },
  onClearApiKey() {
    clearStoredApiKey();
    void world.setApiKey(null);
  },
  onOpenApiKeyModal() {
    // Modal visibility is owned by the UI module.
  },
});

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

window.addEventListener('resize', resize);

let lastTime = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (input.consumeCameraToggle()) {
    bike.toggleCamera();
  }

  world.update(camera, renderer);

  const sample = world.sampleTerrain(bike.state.position.x, bike.state.position.z);
  if (sample) {
    bike.update(dt, input.sample(), sample);
  }

  const nearest = world.nearestLandmark(bike.state.position.x, bike.state.position.z);
  bike.state.nearestLandmarkId = nearest?.id ?? null;

  bike.applyCamera(camera, dt);
  ui.update(world.state, bike.state, LANDMARKS);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

declare global {
  interface Window {
    __SF_BIKE__?: {
      getBike: () => BikeRuntime['state'];
      getWorld: () => WorldRuntime['state'];
    };
  }
}

window.__SF_BIKE__ = {
  getBike: () => bike.state,
  getWorld: () => world.state,
};
