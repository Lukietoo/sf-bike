import type { GeoPoint, Landmark, Vec3 } from '../types';
import { geodeticToLocal, landmarkLocal, planarDistance, riderLocal, SF_UI_ORIGIN } from './geo';

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface TrailPoint {
  x: number;
  z: number;
}

export interface TrailState {
  segments: TrailPoint[][];
  last: TrailPoint | null;
}

export interface LandmarkPin {
  id: string;
  name: string;
  description: string;
  map: MapPoint;
  local: { x: number; z: number };
}

export interface MinimapLayout {
  width: number;
  height: number;
  padding: number;
  bounds: MapBounds;
}

/** Simplified San Francisco peninsula coastline, clockwise from the Golden Gate. */
export const SF_COASTLINE: ReadonlyArray<readonly [lat: number, lon: number]> = [
  [37.8102, -122.4774],
  [37.8068, -122.4688],
  [37.8056, -122.4646],
  [37.8048, -122.4564],
  [37.8068, -122.4472],
  [37.8082, -122.4376],
  [37.8088, -122.4292],
  [37.8094, -122.4216],
  [37.8096, -122.4152],
  [37.8076, -122.4094],
  [37.8038, -122.4036],
  [37.7992, -122.3978],
  [37.7955, -122.3932],
  [37.7896, -122.3884],
  [37.7832, -122.3872],
  [37.7784, -122.3886],
  [37.7746, -122.3854],
  [37.7712, -122.3822],
  [37.7674, -122.3868],
  [37.7618, -122.3834],
  [37.7556, -122.3812],
  [37.7492, -122.3796],
  [37.7434, -122.3772],
  [37.7376, -122.3724],
  [37.7318, -122.3648],
  [37.7266, -122.3576],
  [37.7224, -122.3642],
  [37.7188, -122.3728],
  [37.7142, -122.3794],
  [37.7096, -122.3856],
  [37.7068, -122.3948],
  [37.7074, -122.4126],
  [37.7086, -122.4348],
  [37.7098, -122.4566],
  [37.7114, -122.4788],
  [37.7148, -122.4988],
  [37.7226, -122.5104],
  [37.7348, -122.5148],
  [37.7486, -122.5162],
  [37.7624, -122.5166],
  [37.7748, -122.5154],
  [37.7822, -122.5142],
  [37.7888, -122.5088],
  [37.7946, -122.5002],
  [37.8002, -122.4904],
  [37.8054, -122.4828],
  [37.8102, -122.4774],
];

/** Marin Headlands silhouette north of the Golden Gate, including Hawk Hill. */
export const SF_MARIN_COASTLINE: ReadonlyArray<readonly [lat: number, lon: number]> = [
  [37.8388, -122.4688],
  [37.8426, -122.4864],
  [37.8402, -122.5068],
  [37.8324, -122.5188],
  [37.8226, -122.5164],
  [37.8158, -122.5022],
  [37.8174, -122.4846],
  [37.8268, -122.4706],
  [37.8388, -122.4688],
];

/** Thin Golden Gate span so the bridge landmark sits on the crossing. */
export const GOLDEN_GATE_SPAN: ReadonlyArray<readonly [lat: number, lon: number]> = [
  [37.8088, -122.4772],
  [37.8174, -122.4784],
  [37.8268, -122.4792],
];

/** Bay Bridge western span from Rincon Hill through Yerba Buena toward Oakland. */
export const BAY_BRIDGE_SPAN: ReadonlyArray<readonly [lat: number, lon: number]> = [
  [37.7866, -122.3888],
  [37.7924, -122.3816],
  [37.7998, -122.3742],
  [37.8086, -122.3668],
  [37.8162, -122.3544],
  [37.8234, -122.3386],
  [37.8286, -122.3248],
];

export interface NamedPolyline {
  id: string;
  name: string;
  points: ReadonlyArray<readonly [lat: number, lon: number]>;
}

export interface NamedPolygon {
  id: string;
  name: string;
  points: ReadonlyArray<readonly [lat: number, lon: number]>;
}

