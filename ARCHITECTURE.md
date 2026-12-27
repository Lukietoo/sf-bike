# Architecture

SF Bike is split so world, bike, and UI work can land on separate feature branches with few merge conflicts. Shared contracts live in `src/types.ts`. `src/main.ts` is the only composition root.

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
- Procedural fallback ground, water, grid, and landmark markers
- ENU / ECEF / geodetic conversion
- Raycast and analytic ground-height plus surface-normal queries
- Sky, lighting, fog
- Landmark presets and teleport poses

Public entry: `src/world/index.ts`.

Do not import `src/bike` or `src/ui` from this folder.

### `src/bike`

Owns the rideable bicycle:

- Keyboard controller
- Hill-grade physics
- Chase / first-person camera
- Bike and handlebar mesh

Public entry: `src/bike/index.ts`.

The bike receives a `TerrainHit` from the outside. It must not load tiles or write HUD DOM.

### `src/ui`

Owns the overlay:

- Speed, grade, elevation, location HUD
- Landmark teleport selector
- Controls legend
- API key banner and modal
- Google Maps attribution strip

Public entry: `src/ui/index.ts`.

The API key is read from `VITE_GOOGLE_MAPS_API_KEY` or `localStorage` key `sf-bike.googleMapsApiKey`. UI reports key changes through callbacks; `main.ts` passes the key into the world.

### `src/types.ts`

Shared state and interfaces: `WorldState`, `BikeState`, `Landmark`, `TerrainHit`, and the runtime contracts used by `main.ts`. Prefer additive changes here so parallel branches stay compatible.

## Runtime loop

1. `world.update` streams tiles when a key is configured.
2. `world.sampleTerrain` raycasts loaded tiles, then falls back to the procedural surface.
3. `bike.update` integrates input against that terrain hit.
4. `ui.update` renders HUD state.

If no Map Tiles API key is present, or tile startup fails, the fallback city stays visible and rideable.

## Parallel work

- World features: stay in `src/world/**`
- Bike features: stay in `src/bike/**`
- UI features: stay in `src/ui/**`
- Cross-cutting fields: add them to `src/types.ts` and thread them through `src/main.ts`

Avoid editing another module’s internals. If a new shared field is required, add it to `src/types.ts` first.
