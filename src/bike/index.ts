import { PerspectiveCamera, type Object3D, type Scene } from 'three';
import { ensureBikeAudio, updateBikeAudio } from './audio';
import { applyBikeCamera, nextCameraMode, snapCamera } from './camera';
import { createBikeState, getBikeRide, resetBikeRide, stepBikePhysics } from './physics';
import { createBikeVisual, type BikeVisual } from './visual';
import type { BikeInput, BikeRuntime, BikeState, TerrainHit, Vec3 } from '../types';

export { createBikeState, gradeFromNormal, gradePercent, metersPerSecondToMph, stepBikePhysics } from './physics';
export { createInputController, type InputController } from './input';
export { createBikeAudio, ensureBikeAudio, disposeBikeAudio } from './audio';
export {
  applyCameraLookDelta,
  getCameraLook,
  resetCameraLook,
  setCameraLook,
  setCameraLookDragging,
} from './camera';

export function createBike(scene: Scene, position: Vec3, heading: number): BikeRuntime {
  const visual: BikeVisual = createBikeVisual();
  const state = createBikeState(position, heading);
  ensureBikeAudio();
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
      const ride = getBikeRide(state);
      visual.updatePose({
        speed: state.speed,
        dt,
        steerAngle: ride.steerAngle,
        // A negative Z roll tilts the rider toward +X, the inside of a right turn.
        lean: -ride.lean,
        pitch: ride.pitch,
        cadence: ride.cadence,
        pedalPhase: ride.pedalPhase,
        wheelAngle: ride.wheelAngle,
      });
      visual.setFirstPerson(state.cameraMode === 'firstPerson');
      syncVisual(visual.root, state);
      visual.syncAfterMove();
      updateBikeAudio({
        speed: state.speed,
        pedal: input.pedal,
        pedalBlend: ride.pedalBlend,
      });
    },
    setPose(nextPosition: Vec3, heading: number) {
      state.position = { ...nextPosition };
      state.heading = heading;
      state.speed = 0;
      state.elevation = nextPosition.y;
      state.grade = 0;
      resetBikeRide(state, nextPosition.y);
      visual.updatePose({
        speed: 0,
        dt: 0,
        steerAngle: 0,
        lean: 0,
        pitch: 0,
        cadence: 0,
        pedalPhase: 0,
        wheelAngle: getBikeRide(state).wheelAngle,
      });
      visual.setFirstPerson(state.cameraMode === 'firstPerson');
      syncVisual(visual.root, state);
      visual.syncAfterMove();
      updateBikeAudio({ speed: 0, pedal: 0, pedalBlend: 0 });
    },
    toggleCamera() {
      state.cameraMode = nextCameraMode(state.cameraMode);
      visual.setFirstPerson(state.cameraMode === 'firstPerson');
      visual.syncAfterMove();
    },
    applyCamera(camera: unknown, dt: number) {
      applyBikeCamera(camera as PerspectiveCamera, state, dt);
    },
    setFirstPersonVisible(visible: boolean) {
      visual.setFirstPerson(!visible);
      visual.syncAfterMove();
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