/** Major San Francisco arteries drawn on both the radar and the city map. */
export const SF_ROAD_ARTERIES: readonly NamedPolyline[] = [
  {
    id: 'embarcadero',
    name: 'Embarcadero',
    points: [
      [37.7784, -122.3882],
      [37.7868, -122.3874],
      [37.7955, -122.3932],
      [37.8026, -122.3994],
      [37.8074, -122.4086],
      [37.8082, -122.4178],
      [37.8066, -122.4274],
    ],
  },
  {
    id: 'market',
    name: 'Market St',
    points: [
      [37.7946, -122.3948],
      [37.7894, -122.4012],
      [37.7842, -122.4076],
      [37.7791, -122.4142],
      [37.7742, -122.4194],
      [37.7694, -122.4262],
      [37.7626, -122.4351],
    ],
  },
  {
    id: 'van-ness',
    name: 'Van Ness Ave',
    points: [
      [37.8062, -122.4246],
      [37.7994, -122.4238],
      [37.7922, -122.4226],
      [37.7846, -122.4214],
      [37.7792, -122.4202],
    ],
  },
  {
    id: 'lombard',
    name: 'Lombard St',
    points: [
      [37.8022, -122.4048],
      [37.8024, -122.4122],
      [37.8021, -122.4187],
      [37.8018, -122.4264],
      [37.8012, -122.4362],
    ],
  },
  {
    id: 'nineteenth',
    name: '19th Ave',
    points: [
      [37.7704, -122.4768],
      [37.7596, -122.4766],
      [37.7452, -122.4754],
      [37.7304, -122.4752],
      [37.7186, -122.4748],
    ],
  },
  {
    id: 'great-highway',
    name: 'Great Highway',
    points: [
      [37.7862, -122.5104],
      [37.7724, -122.5132],
      [37.7586, -122.5134],
      [37.7442, -122.5096],
      [37.7288, -122.5058],
    ],
  },
];

export const GOLDEN_GATE_PARK: NamedPolygon = {
  id: 'golden-gate-park',
  name: 'Golden Gate Park',
  points: [
    [37.7734, -122.4542],
    [37.7726, -122.4708],
    [37.7718, -122.4886],
    [37.7712, -122.5054],
    [37.7694, -122.5112],
    [37.7656, -122.5104],
    [37.7652, -122.4936],
    [37.7658, -122.4752],
    [37.7664, -122.4548],
    [37.7734, -122.4542],
  ],
};

export const PRESIDIO_PARK: NamedPolygon = {
  id: 'presidio',
  name: 'Presidio',
  points: [
    [37.8096, -122.4772],
    [37.8078, -122.4648],
    [37.8054, -122.4526],
    [37.7988, -122.4474],
    [37.7906, -122.4488],
    [37.7868, -122.4586],
    [37.7894, -122.4704],
    [37.7986, -122.4788],
    [37.8058, -122.4816],
    [37.8096, -122.4772],
  ],
};

export const SF_PARKS: readonly NamedPolygon[] = [GOLDEN_GATE_PARK, PRESIDIO_PARK];

export const DEFAULT_TELEPORT_THRESHOLD_METERS = 40;
export const DEFAULT_TRAIL_MIN_SPACING_METERS = 4;
export const DEFAULT_TRAIL_MAX_POINTS = 1800;
export const FOLLOW_VIEW_SPAN_METERS = 3400;

export function coastlineLocal(origin: GeoPoint = SF_UI_ORIGIN): Array<{ x: number; z: number }> {
  return SF_COASTLINE.map(([lat, lon]) => geodeticToLocal(lat, lon, origin));
}

export function marinCoastlineLocal(origin: GeoPoint = SF_UI_ORIGIN): Array<{ x: number; z: number }> {
  return SF_MARIN_COASTLINE.map(([lat, lon]) => geodeticToLocal(lat, lon, origin));
}

export function goldenGateSpanLocal(origin: GeoPoint = SF_UI_ORIGIN): Array<{ x: number; z: number }> {
  return GOLDEN_GATE_SPAN.map(([lat, lon]) => geodeticToLocal(lat, lon, origin));
}

export function bayBridgeSpanLocal(origin: GeoPoint = SF_UI_ORIGIN): Array<{ x: number; z: number }> {
  return BAY_BRIDGE_SPAN.map(([lat, lon]) => geodeticToLocal(lat, lon, origin));
}

export function polylineLocal(
  points: ReadonlyArray<readonly [lat: number, lon: number]>,
  origin: GeoPoint = SF_UI_ORIGIN,
): Array<{ x: number; z: number }> {
  return points.map(([lat, lon]) => geodeticToLocal(lat, lon, origin));
}

export function roadArteriesLocal(
  origin: GeoPoint = SF_UI_ORIGIN,
): Array<{ id: string; name: string; points: Array<{ x: number; z: number }> }> {
  return SF_ROAD_ARTERIES.map((road) => ({
    id: road.id,
    name: road.name,
    points: polylineLocal(road.points, origin),
  }));
}

