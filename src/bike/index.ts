import { PerspectiveCamera, type Object3D, type Scene } from 'three';
import { applyBikeCamera, nextCameraMode, snapCamera } from './camera';
import { createBikeState, stepBikePhysics } from './physics';
import { createBikeVisual, type BikeVisual } from './visual';
import type { BikeInput, BikeRuntime, BikeState, TerrainHit, Vec3 } from '../types';

export { createBikeState, gradeFromNormal, gradePercent, metersPerSecondToMph, stepBikePhysics } from './physics';
export { createInputController, type InputController } from './input';

export function createBike(scene: Scene, position: Vec3, heading: number): BikeRuntime {
  const visual: BikeVisual = createBikeVisual();
  const state = createBikeState(position, heading);
  scene.add(visual.root);
  syncVisual(visual.root, state);

  return {
    get state() {
      return state;
    },
    get object() {
      return visual.root;
    },
    update(dt: number, input: BikeInput, terrain: TerrainHit) {
      const next = stepBikePhysics(state, input, terrain, dt);
      Object.assign(state, next);
      visual.update(state.speed, dt);
      visual.setFirstPerson(state.cameraMode === 'firstPerson');
      syncVisual(visual.root, state);
    },
    setPose(nextPosition: Vec3, heading: number) {
      state.position = { ...nextPosition };
      state.heading = heading;
      state.speed = 0;
      state.elevation = nextPosition.y;
      syncVisual(visual.root, state);
    },
    toggleCamera() {
      state.cameraMode = nextCameraMode(state.cameraMode);
      visual.setFirstPerson(state.cameraMode === 'firstPerson');
    },
    applyCamera(camera: unknown, dt: number) {
      applyBikeCamera(camera as PerspectiveCamera, state, dt);
    },
    setFirstPersonVisible(visible: boolean) {
      visual.body.visible = visible;
    },
  };
}

export function snapBikeCamera(camera: PerspectiveCamera, bike: BikeState): void {
  snapCamera(camera, bike);
}

function syncVisual(root: Object3D, state: BikeState): void {
  root.position.set(state.position.x, state.position.y, state.position.z);
  root.rotation.set(0, state.heading, 0);
}
