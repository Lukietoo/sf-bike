import {
  AmbientLight,
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Camera,
  type WebGLRenderer,
} from 'three';
import {
  DEFAULT_ATMOSPHERE,
  getAtmospherePreset,
  readAtmospherePreset,
  type AtmospherePreset,
  type AtmospherePresetId,
} from './atmosphere';

export interface SkyRig {
  sun: DirectionalLight;
  update(camera: Camera): void;
  applyAtmosphere(preset: AtmospherePresetId): void;
  getAtmosphere(): AtmospherePresetId;
  dispose(): void;
}

/** Unit vector pointing toward the late-afternoon sun over the Pacific. */
export const SUN_DIRECTION = new Vector3(-0.74, 0.36, 0.18).normalize();

export const SKY_FOG_COLOR = 0xc5d0d4;
export const SKY_FOG_DENSITY = 0.000145;
export const SHADOW_FRUSTUM_RADIUS = 96;

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vDirection;
  uniform vec3 sunDirection;
  uniform vec3 zenithColor;
  uniform vec3 horizonColor;
  uniform vec3 nadirColor;
  uniform vec3 sunColor;
  uniform vec3 scatterColor;
  uniform float scatterStrength;
  uniform float sunGlow;

  void main() {
    vec3 dir = normalize(vDirection);
    float height = dir.y;
    float zenithMix = pow(clamp(height, 0.0, 1.0), 0.72);
    vec3 sky = mix(horizonColor, zenithColor, zenithMix);
    if (height < 0.0) {
      sky = mix(horizonColor, nadirColor, clamp(-height * 1.6, 0.0, 1.0));
    }

    float sunDot = max(dot(dir, sunDirection), 0.0);
    float disc = smoothstep(0.99935, 0.99982, sunDot);
    float glow = (pow(sunDot, 48.0) * 0.55 + pow(sunDot, 10.0) * 0.16) * sunGlow;
    float horizonBand = pow(1.0 - clamp(height, 0.0, 1.0), 2.4);
    float scatter = pow(sunDot, 3.2) * horizonBand;

    sky += sunColor * (disc * 2.1 + glow);
    sky += scatterColor * scatter * scatterStrength;
    sky += vec3(0.18, 0.22, 0.28) * horizonBand * 0.08;

    gl_FragColor = vec4(sky, 1.0);
  }
`;

function configureSunShadows(sun: DirectionalLight): void {
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00028;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 1.6;
  const camera = sun.shadow.camera;
  camera.near = 8;
  camera.far = 460;
  camera.left = -SHADOW_FRUSTUM_RADIUS;
  camera.right = SHADOW_FRUSTUM_RADIUS;
  camera.top = SHADOW_FRUSTUM_RADIUS;
  camera.bottom = -SHADOW_FRUSTUM_RADIUS;
  camera.updateProjectionMatrix();
}

function directionFromPreset(preset: AtmospherePreset): Vector3 {
  return new Vector3(preset.sunDirection.x, preset.sunDirection.y, preset.sunDirection.z).normalize();
}

export function createSkyRig(scene: Scene, renderer: WebGLRenderer): SkyRig {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMappingExposure = 1.08;

  const initial = getAtmospherePreset(readAtmospherePreset());
  scene.background = new Color(initial.fogColor);
  scene.fog = new FogExp2(initial.fogColor, initial.fogDensity);

  const sunDirection = directionFromPreset(initial);
  const skyMaterial = new ShaderMaterial({
    uniforms: {
      sunDirection: { value: sunDirection.clone() },
      zenithColor: { value: new Color(initial.zenithColor) },
      horizonColor: { value: new Color(initial.horizonColor) },
      nadirColor: { value: new Color(initial.nadirColor) },
      sunColor: { value: new Color(initial.sunColor) },
      scatterColor: { value: new Color(initial.scatterColor) },
      scatterStrength: { value: initial.scatterStrength },
      sunGlow: { value: initial.sunGlow },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });

  const sky = new Mesh(new SphereGeometry(9000, 32, 20), skyMaterial);
  sky.name = 'sf-sky-dome';
  sky.frustumCulled = false;
  sky.raycast = () => {};
  scene.add(sky);

  const hemi = new HemisphereLight(initial.hemiSkyColor, initial.hemiGroundColor, initial.hemiIntensity);
  hemi.name = 'sf-hemisphere-light';
  scene.add(hemi);

  const ambient = new AmbientLight(initial.ambientColor, initial.ambientIntensity);
  ambient.name = 'sf-ambient-light';
  scene.add(ambient);

  const sun = new DirectionalLight(initial.sunLightColor, initial.sunIntensity);
  sun.name = 'sf-sun-light';
  sun.position.copy(sunDirection).multiplyScalar(240);
  configureSunShadows(sun);
  scene.add(sun);
  scene.add(sun.target);

  const follow = new Vector3();
  let active: AtmospherePresetId = initial.id;

  const applyPreset = (presetId: AtmospherePresetId) => {
    const preset = getAtmospherePreset(presetId);
    active = preset.id;
    sunDirection.copy(directionFromPreset(preset));
    skyMaterial.uniforms.sunDirection!.value.copy(sunDirection);
    skyMaterial.uniforms.zenithColor!.value.setHex(preset.zenithColor);
    skyMaterial.uniforms.horizonColor!.value.setHex(preset.horizonColor);
    skyMaterial.uniforms.nadirColor!.value.setHex(preset.nadirColor);
    skyMaterial.uniforms.sunColor!.value.setHex(preset.sunColor);
    skyMaterial.uniforms.scatterColor!.value.setHex(preset.scatterColor);
    skyMaterial.uniforms.scatterStrength!.value = preset.scatterStrength;
    skyMaterial.uniforms.sunGlow!.value = preset.sunGlow;

    scene.background = new Color(preset.fogColor);
    scene.fog = new FogExp2(preset.fogColor, preset.fogDensity);
    hemi.color.setHex(preset.hemiSkyColor);
    hemi.groundColor.setHex(preset.hemiGroundColor);
    hemi.intensity = preset.hemiIntensity;
    ambient.color.setHex(preset.ambientColor);
    ambient.intensity = preset.ambientIntensity;
    sun.color.setHex(preset.sunLightColor);
    sun.intensity = preset.sunIntensity;
    renderer.toneMappingExposure = preset.exposure;
  };

  applyPreset(initial.id ?? DEFAULT_ATMOSPHERE);

  return {
    sun,
    update(camera) {
      follow.copy(camera.position);
      sky.position.copy(follow);
      sun.target.position.copy(follow);
      sun.position.copy(follow).addScaledVector(sunDirection, 240);
      sun.target.updateMatrixWorld();
    },
    applyAtmosphere(preset) {
      applyPreset(preset);
    },
    getAtmosphere() {
      return active;
    },
    dispose() {
      scene.remove(sky);
      scene.remove(hemi);
      scene.remove(ambient);
      scene.remove(sun);
      scene.remove(sun.target);
      sky.geometry.dispose();
      skyMaterial.dispose();
      scene.fog = null;
    },
  };
}