export function parksLocal(
  origin: GeoPoint = SF_UI_ORIGIN,
): Array<{ id: string; name: string; points: Array<{ x: number; z: number }> }> {
  return SF_PARKS.map((park) => ({
    id: park.id,
    name: park.name,
    points: polylineLocal(park.points, origin),
  }));
}

export function pointInPolygon(
  point: { x: number; z: number },
  polygon: ReadonlyArray<{ x: number; z: number }>,
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i]!.x;
    const zi = polygon[i]!.z;
    const xj = polygon[j]!.x;
    const zj = polygon[j]!.z;
    const intersects =
      zi > point.z !== zj > point.z &&
      point.x < ((xj - xi) * (point.z - zi)) / (zj - zi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

export function boundsFromPoints(
  points: ReadonlyArray<{ x: number; z: number }>,
  paddingMeters = 700,
): MapBounds {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minZ = Math.min(minZ, point.z);
    maxZ = Math.max(maxZ, point.z);
  }

  return {
    minX: minX - paddingMeters,
    maxX: maxX + paddingMeters,
    minZ: minZ - paddingMeters,
    maxZ: maxZ + paddingMeters,
  };
}

export function createMinimapLayout(
  width: number,
  height: number,
  origin: GeoPoint = SF_UI_ORIGIN,
  padding = 14,
  landmarks: readonly Landmark[] = [],
): MinimapLayout {
  const points = [
    ...coastlineLocal(origin),
    ...marinCoastlineLocal(origin),
    ...bayBridgeSpanLocal(origin),
    ...landmarks.map((landmark) => landmarkLocal(landmark, origin)),
  ];
  return {
    width,
    height,
    padding,
    bounds: boundsFromPoints(points),
  };
}

/**
 * Rider-centered view so a short ride still draws a visible breadcrumb trail,
 * while the coastline silhouette remains recognizable around the bike.
 */
export function createFollowLayout(
  width: number,
  height: number,
  rider: { x: number; z: number },
  _origin: GeoPoint = SF_UI_ORIGIN,
  viewSpanMeters = FOLLOW_VIEW_SPAN_METERS,
  padding = 14,
): MinimapLayout {
  const half = viewSpanMeters / 2;

  return {
    width,
    height,
    padding,
    bounds: {
      minX: rider.x - half,
      maxX: rider.x + half,
      minZ: rider.z - half,
      maxZ: rider.z + half,
    },
  };
}

export function clampPinToMap(point: MapPoint, layout: MinimapLayout, inset = 10): MapPoint {
  return {
    x: Math.min(layout.width - inset, Math.max(inset, point.x)),
    y: Math.min(layout.height - inset, Math.max(inset, point.y)),
  };
}

export function pinIsOffscreen(point: MapPoint, layout: MinimapLayout, inset = 8): boolean {
  return point.x < inset || point.y < inset || point.x > layout.width - inset || point.y > layout.height - inset;
}

/**
 * Project local ENU metres onto canvas pixels. North (+Z) points up.
 */
export function projectToMap(x: number, z: number, layout: MinimapLayout): MapPoint {
  const innerWidth = Math.max(1, layout.width - layout.padding * 2);
  const innerHeight = Math.max(1, layout.height - layout.padding * 2);
  const spanX = Math.max(1, layout.bounds.maxX - layout.bounds.minX);
  const spanZ = Math.max(1, layout.bounds.maxZ - layout.bounds.minZ);
  const scale = Math.min(innerWidth / spanX, innerHeight / spanZ);
  const usedWidth = spanX * scale;
  const usedHeight = spanZ * scale;
  const offsetX = layout.padding + (innerWidth - usedWidth) / 2;
  const offsetY = layout.padding + (innerHeight - usedHeight) / 2;

  return {
    x: offsetX + (x - layout.bounds.minX) * scale,
    y: offsetY + (layout.bounds.maxZ - z) * scale,
  };
}

export function createTrailState(): TrailState {
  return { segments: [], last: null };
}

export function isTeleportJump(
  previous: TrailPoint,
  next: TrailPoint,
  thresholdMeters = DEFAULT_TELEPORT_THRESHOLD_METERS,
): boolean {
  return planarDistance(previous, next) > thresholdMeters;
}

