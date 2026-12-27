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

export interface SkyRig {
  sun: DirectionalLight;
  update(camera: Camera): void;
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
    float glow = pow(sunDot, 48.0) * 0.55 + pow(sunDot, 10.0) * 0.16;
    float horizonBand = pow(1.0 - clamp(height, 0.0, 1.0), 2.4);
    float scatter = pow(sunDot, 3.2) * horizonBand;

    sky += sunColor * (disc * 2.1 + glow);
    sky += vec3(1.0, 0.52, 0.24) * scatter * 0.42;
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

export function createSkyRig(scene: Scene, renderer: WebGLRenderer): SkyRig {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMappingExposure = 1.08;

  scene.background = new Color(SKY_FOG_COLOR);
  scene.fog = new FogExp2(SKY_FOG_COLOR, SKY_FOG_DENSITY);

  const skyMaterial = new ShaderMaterial({
    uniforms: {
      sunDirection: { value: SUN_DIRECTION.clone() },
      zenithColor: { value: new Color(0x4f86b8) },
      horizonColor: { value: new Color(0xf0c39a) },
      nadirColor: { value: new Color(0x8aa0aa) },
      sunColor: { value: new Color(0xffe1b0) },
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

  const hemi = new HemisphereLight(0xffe2c4, 0x6a5b48, 0.92);
  scene.add(hemi);

  const ambient = new AmbientLight(0xc9d6dc, 0.28);
  scene.add(ambient);

  const sun = new DirectionalLight(0xffc48a, 1.72);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(240);
  configureSunShadows(sun);
  scene.add(sun);
  scene.add(sun.target);

  const follow = new Vector3();

  return {
    sun,
    update(camera) {
      follow.copy(camera.position);
      sky.position.copy(follow);
      sun.target.position.copy(follow);
      sun.position.copy(follow).addScaledVector(SUN_DIRECTION, 240);
      sun.target.updateMatrixWorld();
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
