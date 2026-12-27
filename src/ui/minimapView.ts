import type { GeoPoint, Landmark, Vec3 } from '../types';
import {
  appendTrailPoint,
  coastlineLocal,
  goldenGateSpanLocal,
  marinCoastlineLocal,
  createFollowLayout,
  createMinimapLayout,
  createTrailState,
  headingArrowPoints,
  hitTestLandmark,
  landmarkPins,
  placeLandmarkLabels,
  projectToMap,
  riderMapPose,
  type LandmarkPin,
  type MinimapLayout,
  type TrailState,
} from './minimap';

export type MapViewMode = 'radar' | 'expanded';

export interface MapView {
  update(position: Vec3, heading: number, landmarks: readonly Landmark[], origin: GeoPoint): void;
  setExpanded(expanded: boolean): void;
  isExpanded(): boolean;
  dispose(): void;
}

export function createMapView(
  radarCanvas: HTMLCanvasElement,
  expandedCanvas: HTMLCanvasElement,
  tooltip: HTMLElement,
  onRadarActivate: () => void,
  onLandmarkTeleport: (landmarkId: string) => void,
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

  const paintAll = () => {
    paintMap(radar, {
      mode: 'radar',
      position: lastPosition,
      heading: lastHeading,
      origin: lastOrigin,
      landmarks: lastLandmarks,
      trail,
      hoverId: null,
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
    tooltip.hidden = false;
    tooltip.innerHTML = `<strong>${escapeHtml(pin.name)}</strong><span>${escapeHtml(pin.description)}</span><em>Click to teleport</em>`;
    const host = expandedCanvas.parentElement?.getBoundingClientRect();
    if (!host) {
      return;
    }
    tooltip.style.left = `${event.clientX - host.left}px`;
    tooltip.style.top = `${event.clientY - host.top}px`;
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

  ctx.save();
  if (options.mode === 'radar') {
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) / 2, 0, Math.PI * 2);
    ctx.clip();
  }

  const water = ctx.createLinearGradient(0, 0, 0, height);
  water.addColorStop(0, '#10283a');
  water.addColorStop(1, '#0a1824');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, width, height);

  const coast = coastlineLocal(options.origin).map((point) => projectToMap(point.x, point.z, layout));
  if (coast.length > 0) {
    ctx.beginPath();
    ctx.moveTo(coast[0]!.x, coast[0]!.y);
    for (let i = 1; i < coast.length; i += 1) {
      ctx.lineTo(coast[i]!.x, coast[i]!.y);
    }
    ctx.closePath();
    ctx.fillStyle = options.mode === 'radar' ? '#1b3a32' : '#1a3830';
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 214, 0.7)';
    ctx.lineWidth = options.mode === 'radar' ? 1.4 : 2;
    ctx.stroke();
  }

  const marin = marinCoastlineLocal(options.origin).map((point) => projectToMap(point.x, point.z, layout));
  if (marin.length > 0) {
    ctx.beginPath();
    ctx.moveTo(marin[0]!.x, marin[0]!.y);
    for (let i = 1; i < marin.length; i += 1) {
      ctx.lineTo(marin[i]!.x, marin[i]!.y);
    }
    ctx.closePath();
    ctx.fillStyle = options.mode === 'radar' ? '#1b3a32' : '#1a3830';
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 214, 0.7)';
    ctx.lineWidth = options.mode === 'radar' ? 1.4 : 2;
    ctx.stroke();
  }

  const span = goldenGateSpanLocal(options.origin).map((point) => projectToMap(point.x, point.z, layout));
  if (span.length > 1) {
    ctx.beginPath();
    ctx.moveTo(span[0]!.x, span[0]!.y);
    for (let i = 1; i < span.length; i += 1) {
      ctx.lineTo(span[i]!.x, span[i]!.y);
    }
    ctx.strokeStyle = '#d97757';
    ctx.lineWidth = options.mode === 'radar' ? 2 : 3;
    ctx.stroke();
  }

  const pins = landmarkPins(options.landmarks, layout, options.origin, {
    clampOffscreen: options.mode === 'radar',
  });
  const pose = riderMapPose(options.position, options.heading, layout);

  for (const pin of pins) {
    const active = options.hoverId === pin.id;
    ctx.beginPath();
    ctx.fillStyle = active ? '#f4c15d' : '#f07a3a';
    ctx.arc(pin.map.x, pin.map.y, options.mode === 'radar' ? 3.4 : active ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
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

  const arrow = headingArrowPoints(pose.map, pose.heading, options.mode === 'radar' ? 8 : 12);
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

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const segment of options.trail.segments) {
    if (segment.length < 2) {
      continue;
    }
    ctx.beginPath();
    const start = projectToMap(segment[0]!.x, segment[0]!.z, layout);
    ctx.moveTo(start.x, start.y);
    for (let i = 1; i < segment.length; i += 1) {
      const point = projectToMap(segment[i]!.x, segment[i]!.z, layout);
      ctx.lineTo(point.x, point.y);
    }
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = options.mode === 'radar' ? 3.2 : 3.4;
    ctx.stroke();
  }

  ctx.restore();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
