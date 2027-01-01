import { describe, expect, it } from 'vitest';
import { LANDMARKS, landmarkEnu } from '../src/world/landmarks';
import { geodeticToLocal, landmarkLocal, SF_UI_ORIGIN } from '../src/ui/geo';
import {
  appendTrailPoint,
  BAY_BRIDGE_SPAN,
  bayBridgeSpanLocal,
  boundsFromPoints,
  coastlineLocal,
  GOLDEN_GATE_PARK,
  GOLDEN_GATE_SPAN,
  labelsOverlap,
  landmarkTooltipCopy,
  marinCoastlineLocal,
  northBadgePosition,
  parksLocal,
  placeLandmarkLabels,
  pointInPolygon,
  PRESIDIO_PARK,
  projectRadarPoint,
  createFollowLayout,
  createMinimapLayout,
  createTrailState,
  headingArrowPoints,
  headingUpArrowHeading,
  hitTestLandmark,
  isTeleportJump,
  landmarkPins,
  polylineLocal,
  projectToMap,
  radarCenter,
  roadArteriesLocal,
  SF_ROAD_ARTERIES,
  trailPointCount,
} from '../src/ui/minimap';
import {
  applyAtmosphere,
  applySound,
  ATMOSPHERE_EVENT,
  ATMOSPHERE_STORAGE_KEY,
  CLEAN_HUD_STORAGE_KEY,
  hydrateWorldPreferences,
  parseAtmosphere,
  parseCleanHud,
  parseRadarMode,
  parseSoundEnabled,
  RADAR_MODE_STORAGE_KEY,
  readAtmosphere,
  readCleanHud,
  readRadarMode,
  readSoundEnabled,
  SOUND_EVENT,
  SOUND_STORAGE_KEY,
  storeCleanHud,
  storeRadarMode,
  type KeyValueStore,
} from '../src/ui/settings';
import {
  cameraModeLabel,
  formatSpeedValue,
  metersPerSecondToKmh,
  metersPerSecondToMph,
  parseSpeedUnit,
  speedUnitLabel,
} from '../src/ui/telemetry';

describe('minimal speed readout', () => {
  it('formats mph and km/h from metres per second', () => {
    expect(metersPerSecondToMph(10)).toBeCloseTo(22.369362920544, 6);
    expect(metersPerSecondToKmh(10)).toBeCloseTo(36, 6);
    expect(formatSpeedValue(0, 'mph')).toBe('0.0');
    expect(formatSpeedValue(8.0467, 'mph')).toBe('18.0');
    expect(formatSpeedValue(10, 'kmh')).toBe('36.0');
    expect(formatSpeedValue(-0.22, 'mph')).toBe('0.5');
  });

  it('parses and labels persisted speed units', () => {
    expect(parseSpeedUnit('kmh')).toBe('kmh');
    expect(parseSpeedUnit('mph')).toBe('mph');
    expect(parseSpeedUnit(null)).toBe('mph');
    expect(speedUnitLabel('kmh')).toBe('km/h');
    expect(speedUnitLabel('mph')).toBe('mph');
  });

  it('labels camera modes for the subtle pill and settings toggle', () => {
    expect(cameraModeLabel('chase')).toBe('Third person');
    expect(cameraModeLabel('firstPerson')).toBe('First person');
  });
});