export function appendTrailPoint(
  trail: TrailState,
  point: TrailPoint,
  options?: {
    teleportThresholdMeters?: number;
    minSpacingMeters?: number;
    maxPoints?: number;
  },
): TrailState {
  const teleportThreshold = options?.teleportThresholdMeters ?? DEFAULT_TELEPORT_THRESHOLD_METERS;
  const minSpacing = options?.minSpacingMeters ?? DEFAULT_TRAIL_MIN_SPACING_METERS;
  const maxPoints = options?.maxPoints ?? DEFAULT_TRAIL_MAX_POINTS;
  const nextPoint = { x: point.x, z: point.z };

  if (!trail.last) {
    return {
      segments: [[nextPoint]],
      last: nextPoint,
    };
  }

  if (isTeleportJump(trail.last, nextPoint, teleportThreshold)) {
    return trimTrail(
      {
        segments: [...trail.segments, [nextPoint]],
        last: nextPoint,
      },
      maxPoints,
    );
  }

  if (planarDistance(trail.last, nextPoint) < minSpacing) {
    return trail;
  }

  const segments = trail.segments.map((segment) => segment.slice());
  const current = segments[segments.length - 1];
  if (!current) {
    segments.push([nextPoint]);
  } else {
    current.push(nextPoint);
  }

  return trimTrail({ segments, last: nextPoint }, maxPoints);
}

export function trailPointCount(trail: TrailState): number {
  return trail.segments.reduce((sum, segment) => sum + segment.length, 0);
}

function trimTrail(trail: TrailState, maxPoints: number): TrailState {
  let remaining = trailPointCount(trail) - maxPoints;
  if (remaining <= 0) {
    return trail;
  }

  const segments = trail.segments.map((segment) => segment.slice());
  while (remaining > 0 && segments.length > 0) {
    const first = segments[0]!;
    if (first.length <= remaining) {
      remaining -= first.length;
      segments.shift();
    } else {
      first.splice(0, remaining);
      remaining = 0;
    }
  }

  return { segments, last: trail.last };
}

export function landmarkPins(
  landmarks: readonly Landmark[],
  layout: MinimapLayout,
  origin: GeoPoint = SF_UI_ORIGIN,
  options?: { clampOffscreen?: boolean },
): LandmarkPin[] {
  const clampOffscreen = options?.clampOffscreen ?? true;
  return landmarks.map((landmark) => {
    const local = landmarkLocal(landmark, origin);
    const projected = projectToMap(local.x, local.z, layout);
    return {
      id: landmark.id,
      name: landmark.name,
      description: landmark.description,
      local,
      map: clampOffscreen && pinIsOffscreen(projected, layout) ? clampPinToMap(projected, layout) : projected,
    };
  });
}

