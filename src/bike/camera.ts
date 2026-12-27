import { PerspectiveCamera, Vector3 } from 'three';
import type { BikeState, CameraMode } from '../types';

const chaseOffset = new Vector3();
const lookTarget = new Vector3();
const desired = new Vector3();

export function applyBikeCamera(camera: PerspectiveCamera, bike: BikeState, dt: number): void {
  const heading = bike.heading;
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);

  if (bike.cameraMode === 'firstPerson') {
    desired.set(
      bike.position.x + forwardX * 0.12,
      bike.position.y + 1.38,
      bike.position.z + forwardZ * 0.12,
    );
    camera.position.lerp(desired, 1 - Math.exp(-14 * dt));
    lookTarget.set(
      bike.position.x + forwardX * 10,
      bike.position.y + 1.22,
      bike.position.z + forwardZ * 10,
    );
    camera.lookAt(lookTarget);
    return;
  }

  chaseOffset.set(-forwardX * 6.2, 2.8, -forwardZ * 6.2);
  desired.copy(chaseOffset).add(new Vector3(bike.position.x, bike.position.y, bike.position.z));
  camera.position.lerp(desired, 1 - Math.exp(-6 * dt));
  lookTarget.set(
    bike.position.x + forwardX * 4.5,
    bike.position.y + 1.15,
    bike.position.z + forwardZ * 4.5,
  );
  camera.lookAt(lookTarget);
}

export function nextCameraMode(mode: CameraMode): CameraMode {
  return mode === 'chase' ? 'firstPerson' : 'chase';
}

export function snapCamera(camera: PerspectiveCamera, bike: BikeState): void {
  applyBikeCamera(camera, bike, 1);
  camera.position.lerp(camera.position, 1);
  camera.fov = 62;
  camera.near = 0.12;
  camera.far = 12000;
  camera.updateProjectionMatrix();
}