describe('map projection helpers', () => {
  it('puts landmarks where the world puts them, not metres away', () => {
    // The map used a flat-earth degrees-to-metres scale, which drifted up to ~19 m from the
    // world's ENU frame at Sutro Baths, so the rider dot and its landmark pin disagreed.
    for (const landmark of LANDMARKS) {
      const world = landmarkEnu(landmark);
      const map = landmarkLocal(landmark);
      expect(Math.hypot(map.x - world.x, map.z - world.z), landmark.id).toBeLessThan(0.5);
    }
  });

  it('places the Embarcadero origin at the local origin', () => {
    const origin = geodeticToLocal(SF_UI_ORIGIN.lat, SF_UI_ORIGIN.lon);
    expect(origin.x).toBeCloseTo(0, 6);
    expect(origin.z).toBeCloseTo(0, 6);
  });

  it('projects north upward and east to the right on the expanded city map', () => {
    const layout = createMinimapLayout(720, 640);
    const origin = projectToMap(0, 0, layout);
    const north = projectToMap(0, 800, layout);
    const east = projectToMap(800, 0, layout);

    expect(north.y).toBeLessThan(origin.y);
    expect(east.x).toBeGreaterThan(origin.x);
  });

  it('keeps every landmark on the expanded San Francisco map', () => {
    const layout = createMinimapLayout(720, 640, SF_UI_ORIGIN, 36, LANDMARKS);
    const pins = landmarkPins(LANDMARKS, layout, SF_UI_ORIGIN, { clampOffscreen: false });
    expect(pins).toHaveLength(LANDMARKS.length);
    expect(LANDMARKS.length).toBeGreaterThanOrEqual(11);
    for (const pin of pins) {
      expect(pin.map.x).toBeGreaterThan(0);
      expect(pin.map.x).toBeLessThan(layout.width);
      expect(pin.map.y).toBeGreaterThan(0);
      expect(pin.map.y).toBeLessThan(layout.height);
    }
  });

  it('places Hawk Hill on the Marin Headlands silhouette', () => {
    const hawkHill = LANDMARKS.find((landmark) => landmark.id === 'hawk-hill')!;
    expect(pointInPolygon(landmarkLocal(hawkHill), marinCoastlineLocal())).toBe(true);
  });

  it('places expanded-map labels without overlapping', () => {
    const layout = createMinimapLayout(840, 640, SF_UI_ORIGIN, 36, LANDMARKS);
    const pins = landmarkPins(LANDMARKS, layout, SF_UI_ORIGIN, { clampOffscreen: false });
    const labels = placeLandmarkLabels(pins, layout);
    expect(labels).toHaveLength(LANDMARKS.length);
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) {
        expect(labelsOverlap(labels[i]!, labels[j]!)).toBe(false);
      }
    }
    for (const pin of pins) {
      const label = labels.find((entry) => entry.id === pin.id)!;
      const nearestX = Math.min(Math.max(pin.map.x, label.x), label.x + label.width);
      const nearestY = Math.min(Math.max(pin.map.y, label.y), label.y + label.height);
      expect(Math.hypot(nearestX - pin.map.x, nearestY - pin.map.y)).toBeLessThan(18);
    }
  });

  it('centers the circular radar on the rider so a short ride stays visible', () => {
    const radar = createFollowLayout(168, 168, { x: 0, z: 0 }, SF_UI_ORIGIN, 1200, 10);
    const rider = projectToMap(0, 0, radar);
    const ahead = projectToMap(0, 180, radar);
    expect(Math.abs(rider.x - 84)).toBeLessThan(8);
    expect(Math.abs(rider.y - 84)).toBeLessThan(8);
    expect(rider.y - ahead.y).toBeGreaterThan(8);
  });

  it('hit-tests expanded-map landmark pins for teleport clicks', () => {
    const layout = createMinimapLayout(720, 640, SF_UI_ORIGIN, 36, LANDMARKS);
    const pins = landmarkPins(LANDMARKS, layout, SF_UI_ORIGIN, { clampOffscreen: false });
    const target = pins.find((pin) => pin.id === 'lombard')!;
    expect(hitTestLandmark(pins, target.map.x + 2, target.map.y - 1, 16)?.id).toBe('lombard');
    expect(hitTestLandmark(pins, 4, 4, 16)).toBeNull();
  });

  it('builds a north-up heading arrow that rotates toward east', () => {
    const north = headingArrowPoints({ x: 50, y: 50 }, 0, 10);
    const east = headingArrowPoints({ x: 50, y: 50 }, Math.PI / 2, 10);
    expect(north[0]!.y).toBeLessThan(50);
    expect(east[0]!.x).toBeGreaterThan(50);
  });

  it('records a breadcrumb trail and starts a new segment after a teleport', () => {
    let trail = createTrailState();
    trail = appendTrailPoint(trail, { x: 0, z: 0 });
    trail = appendTrailPoint(trail, { x: 2, z: 0 });
    expect(trailPointCount(trail)).toBe(1);
    trail = appendTrailPoint(trail, { x: 3.5, z: 0 });
    expect(trailPointCount(trail)).toBe(1);
    trail = appendTrailPoint(trail, { x: 5, z: 0 });
    expect(trailPointCount(trail)).toBe(2);

    trail = appendTrailPoint(trail, { x: 12, z: 0 });
    trail = appendTrailPoint(trail, { x: 24, z: 4 });
    expect(trail.segments).toHaveLength(1);
    expect(trailPointCount(trail)).toBe(4);

    expect(isTeleportJump({ x: 24, z: 4 }, { x: -5000, z: 1200 })).toBe(true);
    trail = appendTrailPoint(trail, { x: -5000, z: 1200 });
    expect(trail.segments).toHaveLength(2);
    expect(trail.segments[1]).toEqual([{ x: -5000, z: 1200 }]);
  });

  it('pads coastline bounds so the peninsula silhouette has margin', () => {
    const coast = coastlineLocal();
    const bounds = boundsFromPoints(coast, 700);
    expect(bounds.maxX - bounds.minX).toBeGreaterThan(8000);
    expect(bounds.maxZ - bounds.minZ).toBeGreaterThan(8000);
    const goldenGate = landmarkLocal(LANDMARKS.find((landmark) => landmark.id === 'golden-gate')!);
    expect(goldenGate.x).toBeGreaterThan(bounds.minX);
    expect(goldenGate.x).toBeLessThan(bounds.maxX);
  });
});

