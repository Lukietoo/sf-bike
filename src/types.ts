/**
 * Shared contracts for the SF Bike simulator.
 *
 * World, bike, and UI modules depend on these types and must not import each
 * other's internals. Runtime objects that cross module boundaries are declared
 * here so specialist work can proceed on separate branches.
 */

export type TilesProvider = 'google' | 'cesium';
export type WorldMode = 'photorealistic' | 'fallback';
export type CameraMode = 'chase' | 'firstPerson';
export type TerrainSource = 'tiles' | 'fallback' | 'analytic';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface GeoPoint {
  /** Latitude in degrees. */
  lat: number;
  /** Longitude in degrees. */
  lon: number;
  /** Height above the WGS84 ellipsoid, in metres. */
  height: number;
}

export interface Landmark {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** Approximate street-level height in the local ENU frame, in metres. */
  height: number;
  /** Spawn heading in radians. 0 faces north (+Z); positive turns toward east (+X). */
  heading: number;
  description: string;
}

export interface TerrainHit {
  point: Vec3;
  normal: Vec3;
  height: number;
  source: TerrainSource;
}

export interface TerrainSampler {
  sample(x: number, z: number): TerrainHit | null;
}

export interface BikeInput {
  /** Pedal effort in the range 0–1. */
  pedal: number;
  /** Brake effort in the range 0–1. */
  brake: number;
  /** Steer axis: -1 is left, +1 is right. */
  steer: number;
  sprint: boolean;
}

export interface BikeState {
  position: Vec3;
  /** Heading in radians. 0 faces north (+Z); positive turns toward east (+X). */
  heading: number;
  /** Forward speed in metres per second. */
  speed: number;
  /** Rise over run along the current heading. 0.12 means a 12% climb. */
  grade: number;
  elevation: number;
  cameraMode: CameraMode;
  nearestLandmarkId: string | null;
}

export interface WorldState {
  mode: WorldMode;
  apiKeyConfigured: boolean;
  tilesProvider: TilesProvider;
  tilesReady: boolean;
  attributions: string[];
  origin: GeoPoint;
  statusMessage: string | null;
}

export interface LandmarkPose {
  position: Vec3;
  heading: number;
}

export interface WorldRuntime {
  readonly state: WorldState;
  update(camera: unknown, renderer: unknown): void;
  sampleTerrain(x: number, z: number): TerrainHit | null;
  getLandmarkPose(id: string): LandmarkPose | null;
  nearestLandmark(x: number, z: number): Landmark | null;
  setApiKey(apiKey: string | null, provider?: TilesProvider): Promise<void>;
  dispose(): void;
}

export interface BikeRuntime {
  readonly state: BikeState;
  readonly object: unknown;
  update(dt: number, input: BikeInput, terrain: TerrainHit): void;
  setPose(position: Vec3, heading: number): void;
  toggleCamera(): void;
  applyCamera(camera: unknown, dt: number): void;
  setFirstPersonVisible(visible: boolean): void;
}

export interface UiCallbacks {
  onTeleport(landmarkId: string): void;
  onRideControlsBlocked(blocked: boolean): void;
  onSetCameraMode(mode: CameraMode): void;
  onSubmitApiKey(apiKey: string, provider: TilesProvider): void;
  onClearApiKey(): void;
  onOpenApiKeyModal(): void;
}

export interface UiRuntime {
  update(world: WorldState, bike: BikeState, landmarks: readonly Landmark[]): void;
  setApiKeyModalOpen(open: boolean): void;
  dispose(): void;
}
