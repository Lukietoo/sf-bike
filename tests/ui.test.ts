import { describe, expect, it } from 'vitest';
import { LANDMARKS } from '../src/world/landmarks';
import { geodeticToLocal, landmarkLocal, SF_UI_ORIGIN } from '../src/ui/geo';
import {
  appendTrailPoint,
  boundsFromPoints,
  coastlineLocal,
  labelsOverlap,
  marinCoastlineLocal,
  placeLandmarkLabels,
  pointInPolygon,
  createFollowLayout,
  createMinimapLayout,
  createTrailState,
  headingArrowPoints,
  hitTestLandmark,
  isTeleportJump,
  landmarkPins,
  projectToMap,
  trailPointCount,
} from '../src/ui/minimap';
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
