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
  [37.8348, -122.4782],
  [37.8372, -122.4904],
  [37.8354, -122.5048],
  [37.8296, -122.5136],
  [37.8218, -122.5102],
  [37.8168, -122.4986],
  [37.8186, -122.4864],
  [37.8254, -122.4788],
  [37.8348, -122.4782],
];

/** Thin Golden Gate span so the bridge landmark sits on the crossing. */
export const GOLDEN_GATE_SPAN: ReadonlyArray<readonly [lat: number, lon: number]> = [
  [37.8088, -122.4772],
  [37.8174, -122.4784],
  [37.8268, -122.4792],
];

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