describe('heading-up radar rotation', () => {
  const layout = createFollowLayout(176, 176, { x: 0, z: 0 }, SF_UI_ORIGIN, 1200, 10);
  const center = radarCenter(layout);

  it('keeps north upward when the rider faces north', () => {
    const rider = projectRadarPoint(0, 0, layout, 0, 'heading-up');
    const north = projectRadarPoint(0, 180, layout, 0, 'heading-up');
    expect(Math.abs(rider.x - center.x)).toBeLessThan(2);
    expect(Math.abs(rider.y - center.y)).toBeLessThan(2);
    expect(north.y).toBeLessThan(rider.y);
    expect(Math.abs(north.x - rider.x)).toBeLessThan(2);
  });

  it('rotates the radar so the rider heading stays straight up', () => {
    const rider = projectRadarPoint(0, 0, layout, Math.PI / 2, 'heading-up');
    const east = projectRadarPoint(180, 0, layout, Math.PI / 2, 'heading-up');
    const north = projectRadarPoint(0, 180, layout, Math.PI / 2, 'heading-up');
    expect(east.y).toBeLessThan(rider.y);
    expect(Math.abs(east.x - rider.x)).toBeLessThan(3);
    expect(north.x).toBeLessThan(rider.x);
    expect(Math.abs(north.y - rider.y)).toBeLessThan(3);
  });

  it('leaves north-up projection unrotated', () => {
    const northUp = projectRadarPoint(180, 0, layout, Math.PI / 2, 'north-up');
    const projected = projectToMap(180, 0, layout);
    expect(northUp.x).toBeCloseTo(projected.x, 6);
    expect(northUp.y).toBeCloseTo(projected.y, 6);
  });

  it('points the heading-up rider arrow straight up', () => {
    expect(headingUpArrowHeading(Math.PI / 2, 'heading-up')).toBe(0);
    expect(headingUpArrowHeading(Math.PI / 2, 'north-up')).toBeCloseTo(Math.PI / 2, 6);
    const arrow = headingArrowPoints(center, headingUpArrowHeading(1.2, 'heading-up'), 10);
    expect(arrow[0]!.y).toBeLessThan(center.y);
    expect(Math.abs(arrow[0]!.x - center.x)).toBeLessThan(0.001);
  });

  it('orbits the N compass badge around the circular rim', () => {
    const north = northBadgePosition(layout, 0, 'heading-up');
    const eastHeading = northBadgePosition(layout, Math.PI / 2, 'heading-up');
    const southHeading = northBadgePosition(layout, Math.PI, 'heading-up');
    const northUp = northBadgePosition(layout, Math.PI / 2, 'north-up');
    const radius = Math.hypot(north.x - center.x, north.y - center.y);

    expect(north.y).toBeLessThan(center.y);
    expect(Math.abs(north.x - center.x)).toBeLessThan(0.001);
    expect(eastHeading.x).toBeLessThan(center.x);
    expect(Math.abs(eastHeading.y - center.y)).toBeLessThan(0.001);
    expect(southHeading.y).toBeGreaterThan(center.y);
    expect(northUp.y).toBeLessThan(center.y);
    expect(Math.abs(northUp.x - center.x)).toBeLessThan(0.001);
    expect(radius).toBeGreaterThan(60);
    expect(Math.hypot(eastHeading.x - center.x, eastHeading.y - center.y)).toBeCloseTo(radius, 6);
  });
});

