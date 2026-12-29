# SF Bike

Ride a 1:1 San Francisco in the browser. SF Bike is a Three.js cycling simulator that streams Google Photorealistic 3D Tiles when a Map Tiles API key is available, and otherwise drops you straight into a procedural city with the Ferry Building, Golden Gate Bridge, Coit Tower, Painted Ladies, and the downtown skyline.

The ride is built as a modular graphics and simulation project: hill-grade bike physics, an animated third-person cyclist, a first-person cockpit, a GTA-style heading-up radar, and an expandable city map with 12 landmarks.

## Highlights

- **Photorealistic SF or instant fallback.** Google Photorealistic 3D Tiles load with a Map Tiles API key. With no key, a procedural San Francisco is rideable immediately, including water, hills, named road corridors, and landmark silhouettes.
- **Hill-grade cycling.** Pedal, sprint, brake, and steer across sampled terrain. The chase camera follows an animated cyclist on a spoked road bike; first-person view shows the cockpit and handlebars.
- **GTA-style radar and city map.** The bottom-left radar defaults to heading-up with an orbiting `N` badge. Press `M` for the full city map with roads, parks, hover tooltips, a glowing ride trail, and click-to-teleport landmarks.
- **SF atmosphere and bike audio.** Golden Hour, Daylight, Morning Fog, and Dusk restyle sky, lighting, and fog. Procedural wind, freehub coasting, and a handlebar bell run through the Web Audio API after the first click or keypress.

## Quick start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. The procedural city works with no API key.

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

`npm run build` writes a static production bundle to `dist/`. Serve that folder from any static host.

## Controls

| Input | Action |
| --- | --- |
| W / ↑ | Pedal |
| S / ↓ | Brake |
| Space | Brake |
| A D / ← → | Steer |
| Shift | Sprint |
| V | Toggle third-person / first-person camera |
| Mouse drag | Look around |
| M | Open / close the city map |
| H | Clean HUD |
| B | Bike bell |
| Esc | Settings, or close the map |

On touch devices, hold Pedal or Brake and the steer arrows; drag the ride view to look around. Settings remains reachable in Cinematic mode.

Click the radar to open the city map. Click a landmark pin to teleport onto rideable terrain. Opening the map or settings releases ride controls so the bike can coast; press a ride key again after closing to resume control.

## Photorealistic 3D Tiles

The procedural fallback is the default: this is not footage or photorealistic city data.

**Personal evaluation (no direct Google Cloud billing):**
1. Create a [Cesium ion Community / evaluation account](https://cesium.com/platform/cesium-ion/pricing/). Do not add a payment method or upgrade to a paid plan.
2. Add **Google Photorealistic 3D Tiles** (asset 2275207) from [Asset Depot](https://ion.cesium.com/assetdepot). Create a read-only access token restricted to that asset and your application origin in [Access Tokens](https://ion.cesium.com/tokens).
3. Open Settings → Real city imagery, select Cesium ion, paste the restricted token and save. Or use `VITE_CESIUM_ION_ACCESS_TOKEN` in your **local** .env, never commit it or deploy with it. Streaming is subject to account eligibility, evaluation limits and [content terms](https://cesium.com/legal/terms-for-google/).

The existing direct Google option requires a billing-enabled Map Tiles API project. It is only for users who independently approve that cost. The app never creates accounts, enables billing, or upgrades a plan. Clear the local token to return to procedural demo mode. Do not deploy a personal evaluation token to a public portfolio; use a compliant licensed configuration if publishing.

Google Maps and Cesium ion credits are visible when live imagery is displayed. The fictional city map is hidden in photorealistic mode and the rider/bicycle are separately identified as simulation. Live tiles are streamed; do not download, prefetch, or package provider tile data. A promotional clip with real tiles must comply with the provider [video guidelines](https://developers.google.com/maps/documentation/tile/policies#video_creation_featuring_map_tiles_api), including visible credits and the 30-second limit.

## Architecture

Shared contracts live in `src/types.ts`. `src/main.ts` is the composition root: it owns the renderer, animation loop, teleport wiring, and API-key handoff.

| Module | Responsibility |
| --- | --- |
| `src/world/` | Tiles streaming, procedural fallback city, ENU coordinates, terrain queries, sky/atmosphere, landmarks |
| `src/bike/` | Input, hill-grade physics, chase / first-person cameras, cyclist and bike meshes, procedural audio |
| `src/ui/` | Minimal HUD, heading-up radar, expandable city map, Settings drawer, API key form |
| `src/main.ts` | Scene setup, frame loop, module composition |
| `src/types.ts` | Shared state and runtime interfaces |

Settings talks to the rest of the app through browser storage and window events:

- Time of day: `sf-bike.atmosphere` and `sf-bike:atmosphere`
- Bike audio: `sf-bike.sound` and `sf-bike:sound`

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the local ENU frame, module boundaries, and runtime loop.

## Project scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Typecheck and emit a static production build |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Run the TypeScript checker |
| `npm test` | Run the Vitest suite |