export interface LabelPlacement {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function estimateLabelWidth(name: string): number {
  return Math.max(54, name.length * 7.1);
}

export function labelsOverlap(a: LabelPlacement, b: LabelPlacement, gap = 3): boolean {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

function crowdScore(pin: LandmarkPin, pins: readonly LandmarkPin[]): number {
  return pins.reduce((score, other) => {
    if (other.id === pin.id) {
      return score;
    }
    const distance = Math.hypot(other.map.x - pin.map.x, other.map.y - pin.map.y);
    return distance < 70 ? score + (70 - distance) : score;
  }, 0);
}

function labelContainsPoint(label: LabelPlacement, x: number, y: number, pad: number): boolean {
  return x >= label.x - pad && x <= label.x + label.width + pad && y >= label.y - pad && y <= label.y + label.height + pad;
}

export function placeLandmarkLabels(
  pins: readonly LandmarkPin[],
  layout: MinimapLayout,
): LabelPlacement[] {
  const placed: LabelPlacement[] = [];
  const offsets = [
    { dx: 10, dy: -7 },
    { dx: -10, dy: -7, alignRight: true },
    { dx: 10, dy: 8 },
    { dx: -10, dy: 8, alignRight: true },
    { dx: -28, dy: -22 },
    { dx: -28, dy: 10 },
    { dx: 10, dy: -22 },
    { dx: 10, dy: 16 },
    { dx: -10, dy: -22, alignRight: true },
    { dx: -10, dy: 16, alignRight: true },
  ];

  const ordered = [...pins].sort((a, b) => crowdScore(b, pins) - crowdScore(a, pins));

  for (const pin of ordered) {
    const width = estimateLabelWidth(pin.name);
    const height = 14;
    let chosen: LabelPlacement | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const offset of offsets) {
      const x = offset.alignRight ? pin.map.x + offset.dx - width : pin.map.x + offset.dx;
      const y = pin.map.y + offset.dy;
      const candidate: LabelPlacement = {
        id: pin.id,
        text: pin.name,
        x,
        y,
        width,
        height,
      };
      const onCanvas =
        candidate.x >= 6 &&
        candidate.y >= 6 &&
        candidate.x + candidate.width <= layout.width - 6 &&
        candidate.y + candidate.height <= layout.height - 6;
      const coversOtherPin = pins.some(
        (other) => other.id !== pin.id && labelContainsPoint(candidate, other.map.x, other.map.y, 8),
      );
      if (!onCanvas || coversOtherPin || placed.some((other) => labelsOverlap(candidate, other))) {
        continue;
      }
      const score = Math.hypot(candidate.x + width / 2 - pin.map.x, candidate.y + height / 2 - pin.map.y);
      if (score < bestScore) {
        chosen = candidate;
        bestScore = score;
      }
    }

    placed.push(
      chosen ?? {
        id: pin.id,
        text: pin.name,
        x: Math.min(layout.width - width - 6, Math.max(6, pin.map.x + 10)),
        y: Math.min(layout.height - height - 6, Math.max(6, pin.map.y - 22)),
        width,
        height,
      },
    );
  }

  placed.sort((a, b) => pins.findIndex((pin) => pin.id === a.id) - pins.findIndex((pin) => pin.id === b.id));

  return placed;
}

export function hitTestLandmark(
  pins: readonly LandmarkPin[],
  mapX: number,
  mapY: number,
  radiusPx = 11,
): LandmarkPin | null {
  let best: LandmarkPin | null = null;
  let bestDist = radiusPx;

  for (const pin of pins) {
    const dist = Math.hypot(pin.map.x - mapX, pin.map.y - mapY);
    if (dist <= bestDist) {
      best = pin;
      bestDist = dist;
    }
  }

  return best;
}

export function riderMapPose(
  position: Vec3,
  heading: number,
  layout: MinimapLayout,
): { map: MapPoint; heading: number } {
  const local = riderLocal(position);
  return {
    map: projectToMap(local.x, local.z, layout),
    heading,
  };
}

export type RadarMode = 'heading-up' | 'north-up';

export function radarCenter(layout: MinimapLayout): MapPoint {
  return { x: layout.width / 2, y: layout.height / 2 };
}

export function radarRimRadius(layout: MinimapLayout, inset = 11): number {
  return Math.max(8, Math.min(layout.width, layout.height) / 2 - inset);
}

/**
 * Rotate a north-up canvas point around the radar center.
 * Positive angles turn clockwise in canvas space (Y grows downward).
 */
export function rotateAround(point: MapPoint, center: MapPoint, angle: number): MapPoint {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

/** Heading-up radar rotation: rider heading 0 keeps north up; east heading puts east up. */
export function headingUpRotation(heading: number, mode: RadarMode): number {
  return mode === 'heading-up' ? -heading : 0;
}

export function orientRadarPoint(
  point: MapPoint,
  layout: MinimapLayout,
  heading: number,
  mode: RadarMode,
): MapPoint {
  const rotation = headingUpRotation(heading, mode);
  return rotation === 0 ? point : rotateAround(point, radarCenter(layout), rotation);
}

export function projectRadarPoint(
  x: number,
  z: number,
  layout: MinimapLayout,
  heading: number,
  mode: RadarMode,
): MapPoint {
  return orientRadarPoint(projectToMap(x, z, layout), layout, heading, mode);
}

/**
 * Orbiting N badge on the circular radar rim. True north stays at the top in
 * north-up mode and rides around the rim as the rider turns in heading-up mode.
 */
export function northBadgePosition(
  layout: MinimapLayout,
  heading: number,
  mode: RadarMode,
  inset = 11,
): MapPoint {
  const center = radarCenter(layout);
  const radius = radarRimRadius(layout, inset);
  const northAngle = mode === 'heading-up' ? -Math.PI / 2 - heading : -Math.PI / 2;
  return {
    x: center.x + Math.cos(northAngle) * radius,
    y: center.y + Math.sin(northAngle) * radius,
  };
}

export function headingUpArrowHeading(heading: number, mode: RadarMode): number {
  return mode === 'heading-up' ? 0 : heading;
}

export function riderPulseRadius(nowMs: number, base = 7, amplitude = 3.2): number {
  return base + (Math.sin(nowMs / 280) * 0.5 + 0.5) * amplitude;
}

export function landmarkTooltipCopy(pin: Pick<LandmarkPin, 'name' | 'description'>): {
  name: string;
  description: string;
} {
  return { name: pin.name, description: pin.description };
}

export function headingArrowPoints(map: MapPoint, heading: number, size = 11): MapPoint[] {
  const tip = rotateOffset(map, heading, 0, -size);
  const left = rotateOffset(map, heading, -size * 0.55, size * 0.7);
  const right = rotateOffset(map, heading, size * 0.55, size * 0.7);
  return [tip, left, right];
}

function rotateOffset(origin: MapPoint, heading: number, dx: number, dy: number): MapPoint {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}