describe('SF roads, parks, and bridges', () => {
  it('defines the six major arteries with projectable polylines', () => {
    expect(SF_ROAD_ARTERIES.map((road) => road.id)).toEqual([
      'embarcadero',
      'market',
      'van-ness',
      'lombard',
      'nineteenth',
      'great-highway',
    ]);
    const layout = createMinimapLayout(840, 640, SF_UI_ORIGIN, 36, LANDMARKS);
    for (const road of roadArteriesLocal()) {
      expect(road.points.length).toBeGreaterThanOrEqual(4);
      for (const point of road.points) {
        const mapped = projectToMap(point.x, point.z, layout);
        expect(Number.isFinite(mapped.x)).toBe(true);
        expect(Number.isFinite(mapped.y)).toBe(true);
      }
    }
  });

  it('places Golden Gate Park and the Presidio as distinct park polygons', () => {
    const parks = parksLocal();
    expect(parks.map((park) => park.id)).toEqual(['golden-gate-park', 'presidio']);
    const jfk = landmarkLocal(LANDMARKS.find((landmark) => landmark.id === 'jfk-promenade')!);
    const presidio = landmarkLocal(LANDMARKS.find((landmark) => landmark.id === 'presidio')!);
    expect(pointInPolygon(jfk, polylineLocal(GOLDEN_GATE_PARK.points))).toBe(true);
    expect(pointInPolygon(presidio, polylineLocal(PRESIDIO_PARK.points))).toBe(true);
    expect(pointInPolygon(jfk, polylineLocal(PRESIDIO_PARK.points))).toBe(false);
  });

  it('projects Golden Gate and Bay Bridge spans onto the city map', () => {
    const layout = createMinimapLayout(840, 640, SF_UI_ORIGIN, 36, LANDMARKS);
    expect(GOLDEN_GATE_SPAN.length).toBeGreaterThanOrEqual(3);
    expect(BAY_BRIDGE_SPAN.length).toBeGreaterThanOrEqual(4);
    const bay = bayBridgeSpanLocal();
    expect(bay[0]!.x).toBeGreaterThan(-200);
    expect(bay[bay.length - 1]!.x).toBeGreaterThan(bay[0]!.x + 2000);
    for (const point of [...bay, ...polylineLocal(GOLDEN_GATE_SPAN)]) {
      const mapped = projectToMap(point.x, point.z, layout);
      expect(mapped.x).toBeGreaterThan(0);
      expect(mapped.x).toBeLessThan(layout.width);
      expect(mapped.y).toBeGreaterThan(0);
      expect(mapped.y).toBeLessThan(layout.height);
    }
  });
});

describe('landmark hover tooltip and expanded map bounds', () => {
  it('hit-tests a hovered pin and returns its name and description', () => {
    const layout = createMinimapLayout(840, 640, SF_UI_ORIGIN, 36, LANDMARKS);
    const pins = landmarkPins(LANDMARKS, layout, SF_UI_ORIGIN, { clampOffscreen: false });
    const target = pins.find((pin) => pin.id === 'coit-tower')!;
    const hovered = hitTestLandmark(pins, target.map.x + 1, target.map.y + 1, 16);
    expect(hovered?.id).toBe('coit-tower');
    expect(landmarkTooltipCopy(hovered!)).toEqual({
      name: target.name,
      description: target.description,
    });
    expect(hitTestLandmark(pins, 8, 8, 16)).toBeNull();
  });

  it('keeps expanded-map labels inside the canvas without overlapping', () => {
    const layout = createMinimapLayout(840, 640, SF_UI_ORIGIN, 36, LANDMARKS);
    const pins = landmarkPins(LANDMARKS, layout, SF_UI_ORIGIN, { clampOffscreen: false });
    const labels = placeLandmarkLabels(pins, layout);
    expect(labels).toHaveLength(LANDMARKS.length);
    for (const pin of pins) {
      expect(pin.map.x).toBeGreaterThan(8);
      expect(pin.map.x).toBeLessThan(layout.width - 8);
      expect(pin.map.y).toBeGreaterThan(8);
      expect(pin.map.y).toBeLessThan(layout.height - 8);
    }
    for (const label of labels) {
      expect(label.x).toBeGreaterThanOrEqual(6);
      expect(label.y).toBeGreaterThanOrEqual(6);
      expect(label.x + label.width).toBeLessThanOrEqual(layout.width - 6);
      expect(label.y + label.height).toBeLessThanOrEqual(layout.height - 6);
    }
    for (let i = 0; i < labels.length; i += 1) {
      for (let j = i + 1; j < labels.length; j += 1) {
        expect(labelsOverlap(labels[i]!, labels[j]!)).toBe(false);
      }
    }
  });
});

