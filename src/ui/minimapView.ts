import type { GeoPoint, Landmark, Vec3 } from '../types';
import {
  appendTrailPoint,
  bayBridgeSpanLocal,
  coastlineLocal,
  createFollowLayout,
  createMinimapLayout,
  createTrailState,
  goldenGateSpanLocal,
  headingArrowPoints,
  headingUpArrowHeading,
  hitTestLandmark,
  landmarkPins,
  landmarkTooltipCopy,
  marinCoastlineLocal,
  northBadgePosition,
  orientRadarPoint,
  parksLocal,
  placeLandmarkLabels,
  projectRadarPoint,
  projectToMap,
  riderMapPose,
  riderPulseRadius,
  roadArteriesLocal,
  type LandmarkPin,
  type MapPoint,
  type MinimapLayout,
  type RadarMode,
  type TrailState,
} from './minimap';

export type MapViewMode = 'radar' | 'expanded';

export interface MapView {
  update(position: Vec3, heading: number, landmarks: readonly Landmark[], origin: GeoPoint): void;
  setExpanded(expanded: boolean): void;
  setRadarMode(mode: RadarMode): void;
  isExpanded(): boolean;
  dispose(): void;
}

export function createMapView(
  radarCanvas: HTMLCanvasElement,
  expandedCanvas: HTMLCanvasElement,
  tooltip: HTMLElement,
  onRadarActivate: () => void,
  onLandmarkTeleport: (landmarkId: string) => void,
  initialRadarMode: RadarMode = 'heading-up',
): MapView {
  const radar = createCanvasPainter(radarCanvas);
  const expanded = createCanvasPainter(expandedCanvas);

  let trail: TrailState = createTrailState();
  let lastPosition: Vec3 = { x: 0, y: 0, z: 0 };
  let lastHeading = 0;
  let lastOrigin: GeoPoint = { lat: 37.7955, lon: -122.3937, height: 0 };
  let lastLandmarks: readonly Landmark[] = [];
  let expandedOpen = false;
  let hover: LandmarkPin | null = null;
  let radarMode: RadarMode = initialRadarMode;

  const paintAll = () => {
    paintMap(radar, {
      mode: 'radar',
      position: lastPosition,
      heading: lastHeading,
      origin: lastOrigin,
      landmarks: lastLandmarks,
      trail,
      hoverId: null,
      radarMode,
      nowMs: performance.now(),
    });
    if (expandedOpen) {
      paintMap(expanded, {
        mode: 'expanded',
        position: lastPosition,
        heading: lastHeading,
        origin: lastOrigin,
        landmarks: lastLandmarks,
        trail,
        hoverId: hover?.id ?? null,
        radarMode: 'north-up',
        nowMs: performance.now(),
      });
    }
  };

  const pointerToMap = (canvas: HTMLCanvasElement, event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const expandedPins = (): LandmarkPin[] => {
    const layout = createMinimapLayout(
      expandedCanvas.clientWidth || 720,
      expandedCanvas.clientHeight || 720,
      lastOrigin,
      36,
      lastLandmarks,
    );
    return landmarkPins(lastLandmarks, layout, lastOrigin, { clampOffscreen: false });
  };

  const setHover = (pin: LandmarkPin | null, event?: PointerEvent) => {
    hover = pin;
    expandedCanvas.style.cursor = pin ? 'pointer' : 'default';
    if (!pin || !event) {
      tooltip.hidden = true;
      return;
    }
    const copy = landmarkTooltipCopy(pin);
    tooltip.hidden = false;
    tooltip.innerHTML = `<strong>${escapeHtml(copy.name)}</strong><span>${escapeHtml(copy.description)}</span><em>Click to teleport</em>`;
    const host = expandedCanvas.parentElement?.getBoundingClientRect();
    if (!host) {
      return;
    }
    const left = Math.min(host.width - 16, Math.max(16, event.clientX - host.left));
    const top = Math.min(host.height - 12, Math.max(28, event.clientY - host.top));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  };

  const onRadarClick = () => {
    onRadarActivate();
  };

  const onExpandedMove = (event: PointerEvent) => {
    const point = pointerToMap(expandedCanvas, event);
    setHover(hitTestLandmark(expandedPins(), point.x, point.y, 16), event);
    paintAll();
  };

  const onExpandedLeave = () => {
    setHover(null);
    paintAll();
  };

  const onExpandedClick = (event: PointerEvent) => {
    const point = pointerToMap(expandedCanvas, event);
    const pin = hitTestLandmark(expandedPins(), point.x, point.y, 16);
    if (pin) {
      onLandmarkTeleport(pin.id);
    }
  };

  const onResize = () => {
    radar.resize();
    expanded.resize();
    paintAll();
  };

  radarCanvas.addEventListener('click', onRadarClick);
  expandedCanvas.addEventListener('pointermove', onExpandedMove);
  expandedCanvas.addEventListener('pointerleave', onExpandedLeave);
  expandedCanvas.addEventListener('click', onExpandedClick);
  window.addEventListener('resize', onResize);
  radar.resize();
  expanded.resize();

  return {
    update(position, heading, landmarks, origin) {
      lastPosition = position;
      lastHeading = heading;
      lastLandmarks = landmarks;
      lastOrigin = origin;
      trail = appendTrailPoint(trail, { x: position.x, z: position.z });
      paintAll();
    },
    setExpanded(next) {
      expandedOpen = next;
      if (!next) {
        setHover(null);
      } else {
        expanded.resize();
      }
      paintAll();
    },
    setRadarMode(mode) {
      radarMode = mode;
      paintAll();
    },
    isExpanded() {
      return expandedOpen;
    },
    dispose() {
      radarCanvas.removeEventListener('click', onRadarClick);
      expandedCanvas.removeEventListener('pointermove', onExpandedMove);
      expandedCanvas.removeEventListener('pointerleave', onExpandedLeave);
      expandedCanvas.removeEventListener('click', onExpandedClick);
      window.removeEventListener('resize', onResize);
    },
  };
}

interface CanvasPainter {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  resize(): void;
}

function createCanvasPainter(canvas: HTMLCanvasElement): CanvasPainter {
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('SF Bike map could not create a 2D canvas context.');
  }

  return {
    canvas,
    ctx: context,
    resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(Math.max(rect.width, 1) * dpr));
      const height = Math.max(1, Math.round(Math.max(rect.height, 1) * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
  };
}

function paintMap(
  painter: CanvasPainter,
  options: {
    mode: MapViewMode;
    position: Vec3;
    heading: number;
    origin: GeoPoint;
    landmarks: readonly Landmark[];
    trail: TrailState;
    hoverId: string | null;
    radarMode: RadarMode;
    nowMs: number;
  },
): void {
  const { canvas, ctx } = painter;
  const width = canvas.clientWidth || 1;
  const height = canvas.clientHeight || 1;
  painter.resize();
  ctx.clearRect(0, 0, width, height);

  const layout: MinimapLayout =
    options.mode === 'radar'
      ? createFollowLayout(width, height, options.position, options.origin, 1200, 10)
      : createMinimapLayout(width, height, options.origin, 36, options.landmarks);

  const radarMode = options.mode === 'radar' ? options.radarMode : 'north-up';
  const project = (x: number, z: number): MapPoint =>
    options.mode === 'radar'
      ? projectRadarPoint(x, z, layout, options.heading, radarMode)
      : projectToMap(x, z, layout);

  ctx.save();
  if (options.mode === 'radar') {
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) / 2, 0, Math.PI * 2);
    ctx.clip();
  }

  const water = ctx.createLinearGradient(0, 0, 0, height);
  water.addColorStop(0, '#132433');
  water.addColorStop(1, '#0b1622');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, width, height);

  fillPolygon(
    ctx,
    coastlineLocal(options.origin).map((point) => project(point.x, point.z)),
    options.mode === 'radar' ? '#2a3330' : '#2c3532',
    'rgba(176, 196, 188, 0.55)',
    options.mode === 'radar' ? 1.2 : 1.8,
  );
  fillPolygon(
    ctx,
    marinCoastlineLocal(options.origin).map((point) => project(point.x, point.z)),
    options.mode === 'radar' ? '#2a3330' : '#2c3532',
    'rgba(176, 196, 188, 0.55)',
    options.mode === 'radar' ? 1.2 : 1.8,
  );

  for (const park of parksLocal(options.origin)) {
    fillPolygon(
      ctx,
      park.points.map((point) => project(point.x, point.z)),
      options.mode === 'radar' ? '#1a4630' : '#18462e',
      'rgba(92, 148, 104, 0.45)',
      options.mode === 'radar' ? 1 : 1.3,
    );
  }

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const road of roadArteriesLocal(options.origin)) {
    strokePolyline(
      ctx,
      road.points.map((point) => project(point.x, point.z)),
      options.mode === 'radar' ? 'rgba(214, 222, 228, 0.62)' : 'rgba(222, 228, 232, 0.7)',
      options.mode === 'radar' ? 1.35 : 2.1,
    );
  }

  strokePolyline(
    ctx,
    goldenGateSpanLocal(options.origin).map((point) => project(point.x, point.z)),
    '#d97757',
    options.mode === 'radar' ? 2.2 : 3.2,
  );
  strokePolyline(
    ctx,
    bayBridgeSpanLocal(options.origin).map((point) => project(point.x, point.z)),
    '#c9d0d6',
    options.mode === 'radar' ? 2 : 2.8,
  );

  const pins = landmarkPins(options.landmarks, layout, options.origin, {
    clampOffscreen: options.mode === 'radar',
  }).map((pin) =>
    options.mode === 'radar'
      ? { ...pin, map: orientRadarPoint(pin.map, layout, options.heading, radarMode) }
      : pin,
  );
  const pose = riderMapPose(options.position, options.heading, layout);
  const riderMap =
    options.mode === 'radar' ? orientRadarPoint(pose.map, layout, options.heading, radarMode) : pose.map;

  for (const pin of pins) {
    const active = options.hoverId === pin.id;
    ctx.save();
    ctx.shadowColor = active ? 'rgba(244, 193, 93, 0.9)' : 'rgba(240, 122, 58, 0.85)';
    ctx.shadowBlur = options.mode === 'radar' ? 6 : active ? 14 : 10;
    ctx.beginPath();
    ctx.fillStyle = active ? '#f4c15d' : '#f07a3a';
    ctx.arc(pin.map.x, pin.map.y, options.mode === 'radar' ? 3.4 : active ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (options.mode === 'expanded') {
    const labels = placeLandmarkLabels(pins, layout);
    ctx.font = '600 13px "Avenir Next", "Segoe UI", sans-serif';
    for (const label of labels) {
      const active = options.hoverId === label.id;
      ctx.fillStyle = active ? '#fde68a' : '#eef4f8';
      ctx.fillText(label.text, label.x, label.y + 11);
    }
  }

  drawTrail(ctx, options.trail, project, options.mode);

  if (options.mode === 'expanded') {
    const pulse = riderPulseRadius(options.nowMs);
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.38)';
    ctx.lineWidth = 1.6;
    ctx.arc(riderMap.x, riderMap.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(94, 234, 212, 0.18)';
    ctx.arc(riderMap.x, riderMap.y, pulse * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  const arrowHeading = options.mode === 'radar' ? headingUpArrowHeading(options.heading, radarMode) : options.heading;
  const arrow = headingArrowPoints(riderMap, arrowHeading, options.mode === 'radar' ? 8 : 12);
  ctx.beginPath();
  ctx.moveTo(arrow[0]!.x, arrow[0]!.y);
  ctx.lineTo(arrow[1]!.x, arrow[1]!.y);
  ctx.lineTo(arrow[2]!.x, arrow[2]!.y);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.1;
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  if (options.mode === 'radar') {
    drawNorthBadge(ctx, layout, options.heading, radarMode);
  }
}

function fillPolygon(
  ctx: CanvasRenderingContext2D,
  points: MapPoint[],
  fill: string,
  stroke: string,
  lineWidth: number,
): void {
  if (points.length === 0) {
    return;
  }
  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i]!.x, points[i]!.y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function strokePolyline(
  ctx: CanvasRenderingContext2D,
  points: MapPoint[],
  stroke: string,
  lineWidth: number,
): void {
  if (points.length < 2) {
    return;
  }
  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i]!.x, points[i]!.y);
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function drawTrail(
  ctx: CanvasRenderingContext2D,
  trail: TrailState,
  project: (x: number, z: number) => MapPoint,
  mode: MapViewMode,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(94, 234, 212, 0.8)';
  ctx.shadowBlur = mode === 'radar' ? 6 : 12;
  for (const segment of trail.segments) {
    if (segment.length < 2) {
      continue;
    }
    ctx.beginPath();
    const start = project(segment[0]!.x, segment[0]!.z);
    ctx.moveTo(start.x, start.y);
    for (let i = 1; i < segment.length; i += 1) {
      const point = project(segment[i]!.x, segment[i]!.z);
      ctx.lineTo(point.x, point.y);
    }
    ctx.strokeStyle = mode === 'expanded' ? 'rgba(94, 234, 212, 0.28)' : 'rgba(94, 234, 212, 0.45)';
    ctx.lineWidth = mode === 'radar' ? 4.4 : 6.2;
    ctx.stroke();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = mode === 'radar' ? 2.2 : 2.8;
    ctx.stroke();
  }
  ctx.restore();
}

function drawNorthBadge(
  ctx: CanvasRenderingContext2D,
  layout: MinimapLayout,
  heading: number,
  mode: RadarMode,
): void {
  const badge = northBadgePosition(layout, heading, mode);
  ctx.save();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(8, 14, 22, 0.88)';
  ctx.strokeStyle = 'rgba(244, 247, 251, 0.82)';
  ctx.lineWidth = 1.2;
  ctx.arc(badge.x, badge.y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f4c15d';
  ctx.font = '700 10px "Avenir Next", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', badge.x, badge.y + 0.4);
  ctx.restore();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
