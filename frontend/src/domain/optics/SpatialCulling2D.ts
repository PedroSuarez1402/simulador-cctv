/**
 * Capa de Dominio - Óptica 2D: SpatialCulling2D
 * Pre-filtrado espacial por círculo delimitador + cono FOV y barrido angular (sweep-line)
 * para reducir la complejidad del raycasting de oclusión en escenas densas de O(N²) a O(N log N).
 */

export interface OccluderSegment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  h: number;
}

export interface OccluderCircle2D {
  cx: number;
  cy: number;
  radius: number;
  h: number;
}

export interface CameraCone2D {
  cx: number;
  cy: number;
  panRad: number;
  halfFovRad: number;
  reachM: number;
  isFullCircle: boolean;
}

interface SweepSegmentEntry {
  seg: OccluderSegment2D;
  minAng: number;
  maxAng: number;
}

const ANGLE_EPS = 2e-4;
const DEDUP_ANGLE_EPS = 1e-5;

export function normalizeAngleDelta(delta: number): number {
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

export function isBoundingCircleInCameraCone(
  x: number,
  y: number,
  radius: number,
  cone: CameraCone2D
): boolean {
  const dx = x - cone.cx;
  const dy = y - cone.cy;
  const distSq = dx * dx + dy * dy;
  const maxR = cone.reachM + radius;
  if (distSq > maxR * maxR) {
    return false;
  }
  if (cone.isFullCircle) {
    return true;
  }

  const dist = Math.sqrt(distSq);
  if (dist <= radius + 1e-4) {
    return true;
  }

  const angToCenter = Math.atan2(dy, dx);
  const delta = Math.abs(normalizeAngleDelta(angToCenter - cone.panRad));
  const angularRadius = Math.asin(Math.min(1, radius / dist));
  return delta - angularRadius <= cone.halfFovRad + 1e-3;
}

export function isSegmentPotentiallyInCone(
  seg: { x1: number; y1: number; x2: number; y2: number },
  cone: CameraCone2D
): boolean {
  const mx = (seg.x1 + seg.x2) * 0.5;
  const my = (seg.y1 + seg.y2) * 0.5;
  const halfLen = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) * 0.5;
  return isBoundingCircleInCameraCone(mx, my, halfLen, cone);
}

function raySegmentHit(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  s: OccluderSegment2D
): number | null {
  const sx = s.x2 - s.x1;
  const sy = s.y2 - s.y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = s.x1 - ox;
  const qpy = s.y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;
  if (t >= 0.02 && u >= -1e-6 && u <= 1.000001) return t;
  return null;
}

function rayCircleHit(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  c: OccluderCircle2D
): number | null {
  const fx = ox - c.cx;
  const fy = oy - c.cy;
  const a = dx * dx + dy * dy;
  const b = 2 * (fx * dx + fy * dy);
  const cc = fx * fx + fy * fy - c.radius * c.radius;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);
  if (t1 >= 0.02) return t1;
  if (t1 < 0.02 && t2 >= 0.02 && cc < -0.02) return 0.02;
  return null;
}

export function computeVisibilityPolygonSweep(params: {
  sortedRays: Array<{ ang: number; key: number }>;
  segments: OccluderSegment2D[];
  circles: OccluderCircle2D[];
  cone: CameraCone2D;
  isBlockerOccludingRay: (blockerHeightM: number, t: number) => boolean;
  initialPolygon: Array<[number, number]>;
}): Array<[number, number]> {
  const { sortedRays, segments, circles, cone, isBlockerOccludingRay, initialPolygon } = params;

  const alwaysTestSegments: OccluderSegment2D[] = [];
  const sweepSegments: SweepSegmentEntry[] = [];

  const toKey = (rawAng: number): number =>
    cone.isFullCircle ? normalizeAngleDelta(rawAng) : normalizeAngleDelta(rawAng - cone.panRad);

  for (const seg of segments) {
    const k1 = toKey(Math.atan2(seg.y1 - cone.cy, seg.x1 - cone.cx));
    const k2 = toKey(Math.atan2(seg.y2 - cone.cy, seg.x2 - cone.cx));
    if (Math.abs(k2 - k1) > Math.PI - 1e-3) {
      alwaysTestSegments.push(seg);
    } else {
      sweepSegments.push({
        seg,
        minAng: Math.min(k1, k2) - ANGLE_EPS,
        maxAng: Math.max(k1, k2) + ANGLE_EPS,
      });
    }
  }

  sweepSegments.sort((a, b) => a.minAng - b.minAng);

  const activeSegments: SweepSegmentEntry[] = [];
  let nextSegIdx = 0;
  let lastKey = -Infinity;

  for (const ray of sortedRays) {
    if (ray.key - lastKey < DEDUP_ANGLE_EPS) {
      continue;
    }
    lastKey = ray.key;

    while (nextSegIdx < sweepSegments.length && sweepSegments[nextSegIdx].minAng <= ray.key) {
      if (sweepSegments[nextSegIdx].maxAng >= ray.key) {
        activeSegments.push(sweepSegments[nextSegIdx]);
      }
      nextSegIdx++;
    }

    // Compactación in-place de segmentos cuyo intervalo ya quedó atrás
    let writeIdx = 0;
    for (let i = 0; i < activeSegments.length; i++) {
      if (activeSegments[i].maxAng >= ray.key) {
        activeSegments[writeIdx++] = activeSegments[i];
      }
    }
    activeSegments.length = writeIdx;

    const dx = Math.cos(ray.ang);
    const dy = Math.sin(ray.ang);
    let minT = cone.reachM;

    for (let i = 0; i < activeSegments.length; i++) {
      const s = activeSegments[i].seg;
      const t = raySegmentHit(cone.cx, cone.cy, dx, dy, s);
      if (t !== null && t < minT && isBlockerOccludingRay(s.h, t)) {
        minT = t;
      }
    }

    for (let i = 0; i < alwaysTestSegments.length; i++) {
      const s = alwaysTestSegments[i];
      const t = raySegmentHit(cone.cx, cone.cy, dx, dy, s);
      if (t !== null && t < minT && isBlockerOccludingRay(s.h, t)) {
        minT = t;
      }
    }

    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const t = rayCircleHit(cone.cx, cone.cy, dx, dy, c);
      if (t !== null && t < minT && isBlockerOccludingRay(c.h, t)) {
        minT = t;
      }
    }

    initialPolygon.push([cone.cx + minT * dx, cone.cy + minT * dy]);
  }

  return initialPolygon;
}