describe('settings persistence and world events', () => {
  function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
    const data = new Map(Object.entries(initial));
    return {
      getItem(key) {
        return data.get(key) ?? null;
      },
      setItem(key, value) {
        data.set(key, value);
      },
    };
  }

  it('defaults radar mode to heading-up and persists north-up', () => {
    const store = memoryStore();
    expect(parseRadarMode(null)).toBe('heading-up');
    expect(readRadarMode(store)).toBe('heading-up');
    storeRadarMode('north-up', store);
    expect(store.getItem(RADAR_MODE_STORAGE_KEY)).toBe('north-up');
    expect(readRadarMode(store)).toBe('north-up');
  });

  it('persists atmosphere and dispatches sf-bike:atmosphere', () => {
    const store = memoryStore();
    const target = new EventTarget();
    const seen: string[] = [];
    target.addEventListener(ATMOSPHERE_EVENT, (event) => {
      seen.push(String((event as CustomEvent<string>).detail));
    });

    expect(parseAtmosphere('dusk')).toBe('dusk');
    expect(parseAtmosphere('goldenHour')).toBe('golden-hour');
    expect(parseAtmosphere('morningFog')).toBe('morning-fog');
    expect(parseAtmosphere('nope')).toBeNull();
    expect(readAtmosphere(store)).toBe('golden-hour');
    applyAtmosphere('morning-fog', store, target);
    expect(store.getItem(ATMOSPHERE_STORAGE_KEY)).toBe('morning-fog');
    expect(readAtmosphere(store)).toBe('morning-fog');
    expect(seen).toEqual(['morning-fog']);
  });

  it('persists bike audio and dispatches sf-bike:sound', () => {
    const store = memoryStore();
    const target = new EventTarget();
    const seen: boolean[] = [];
    target.addEventListener(SOUND_EVENT, (event) => {
      seen.push(Boolean((event as CustomEvent<boolean>).detail));
    });

    expect(parseSoundEnabled('off')).toBe(false);
    expect(readSoundEnabled(store)).toBe(true);
    applySound(false, store, target);
    expect(store.getItem(SOUND_STORAGE_KEY)).toBe('off');
    expect(readSoundEnabled(store)).toBe(false);
    expect(seen).toEqual([false]);
  });

  it('starts cinematic but remembers an explicit HUD preference', () => {
    const store = memoryStore();
    expect(readCleanHud(store)).toBe(true);
    expect(readCleanHud(null)).toBe(true);
    storeCleanHud(false, store);
    expect(readCleanHud(store)).toBe(false);
    storeCleanHud(true, store);
    expect(readCleanHud(store)).toBe(true);
  });

  it('persists clean HUD and hydrates saved atmosphere and sound on load', () => {
    const store = memoryStore({
      [ATMOSPHERE_STORAGE_KEY]: 'dusk',
      [SOUND_STORAGE_KEY]: 'off',
      [CLEAN_HUD_STORAGE_KEY]: 'on',
      [RADAR_MODE_STORAGE_KEY]: 'north-up',
    });
    const target = new EventTarget();
    const atmosphere: string[] = [];
    const sound: boolean[] = [];
    target.addEventListener(ATMOSPHERE_EVENT, (event) => {
      atmosphere.push(String((event as CustomEvent<string>).detail));
    });
    target.addEventListener(SOUND_EVENT, (event) => {
      sound.push(Boolean((event as CustomEvent<boolean>).detail));
    });

    expect(parseCleanHud('on')).toBe(true);
    storeCleanHud(true, store);
    expect(readCleanHud(store)).toBe(true);

    const prefs = hydrateWorldPreferences(store, target);
    expect(prefs.atmosphere).toBe('dusk');
    expect(prefs.soundEnabled).toBe(false);
    expect(prefs.radarMode).toBe('north-up');
    expect(prefs.cleanHud).toBe(true);
    expect(atmosphere).toEqual(['dusk']);
    expect(sound).toEqual([false]);
  });

  it('does not dispatch atmosphere or sound on load when nothing is saved', () => {
    const store = memoryStore();
    const target = new EventTarget();
    let events = 0;
    target.addEventListener(ATMOSPHERE_EVENT, () => {
      events += 1;
    });
    target.addEventListener(SOUND_EVENT, () => {
      events += 1;
    });
    const prefs = hydrateWorldPreferences(store, target);
    expect(prefs.atmosphereSaved).toBe(false);
    expect(prefs.soundSaved).toBe(false);
    expect(events).toBe(0);
  });
});
