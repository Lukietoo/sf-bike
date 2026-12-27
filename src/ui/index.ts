import './styles.css';
import type { BikeState, Landmark, UiCallbacks, UiRuntime, WorldState } from '../types';

export { clearStoredApiKey, readConfiguredApiKey, storeApiKey } from './apiKey';

export function createUi(root: HTMLElement, callbacks: UiCallbacks): UiRuntime {
  root.innerHTML = `
    <section class="panel hud" aria-live="polite">
      <div class="brand">SF Bike</div>
      <div class="metric"><span>Speed</span><span data-hud="speed">0.0 mph</span></div>
      <div class="metric"><span>Grade</span><span data-hud="grade">0.0%</span></div>
      <div class="metric"><span>Elevation</span><span data-hud="elevation">0 m</span></div>
      <div class="location" data-hud="location">Embarcadero</div>
      <div class="status" data-hud="camera">Chase camera</div>
      <div class="status" data-hud="status"></div>
    </section>
    <section class="panel landmarks">
      <h2>Landmarks</h2>
      <div class="landmark-list" data-ui="landmarks"></div>
    </section>
    <section class="panel legend">
      <h2>Controls</h2>
      <div><strong>W / ↑</strong> pedal · <strong>S / ↓ / Space</strong> brake</div>
      <div><strong>A D / ← →</strong> steer · <strong>Shift</strong> sprint</div>
      <div><strong>C</strong> chase / first-person camera</div>
    </section>
    <section class="panel banner" data-ui="banner">
      <p>Ride the procedural city now, or add a Google Maps Map Tiles API key for photorealistic 3D.</p>
      <button type="button" data-ui="open-key">Add API key</button>
    </section>
    <section class="panel attribution" data-ui="attribution">
      Fallback terrain · no Google Maps content loaded
    </section>
    <div class="modal-backdrop" data-ui="modal">
      <form class="panel modal" data-ui="key-form">
        <h2>Google Maps Map Tiles API key</h2>
        <p>Enable the Map Tiles API in Google Cloud, then paste a key. It is stored only in this browser’s localStorage. You can also set <code>VITE_GOOGLE_MAPS_API_KEY</code>.</p>
        <input data-ui="key-input" type="password" autocomplete="off" placeholder="AIza…" />
        <div class="modal-actions">
          <button type="button" data-ui="clear-key">Use fallback</button>
          <button type="button" data-ui="close-key">Cancel</button>
          <button type="submit">Save key</button>
        </div>
      </form>
    </div>
  `;

  const speedEl = query(root, '[data-hud="speed"]');
  const gradeEl = query(root, '[data-hud="grade"]');
  const elevationEl = query(root, '[data-hud="elevation"]');
  const locationEl = query(root, '[data-hud="location"]');
  const cameraEl = query(root, '[data-hud="camera"]');
  const statusEl = query(root, '[data-hud="status"]');
  const landmarkList = query(root, '[data-ui="landmarks"]');
  const banner = query(root, '[data-ui="banner"]');
  const attribution = query(root, '[data-ui="attribution"]');
  const modal = query(root, '[data-ui="modal"]');
  const keyInput = query<HTMLInputElement>(root, '[data-ui="key-input"]');
  const form = query<HTMLFormElement>(root, '[data-ui="key-form"]');

  const openModal = () => {
    modal.classList.add('open');
    callbacks.onOpenApiKeyModal();
    keyInput.focus();
  };
  const closeModal = () => modal.classList.remove('open');

  query(root, '[data-ui="open-key"]').addEventListener('click', openModal);
  query(root, '[data-ui="close-key"]').addEventListener('click', closeModal);
  query(root, '[data-ui="clear-key"]').addEventListener('click', () => {
    callbacks.onClearApiKey();
    closeModal();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = keyInput.value.trim();
    if (value) {
      callbacks.onSubmitApiKey(value);
      keyInput.value = '';
      closeModal();
    }
  });

  let landmarkSignature = '';

  return {
    update(world: WorldState, bike: BikeState, landmarks: readonly Landmark[]) {
      speedEl.textContent = `${(bike.speed * 2.2369362920544).toFixed(1)} mph`;
      gradeEl.textContent = `${(bike.grade * 100).toFixed(1)}%`;
      elevationEl.textContent = `${bike.elevation.toFixed(1)} m`;
      const landmark = landmarks.find((entry) => entry.id === bike.nearestLandmarkId);
      locationEl.textContent = landmark ? landmark.name : 'San Francisco';
      cameraEl.textContent = bike.cameraMode === 'firstPerson' ? 'First-person camera' : 'Chase camera';
      statusEl.textContent = world.statusMessage ?? (world.mode === 'photorealistic' ? 'Photorealistic 3D Tiles' : 'Fallback terrain');

      banner.style.display = world.apiKeyConfigured && world.mode === 'photorealistic' ? 'none' : 'flex';

      if (world.mode === 'photorealistic') {
        const credits = world.attributions.length > 0 ? world.attributions.join(' · ') : 'Loading attributions…';
        attribution.innerHTML = `<strong>Google Maps</strong> · ${escapeHtml(credits)}`;
      } else {
        attribution.textContent = 'Fallback terrain · no Google Maps content loaded';
      }

      const signature = landmarks.map((entry) => entry.id).join('|');
      if (signature !== landmarkSignature) {
        landmarkSignature = signature;
        landmarkList.replaceChildren(
          ...landmarks.map((entry) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = entry.name;
            button.addEventListener('click', () => callbacks.onTeleport(entry.id));
            return button;
          }),
        );
      }
    },
    setApiKeyModalOpen(open: boolean) {
      modal.classList.toggle('open', open);
    },
    dispose() {
      root.replaceChildren();
    },
  };
}

function query<T extends Element = HTMLElement>(root: HTMLElement, selector: string): T {
  const element = root.querySelector(selector);
  if (!element) {
    throw new Error(`Missing UI element: ${selector}`);
  }
  return element as T;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
