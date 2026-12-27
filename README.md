# SF Bike

A browser cycling simulator for San Francisco. The app is a Vite + TypeScript + Three.js project that can stream Google Photorealistic 3D Tiles or run immediately on a procedural fallback city.

## Run

```bash
npm install
npm run dev
```

Then open the local URL printed by Vite. Use WASD or the arrow keys to ride, Shift to sprint, and C to toggle the camera.

```bash
npm run build
npm run typecheck
npm test
```

## Photorealistic 3D Tiles

The fallback world is rideable with no key. For Google’s photorealistic mesh:

1. Create a Google Cloud project with billing enabled.
2. Enable the **Map Tiles API** (`tile.googleapis.com`).
3. Create an API key and restrict it to the Map Tiles API.
4. Either copy `.env.example` to `.env` and set `VITE_GOOGLE_MAPS_API_KEY`, or paste the key into the in-app setup modal. Runtime keys are stored in `localStorage`.

Google requires on-screen **Google Maps** attribution and the tile copyright strings. The HUD shows those credits whenever photorealistic tiles are active.

## Controls

| Input | Action |
| --- | --- |
| W / Arrow Up | Pedal |
| S / Arrow Down / Space | Brake |
| A D / Arrow Left Right | Steer |
| Shift | Sprint |
| C | Chase / first-person camera |

Landmark buttons teleport to the Embarcadero, Golden Gate Bridge, Lombard Street, Twin Peaks, Alamo Square, and Mission Dolores.

## Project layout

See [ARCHITECTURE.md](./ARCHITECTURE.md) for module ownership. In short:

- `src/world` — tiles, fallback terrain, coordinates, landmarks, sky
- `src/bike` — controller, physics, camera, bike mesh
- `src/ui` — HUD, landmark selector, API key modal
- `src/types.ts` — shared state and interfaces
