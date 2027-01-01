import './styles.css';
import type { BikeState, Landmark, UiCallbacks, TilesProvider, UiRuntime, WorldState } from '../types';
import { createMapView } from './minimapView';
import {
  applyAtmosphere,
  applySound,
  ATMOSPHERE_PRESETS,
  hydrateWorldPreferences,
  radarModeLabel,
  storeCleanHud,
  storeRadarMode,
  type AtmospherePreset,
  type RadarMode,
} from './settings';
import {
  cameraModeLabel,
  formatSpeedValue,
  isTypingTarget,
  readSpeedUnit,
  speedUnitLabel,
  storeSpeedUnit,
  type SpeedUnit,
} from './telemetry';

export { clearStoredApiKey, readConfiguredTileAccess, storeApiKey } from './apiKey';

export function createUi(root: HTMLElement, callbacks: UiCallbacks): UiRuntime {
  root.innerHTML = `
    <div class="speed-readout" aria-live="polite">
      <span data-hud="speed">0.0</span>
      <small data-hud="speed-unit">mph</small>
    </div>
    <div class="camera-pill" data-hud="camera">Third person</div>

    <button type="button" class="gear-button" data-ui="open-settings" aria-label="Open settings">
      <span aria-hidden="true">⚙</span>
    </button>
    <button type="button" class="key-pill" data-ui="key-pill" hidden>Enable real imagery</button>

    <button type="button" class="radar" data-ui="radar-button" aria-label="Open San Francisco map">
      <canvas data-ui="radar" width="168" height="168"></canvas>
    </button>

    <div class="touch-ride-controls" role="group" aria-label="Touch ride controls">
      <div class="touch-steer">
        <button type="button" data-ride-control="KeyA" aria-label="Steer left">←</button>
        <button type="button" data-ride-control="KeyD" aria-label="Steer right">→</button>
      </div>
      <div class="touch-drive">
        <button type="button" data-ride-control="KeyS" aria-label="Brake">Brake</button>
        <button type="button" data-ride-control="KeyW" aria-label="Pedal">Pedal</button>
      </div>
    </div>

    <div class="map-overlay" data-ui="map-overlay" hidden>
      <div class="map-sheet">
        <div class="map-sheet-head">
          <div>
            <div class="eyebrow">San Francisco</div>
            <h2>City map</h2>
          </div>
          <button type="button" class="icon-button" data-ui="close-map" aria-label="Close map">×</button>
        </div>
        <div class="map-stage">
          <canvas data-ui="expanded-map" width="840" height="720" aria-label="Interactive San Francisco map"></canvas>
          <div class="map-tooltip" data-ui="map-tooltip" hidden></div>
        </div>
        <p class="map-help">Hover a landmark for details · Click to teleport · M or Esc to close</p>
      </div>
    </div>

    <div class="settings-overlay" data-ui="settings" hidden>
      <aside class="settings-sheet" role="dialog" aria-labelledby="settings-title">
        <div class="settings-head">
          <div>
            <div class="eyebrow">SF Bike</div>
            <h2 id="settings-title">Settings</h2>
          </div>
          <button type="button" class="icon-button" data-ui="close-settings" aria-label="Close settings">×</button>
        </div>

        <section class="settings-block">
          <h3>Camera</h3>
          <div class="segmented" data-ui="camera-toggle">
            <button type="button" data-camera="chase">Third person</button>
            <button type="button" data-camera="firstPerson">First person</button>
          </div>
        </section>

        <section class="settings-block">
          <h3>Speed units</h3>
          <div class="segmented" data-ui="unit-toggle">
            <button type="button" data-unit="mph">mph</button>
            <button type="button" data-unit="kmh">km/h</button>
          </div>
        </section>

        <section class="settings-block">
          <h3>Radar</h3>
          <div class="segmented" data-ui="radar-toggle">
            <button type="button" data-radar="heading-up">Heading-up</button>
            <button type="button" data-radar="north-up">North-up</button>
          </div>
        </section>

        <section class="settings-block">
          <h3>Time of day</h3>
          <div class="segmented wrap" data-ui="atmosphere-toggle">
            ${ATMOSPHERE_PRESETS.map(
              (preset) => `<button type="button" data-atmosphere="${preset.id}">${preset.label}</button>`,
            ).join('')}
          </div>
        </section>

        <section class="settings-block">
          <h3>Bike audio</h3>
          <div class="segmented" data-ui="sound-toggle">
            <button type="button" data-sound="on">On</button>
            <button type="button" data-sound="off">Off</button>
          </div>
        </section>

        <section class="settings-block">
          <h3>Clean HUD</h3>
          <div class="segmented" data-ui="clean-hud-toggle">
            <button type="button" data-clean-hud="off">Show HUD</button>
            <button type="button" data-clean-hud="on">Cinematic</button>
          </div>
          <p class="settings-note">Cinematic is the default. Press H or use Settings to show or hide ride labels.</p>
        </section>

        <section class="settings-block">
          <h3>Controls</h3>
          <dl class="controls-list">
            <div><dt>W / ↑</dt><dd>Pedal</dd></div>
            <div><dt>S / ↓ / Space</dt><dd>Brake</dd></div>
            <div><dt>A D / ← →</dt><dd>Steer</dd></div>
            <div><dt>Shift</dt><dd>Sprint</dd></div>
            <div><dt>V</dt><dd>Toggle camera</dd></div>
            <div><dt>B</dt><dd>Bike bell</dd></div>
            <div><dt>Mouse or touch drag</dt><dd>Look around</dd></div>
            <div><dt>Touch</dt><dd>Hold Pedal, Brake, or steer arrows</dd></div>
            <div><dt>H</dt><dd>Clean HUD</dd></div>
            <div><dt>M</dt><dd>Open / close city map</dd></div>
            <div><dt>Esc</dt><dd>Settings, or close map</dd></div>
          </dl>
        </section>

        <section class="settings-block" data-ui="api-section">
          <h3>Real city imagery</h3>
          <div class="mode-status">
            <span class="status-dot" data-ui="tiles-dot"></span>
            <div>
              <strong data-ui="tiles-mode">Demo / fallback mode</strong>
              <p data-ui="tiles-copy">The procedural city is rideable without a key.</p>
            </div>
          </div>
          <form data-ui="key-form">
            <label class="field-label" for="sf-bike-provider">Imagery access</label>
            <select id="sf-bike-provider" data-ui="key-provider">
              <option value="cesium">Cesium ion (free evaluation)</option>
              <option value="google">Google Maps API (billing required)</option>
            </select>
            <p class="settings-note" data-ui="provider-help"></p>
            <label class="field-label" for="sf-bike-api-key" data-ui="key-label">Access token</label>
            <input id="sf-bike-api-key" data-ui="key-input" type="password" autocomplete="off" />
            <p class="settings-note">Use a restricted browser token; it stays in this browser. Live tiles send requests to your chosen provider. No account or billing is created by SF Bike.</p>
            <div class="settings-actions">
              <button type="button" data-ui="clear-key">Clear key</button>
              <button type="submit">Save key</button>
            </div>
          </form>
        </section>
      </aside>
    </div>

    <div class="attribution" data-ui="attribution">Fallback terrain</div>
  `;

  const speedEl = query(root, '[data-hud="speed"]');
  const speedUnitEl = query(root, '[data-hud="speed-unit"]');
  const cameraEl = query(root, '[data-hud="camera"]');
  const keyPill = query<HTMLButtonElement>(root, '[data-ui="key-pill"]');
  const radarCanvas = query<HTMLCanvasElement>(root, '[data-ui="radar"]');
  const expandedCanvas = query<HTMLCanvasElement>(root, '[data-ui="expanded-map"]');
  const tooltip = query(root, '[data-ui="map-tooltip"]');
  const mapOverlay = query(root, '[data-ui="map-overlay"]');
  const settingsOverlay = query(root, '[data-ui="settings"]');
  const attribution = query(root, '[data-ui="attribution"]');
  const radarButton = query<HTMLButtonElement>(root, '[data-ui="radar-button"]');
  const keyInput = query<HTMLInputElement>(root, '[data-ui="key-input"]');
  const keyProvider = query<HTMLSelectElement>(root, '[data-ui="key-provider"]');
  const keyLabel = query(root, '[data-ui="key-label"]');
  const providerHelp = query(root, '[data-ui="provider-help"]');
  const form = query<HTMLFormElement>(root, '[data-ui="key-form"]');
  const tilesDot = query(root, '[data-ui="tiles-dot"]');
  const tilesMode = query(root, '[data-ui="tiles-mode"]');
  const tilesCopy = query(root, '[data-ui="tiles-copy"]');
  const apiSection = query(root, '[data-ui="api-section"]');
  const cameraButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-camera]')];
  const unitButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-unit]')];
  const radarButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-radar]')];
  const atmosphereButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-atmosphere]')];
  const soundButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-sound]')];
  const cleanHudButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-clean-hud]')];

  const prefs = hydrateWorldPreferences();
  let speedUnit: SpeedUnit = readSpeedUnit();
  let cameraMode: BikeState['cameraMode'] = 'chase';
  let radarMode: RadarMode = prefs.radarMode;
  let atmosphere: AtmospherePreset = prefs.atmosphere;
  let soundEnabled = prefs.soundEnabled;
  let cleanHud = prefs.cleanHud;
  let mapOpen = false;
  let settingsOpen = false;
  let showingRealTiles = false;
  let initialProvider = true;
  let attributionKey = '';
  const syncProviderHelp = () => {
    const isIon = keyProvider.value === 'cesium';
    keyLabel.textContent = isIon ? 'Cesium ion access token' : 'Map Tiles API key';
    keyInput.placeholder = isIon ? 'Paste restricted token' : 'AIza…';
    providerHelp.textContent = isIon
      ? 'For personal testing: add Google Photorealistic 3D Tiles to a free Cesium ion account and restrict the token to that asset. Stay within its evaluation quota.'
      : 'Direct Google Maps access requires a billing-enabled Map Tiles API project. Only use if you have approved its charges.';
  };
  keyProvider.addEventListener('change', syncProviderHelp);
  syncProviderHelp();

  const mapView = createMapView(
    radarCanvas,
    expandedCanvas,
    tooltip,
    () => setMapOpen(true),
    (landmarkId) => {
      callbacks.onTeleport(landmarkId);
      setMapOpen(false);
    },
    radarMode,
  );

  const setMapOpen = (open: boolean) => {
    if (open && showingRealTiles) return;
    mapOpen = open;
    mapOverlay.hidden = !open;
    mapOverlay.classList.toggle('open', open);
    root.classList.toggle('map-open', open);
    mapView.setExpanded(open);
    if (open) {
      setSettingsOpen(false);
    }
    callbacks.onRideControlsBlocked(mapOpen || settingsOpen);
  };

  const setSettingsOpen = (open: boolean, focusApi = false) => {
    settingsOpen = open;
    settingsOverlay.hidden = !open;
    settingsOverlay.classList.toggle('open', open);
    root.classList.toggle('settings-open', open);
    if (open) {
      setMapOpen(false);
      callbacks.onOpenApiKeyModal();
      if (focusApi) {
        apiSection.scrollIntoView({ block: 'nearest' });
        keyInput.focus();
      }
    }
    callbacks.onRideControlsBlocked(mapOpen || settingsOpen);
  };

  const setCleanHud = (enabled: boolean) => {
    cleanHud = enabled;
    storeCleanHud(enabled);
    root.classList.toggle('clean-hud', enabled);
    syncCleanHudButtons();
  };

  const syncUnitButtons = () => {
    for (const button of unitButtons) {
      button.classList.toggle('active', button.dataset.unit === speedUnit);
    }
    speedUnitEl.textContent = speedUnitLabel(speedUnit);
  };

  const syncCameraButtons = () => {
    for (const button of cameraButtons) {
      button.classList.toggle('active', button.dataset.camera === cameraMode);
    }
    cameraEl.textContent = cameraModeLabel(cameraMode);
  };

  const syncRadarButtons = () => {
    for (const button of radarButtons) {
      button.classList.toggle('active', button.dataset.radar === radarMode);
    }
    radarCanvas.setAttribute('aria-label', `Open San Francisco map, ${radarModeLabel(radarMode)} radar`);
  };

  const syncAtmosphereButtons = () => {
    for (const button of atmosphereButtons) {
      button.classList.toggle('active', button.dataset.atmosphere === atmosphere);
    }
  };

  const syncSoundButtons = () => {
    for (const button of soundButtons) {
      const enabled = button.dataset.sound === 'on';
      button.classList.toggle('active', enabled === soundEnabled);
    }
  };

  const syncCleanHudButtons = () => {
    for (const button of cleanHudButtons) {
      const enabled = button.dataset.cleanHud === 'on';
      button.classList.toggle('active', enabled === cleanHud);
    }
  };

  query(root, '[data-ui="open-settings"]').addEventListener('click', () => setSettingsOpen(true));
  query(root, '[data-ui="close-settings"]').addEventListener('click', () => setSettingsOpen(false));
  query(root, '[data-ui="close-map"]').addEventListener('click', () => setMapOpen(false));
  keyPill.addEventListener('click', () => setSettingsOpen(true, true));
  settingsOverlay.addEventListener('click', (event) => {
    if (event.target === settingsOverlay) {
      setSettingsOpen(false);
    }
  });
  mapOverlay.addEventListener('click', (event) => {
    if (event.target === mapOverlay) {
      setMapOpen(false);
    }
  });

  for (const button of unitButtons) {
    button.addEventListener('click', () => {
      const next = button.dataset.unit === 'kmh' ? 'kmh' : 'mph';
      speedUnit = next;
      storeSpeedUnit(next);
      syncUnitButtons();
    });
  }

  for (const button of cameraButtons) {
    button.addEventListener('click', () => {
      const next = button.dataset.camera === 'firstPerson' ? 'firstPerson' : 'chase';
      callbacks.onSetCameraMode(next);
    });
  }

  for (const button of radarButtons) {
    button.addEventListener('click', () => {
      radarMode = button.dataset.radar === 'north-up' ? 'north-up' : 'heading-up';
      storeRadarMode(radarMode);
      mapView.setRadarMode(radarMode);
      syncRadarButtons();
    });
  }

  for (const button of atmosphereButtons) {
    button.addEventListener('click', () => {
      const next = atmosphereButtonsValue(button.dataset.atmosphere);
      atmosphere = next;
      applyAtmosphere(next);
      syncAtmosphereButtons();
    });
  }

  for (const button of soundButtons) {
    button.addEventListener('click', () => {
      soundEnabled = button.dataset.sound !== 'off';
      applySound(soundEnabled);
      syncSoundButtons();
    });
  }

  for (const button of cleanHudButtons) {
    button.addEventListener('click', () => {
      setCleanHud(button.dataset.cleanHud === 'on');
    });
  }

  query(root, '[data-ui="clear-key"]').addEventListener('click', () => {
    callbacks.onClearApiKey();
    keyInput.value = '';
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = keyInput.value.trim();
    if (value) {
      callbacks.onSubmitApiKey(value, keyProvider.value as TilesProvider);
      keyInput.value = '';
    }
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) {
      return;
    }
    if (event.code === 'Escape') {
      event.preventDefault();
      if (mapOpen) {
        setMapOpen(false);
        return;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (!isTypingTarget(event.target)) {
        setSettingsOpen(true);
      }
      return;
    }
    if (isTypingTarget(event.target)) {
      return;
    }
    if (event.code === 'KeyM') {
      event.preventDefault();
      setMapOpen(!mapOpen);
      return;
    }
    if (event.code === 'KeyH') {
      event.preventDefault();
      setCleanHud(!cleanHud);
    }
  };

  window.addEventListener('keydown', onKeyDown);
  root.classList.toggle('clean-hud', cleanHud);
  mapView.setRadarMode(radarMode);
  syncUnitButtons();
  syncCameraButtons();
  syncRadarButtons();
  syncAtmosphereButtons();
  syncSoundButtons();
  syncCleanHudButtons();

  return {
    update(world: WorldState, bike: BikeState, landmarks: readonly Landmark[]) {
      cameraMode = bike.cameraMode;
      speedEl.textContent = formatSpeedValue(bike.speed, speedUnit);
      speedUnitEl.textContent = speedUnitLabel(speedUnit);
      syncCameraButtons();

      const showKeyPill = !world.apiKeyConfigured;
      keyPill.hidden = !showKeyPill;

      const photoreal = world.mode === 'photorealistic';
      const loading = photoreal && !world.tilesReady;
      showingRealTiles = photoreal && world.tilesReady;
      if (initialProvider) {
        keyProvider.value = world.tilesProvider;
        syncProviderHelp();
        initialProvider = false;
      }
      // Google imagery must not be shown alongside the fictional map.
      radarButton.hidden = showingRealTiles;
      root.classList.toggle('real-imagery', showingRealTiles);
      if (showingRealTiles && mapOpen) setMapOpen(false);
      tilesDot.className = `status-dot ${photoreal ? (loading ? 'loading' : 'live') : 'demo'}`;
      tilesMode.textContent = showingRealTiles ? 'Real San Francisco imagery'
        : loading ? 'Loading real imagery' : 'Procedural demo';
      tilesCopy.textContent = showingRealTiles
        ? 'Live map imagery. The bicycle and rider are simulated.'
        : world.apiKeyConfigured
          ? world.statusMessage ?? 'Imagery is unavailable; check access or clear token.'
          : 'The current city is procedural. Add a token to ride with real 3D imagery.';

      const nextAttribution = showingRealTiles
        ? `${world.tilesProvider}:${world.attributions.join(' · ')}`
        : (world.statusMessage ?? 'San Francisco · Procedural city');
      if (nextAttribution !== attributionKey) {
        attributionKey = nextAttribution;
        if (showingRealTiles) {
          const credits = world.attributions.length > 0 ? world.attributions.join(' · ') : 'Loading data credits…';
          const ion = world.tilesProvider === 'cesium' ? '<img src="/attribution/cesium-ion.svg" alt="Cesium ion">' : '';
          attribution.innerHTML = `<img src="/attribution/google-maps.svg" alt="Google Maps">${ion}<span>${escapeHtml(credits)} · Bike and rider: simulation</span>`;
        } else {
          attribution.textContent = nextAttribution;
        }
      }

      if (!showingRealTiles) mapView.update(bike.position, bike.heading, landmarks, world.origin);
    },
    setApiKeyModalOpen(open: boolean) {
      setSettingsOpen(open, open);
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      mapView.dispose();
      root.replaceChildren();
    },
  };
}

function atmosphereButtonsValue(value: string | undefined): AtmospherePreset {
  if (value === 'daylight' || value === 'morning-fog' || value === 'dusk' || value === 'golden-hour') {
    return value;
  }
  return 'golden-hour';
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
