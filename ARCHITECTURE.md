# Architecture

SF Bike is split so world, bike, and UI can evolve independently. Shared contracts live in `src/types.ts`. `src/main.ts` is the only composition root.

## Local frame

The simulator uses a local ENU frame centered on the Ferry Building / Embarcadero:

- Origin: `37.7955, -122.3937`
- `+X` east, `+Y` up, `+Z` north
- Heading `0` faces north; positive heading turns toward east

Google Photorealistic 3D Tiles arrive in ECEF. `src/world` reorients the tileset into this ENU frame. Bike physics, cameras, and HUD read only local metres.

## Module ownership

### `src/world`

Owns everything about the city:

- Google Photorealistic 3D Tiles loading through `3d-tiles-renderer`
- Procedural fallback ground, water, roads, hills, and landmark silhouettes
- ENU / ECEF / geodetic conversion
- Raycast and analytic ground-height plus surface-normal queries
- Sky, lighting, fog, and atmosphere presets
- Landmark presets and teleport poses

Public entry: `src/world/index.ts`.

Atmosphere changes arrive on the `sf-bike:atmosphere` window event. Preset ids are stored in `sf-bike.atmosphere`. The world accepts both camelCase ids (`goldenHour`, `morningFog`) and the kebab-case ids dispatched by Settings (`golden-hour`, `morning-fog`).

Do not import `src/bike` or `src/ui` from this folder.

### `src/bike`

Owns the rideable bicycle:

- Keyboard and pointer controller
- Hill-grade physics
- Chase / first-person camera with mouse-look
- Animated cyclist, road bike, and first-person cockpit
- Procedural wind, freehub, and bell audio

Public entry: `src/bike/index.ts`.

The bike receives a `TerrainHit` from the outside. It must not load tiles or write HUD DOM. Audio enablement is stored in `sf-bike.sound` and updated from the `sf-bike:sound` window event. The Web Audio graph starts after the first user gesture.

### `src/ui`

Owns the overlay:

- Minimal speed readout and camera pill
- Heading-up / north-up circular radar
- Expandable San Francisco city map with teleport pins
- Settings drawer for camera, units, radar, atmosphere, audio, clean HUD, and the Map Tiles key

Public entry: `src/ui/index.ts`.

The API key is read from `VITE_GOOGLE_MAPS_API_KEY` or `localStorage` key `sf-bike.googleMapsApiKey`. UI reports key changes through callbacks; `main.ts` passes the key into the world.

### `src/types.ts`

Shared state and interfaces: `WorldState`, `BikeState`, `Landmark`, `TerrainHit`, and the runtime contracts used by `main.ts`. Prefer additive changes here so modules stay compatible.

## Runtime loop

1. `world.update` streams tiles when a key is configured.
2. `world.sampleTerrain` raycasts loaded tiles, then falls back to the procedural surface.
3. `bike.update` integrates input against that terrain hit.
4. `ui.update` renders HUD, radar, and map state.

If no Map Tiles API key is present, or tile startup fails, the fallback city stays visible and rideable.

## Module boundaries

- World features stay in `src/world/**`
- Bike features stay in `src/bike/**`
- UI features stay in `src/ui/**`
- Cross-cutting fields go in `src/types.ts` and are threaded through `src/main.ts`

Avoid editing another module’s internals. If a new shared field is required, add it to `src/types.ts` first.
