import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Scene,
  type WebGLRenderer,
} from 'three';

export interface SkyRig {
  sun: DirectionalLight;
  dispose(): void;
}

export function createSkyRig(scene: Scene, renderer: WebGLRenderer): SkyRig {
  scene.background = new Color(0x8fb7d6);
  scene.fog = new Fog(0x8fb7d6, 900, 5200);

  const hemi = new HemisphereLight(0xd7ecff, 0x6b5a45, 1.05);
  scene.add(hemi);

  const sun = new DirectionalLight(0xfff1d0, 1.55);
  sun.position.set(-420, 780, 260);
  sun.castShadow = false;
  scene.add(sun);

  renderer.toneMappingExposure = 1.05;

  return {
    sun,
    dispose() {
      scene.remove(hemi);
      scene.remove(sun);
      scene.fog = null;
    },
  };
}
