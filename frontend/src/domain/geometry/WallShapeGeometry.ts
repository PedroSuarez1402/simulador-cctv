import type {
  PlacedWall,
  WallGeometryParams,
  WallShapeType,
  WallType,
} from "../types";

export interface Segment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface HandlePoint2D {
  x: number;
  y: number;
  index: number;
}

export type ResolvedWallShape =
  | {
      shapeType: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      cx: number;
      cy: number;
      length: number;
      heightM: number;
      thicknessM: number;
    }
  | {
      shapeType: "rect";
      x: number;
      y: number;
      width: number;
      depth: number;
      cx: number;
      cy: number;
      heightM: number;
      thicknessM: number;
      corners: [
        [number, number],
        [number, number],
        [number, number],
        [number, number],
      ];
    }
  | {
      shapeType: "cyl";
      cx: number;
      cy: number;
      radius: number;
      heightM: number;
      thicknessM: number;
    }
  | {
      shapeType: "poly";
      points: Array<[number, number]>;
      x: number;
      y: number;
      width: number;
      depth: number;
      cx: number;
      cy: number;
      heightM: number;
      thicknessM: number;
    };

export function roundMetric(value: number): number {
  return Number(value.toFixed(3));
}

export function normalizeWallShapeType(
  shape?: WallShapeType | string | null
): WallShapeType {
  if (shape === "rect" || shape === "cyl" || shape === "poly") {
    return shape;
  }
  return "line";
}

function buildTriangleFromBounds(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): Array<[number, number]> {
  const apexX = roundMetric((minX + maxX) / 2);
  return [
    [apexX, roundMetric(minY)],
    [roundMetric(maxX), roundMetric(maxY)],
    [roundMetric(minX), roundMetric(maxY)],
  ];
}

function computePointsBounds(points: Array<[number, number]>): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  for (const [px, py] of points) {
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
    sumX += px;
    sumY += py;
  }
  const n = Math.max(1, points.length);
  return {
    minX,
    minY,
    maxX,
    maxY,
    cx: sumX / n,
    cy: sumY / n,
  };
}

/**
 * Resuelve cualquier muro a una estructura geométrica normalizada y consistente,
 * preservando compatibilidad retroactiva con muros lineales sin `shape_type`.
 */
export function resolveWallShape(wall: PlacedWall): ResolvedWallShape {
  const shapeType = normalizeWallShapeType(wall.shape_type);
  const g = wall.geometry;
  const heightM =
    typeof g?.h === "number" && Number.isFinite(g.h) && g.h > 0
      ? g.h
      : wall.heightM;
  const thicknessM = wall.thicknessM || (wall.wallType === "vidrio" ? 0.1 : 0.2);

  if (shapeType === "rect") {
    const rawX1 = wall.x1Meters;
    const rawY1 = wall.y1Meters;
    const rawX2 = wall.x2Meters;
    const rawY2 = wall.y2Meters;
    const minX =
      typeof g?.x === "number" && Number.isFinite(g.x)
        ? g.x
        : Math.min(rawX1, rawX2);
    const minY =
      typeof g?.y === "number" && Number.isFinite(g.y)
        ? g.y
        : Math.min(rawY1, rawY2);
    const width = Math.max(
      0.05,
      typeof g?.width === "number" && Number.isFinite(g.width)
        ? g.width
        : Math.abs(rawX2 - rawX1)
    );
    const rawDepth = g?.depth ?? g?.height;
    const depth = Math.max(
      0.05,
      typeof rawDepth === "number" && Number.isFinite(rawDepth)
        ? rawDepth
        : Math.abs(rawY2 - rawY1)
    );
    return {
      shapeType: "rect",
      x: minX,
      y: minY,
      width,
      depth,
      cx: minX + width / 2,
      cy: minY + depth / 2,
      heightM,
      thicknessM,
      corners: [
        [minX, minY],
        [minX + width, minY],
        [minX + width, minY + depth],
        [minX, minY + depth],
      ],
    };
  }

  if (shapeType === "cyl") {
    const cx =
      typeof g?.x === "number" && Number.isFinite(g.x) ? g.x : wall.x1Meters;
    const cy =
      typeof g?.y === "number" && Number.isFinite(g.y) ? g.y : wall.y1Meters;
    const fallbackRadius = Math.hypot(
      wall.x2Meters - wall.x1Meters,
      wall.y2Meters - wall.y1Meters
    );
    const radius = Math.max(
      0.05,
      typeof g?.radius === "number" && Number.isFinite(g.radius)
        ? g.radius
        : fallbackRadius
    );
    return {
      shapeType: "cyl",
      cx,
      cy,
      radius,
      heightM,
      thicknessM,
    };
  }

  if (shapeType === "poly") {
    const rawPts = Array.isArray(g?.points)
      ? g.points.filter(
          (p): p is [number, number] =>
            Array.isArray(p) &&
            p.length >= 2 &&
            Number.isFinite(p[0]) &&
            Number.isFinite(p[1])
        )
      : [];
    const points: Array<[number, number]> =
      rawPts.length >= 3
        ? rawPts.map(([px, py]) => [px, py])
        : buildTriangleFromBounds(
            Math.min(wall.x1Meters, wall.x2Meters),
            Math.min(wall.y1Meters, wall.y2Meters),
            Math.max(wall.x1Meters, wall.x2Meters),
            Math.max(wall.y1Meters, wall.y2Meters)
          );
    const bounds = computePointsBounds(points);
    return {
      shapeType: "poly",
      points,
      x: bounds.minX,
      y: bounds.minY,
      width: Math.max(0.05, bounds.maxX - bounds.minX),
      depth: Math.max(0.05, bounds.maxY - bounds.minY),
      cx: bounds.cx,
      cy: bounds.cy,
      heightM,
      thicknessM,
    };
  }

  const x1 =
    typeof g?.x1 === "number" && Number.isFinite(g.x1) ? g.x1 : wall.x1Meters;
  const y1 =
    typeof g?.y1 === "number" && Number.isFinite(g.y1) ? g.y1 : wall.y1Meters;
  const x2 =
    typeof g?.x2 === "number" && Number.isFinite(g.x2) ? g.x2 : wall.x2Meters;
  const y2 =
    typeof g?.y2 === "number" && Number.isFinite(g.y2) ? g.y2 : wall.y2Meters;

  return {
    shapeType: "line",
    x1,
    y1,
    x2,
    y2,
    cx: (x1 + x2) / 2,
    cy: (y1 + y2) / 2,
    length: Math.hypot(x2 - x1, y2 - y1),
    heightM,
    thicknessM,
  };
}

/**
 * Aplica restricción proporcional cuando se mantiene `Shift` al trazar rectángulos o polígonos.
 */
export function constrainDragEndPoint(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  shapeType: WallShapeType,
  shiftKey: boolean
): { x: number; y: number } {
  if (!shiftKey || (shapeType !== "rect" && shapeType !== "poly")) {
    return { x: endX, y: endY };
  }
  const dx = endX - startX;
  const dy = endY - startY;
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: roundMetric(startX + (dx >= 0 ? side : -side)),
    y: roundMetric(startY + (dy >= 0 ? side : -side)),
  };
}

/**
 * Construye una entidad `PlacedWall` completa desde el origen y fin del trazado interactivo.
 */
export function buildWallFromDrag(params: {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  wallType: WallType;
  shapeType: WallShapeType;
  heightM?: number;
  thicknessM?: number;
  shiftKey?: boolean;
}): PlacedWall {
  const heightM =
    params.heightM ?? (params.wallType === "vidrio" ? 2.8 : 3.0);
  const thicknessM =
    params.thicknessM ?? (params.wallType === "vidrio" ? 0.1 : 0.2);

  const constrained = constrainDragEndPoint(
    params.startX,
    params.startY,
    params.endX,
    params.endY,
    params.shapeType,
    Boolean(params.shiftKey)
  );

  if (params.shapeType === "rect") {
    const minX = roundMetric(Math.min(params.startX, constrained.x));
    const minY = roundMetric(Math.min(params.startY, constrained.y));
    const maxX = roundMetric(Math.max(params.startX, constrained.x));
    const maxY = roundMetric(Math.max(params.startY, constrained.y));
    const width = Math.max(0.1, roundMetric(maxX - minX));
    const depth = Math.max(0.1, roundMetric(maxY - minY));
    return {
      id: params.id,
      x1Meters: minX,
      y1Meters: minY,
      x2Meters: roundMetric(minX + width),
      y2Meters: roundMetric(minY + depth),
      heightM,
      thicknessM,
      wallType: params.wallType,
      shape_type: "rect",
      geometry: {
        x: minX,
        y: minY,
        width,
        depth,
        height: depth,
        h: heightM,
      },
    };
  }

  if (params.shapeType === "cyl") {
    const cx = roundMetric(params.startX);
    const cy = roundMetric(params.startY);
    const radius = Math.max(
      0.1,
      roundMetric(
        Math.hypot(constrained.x - params.startX, constrained.y - params.startY)
      )
    );
    return {
      id: params.id,
      x1Meters: cx,
      y1Meters: cy,
      x2Meters: roundMetric(cx + radius),
      y2Meters: cy,
      heightM,
      thicknessM,
      wallType: params.wallType,
      shape_type: "cyl",
      geometry: {
        x: cx,
        y: cy,
        radius,
        h: heightM,
      },
    };
  }

  if (params.shapeType === "poly") {
    const minX = roundMetric(Math.min(params.startX, constrained.x));
    const minY = roundMetric(Math.min(params.startY, constrained.y));
    const maxX = roundMetric(Math.max(params.startX, constrained.x));
    const maxY = roundMetric(Math.max(params.startY, constrained.y));
    const width = Math.max(0.15, roundMetric(maxX - minX));
    const depth = Math.max(0.15, roundMetric(maxY - minY));
    const points = buildTriangleFromBounds(
      minX,
      minY,
      roundMetric(minX + width),
      roundMetric(minY + depth)
    );
    return {
      id: params.id,
      x1Meters: minX,
      y1Meters: minY,
      x2Meters: roundMetric(minX + width),
      y2Meters: roundMetric(minY + depth),
      heightM,
      thicknessM,
      wallType: params.wallType,
      shape_type: "poly",
      geometry: {
        x: minX,
        y: minY,
        width,
        depth,
        points,
        h: heightM,
      },
    };
  }

  const x1 = roundMetric(params.startX);
  const y1 = roundMetric(params.startY);
  const x2 = roundMetric(constrained.x);
  const y2 = roundMetric(constrained.y);
  return {
    id: params.id,
    x1Meters: x1,
    y1Meters: y1,
    x2Meters: x2,
    y2Meters: y2,
    heightM,
    thicknessM,
    wallType: params.wallType,
    shape_type: "line",
    geometry: {
      x1,
      y1,
      x2,
      y2,
      h: heightM,
    },
  };
}

/**
 * Devuelve los segmentos de contorno cerrado/abierto de la figura (para hit-testing o polígonos).
 */
export function toWallBoundarySegments(
  wall: PlacedWall,
  circleSamples = 24
): Segment2D[] {
  const resolved = resolveWallShape(wall);

  if (resolved.shapeType === "line") {
    return [
      { x1: resolved.x1, y1: resolved.y1, x2: resolved.x2, y2: resolved.y2 },
    ];
  }

  if (resolved.shapeType === "rect") {
    const c = resolved.corners;
    return [
      { x1: c[0][0], y1: c[0][1], x2: c[1][0], y2: c[1][1] },
      { x1: c[1][0], y1: c[1][1], x2: c[2][0], y2: c[2][1] },
      { x1: c[2][0], y1: c[2][1], x2: c[3][0], y2: c[3][1] },
      { x1: c[3][0], y1: c[3][1], x2: c[0][0], y2: c[0][1] },
    ];
  }

  if (resolved.shapeType === "poly") {
    const pts = resolved.points;
    const segs: Segment2D[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      segs.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    }
    return segs;
  }

  const segs: Segment2D[] = [];
  const step = (Math.PI * 2) / circleSamples;
  for (let i = 0; i < circleSamples; i++) {
    const a1 = i * step;
    const a2 = (i + 1) * step;
    segs.push({
      x1: resolved.cx + Math.cos(a1) * resolved.radius,
      y1: resolved.cy + Math.sin(a1) * resolved.radius,
      x2: resolved.cx + Math.cos(a2) * resolved.radius,
      y2: resolved.cy + Math.sin(a2) * resolved.radius,
    });
  }
  return segs;
}

/**
 * Manijas editables por el usuario según el tipo geométrico.
 */
export function getWallEditHandles(wall: PlacedWall): HandlePoint2D[] {
  const resolved = resolveWallShape(wall);

  if (resolved.shapeType === "line") {
    return [
      { x: resolved.x1, y: resolved.y1, index: 0 },
      { x: resolved.x2, y: resolved.y2, index: 1 },
    ];
  }

  if (resolved.shapeType === "rect") {
    return resolved.corners.map(([x, y], index) => ({ x, y, index }));
  }

  if (resolved.shapeType === "cyl") {
    return [{ x: resolved.cx + resolved.radius, y: resolved.cy, index: 0 }];
  }

  return resolved.points.map(([x, y], index) => ({ x, y, index }));
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

export function isPointInPolygon(
  px: number,
  py: number,
  points: Array<[number, number]>
): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i][0];
    const yi = points[i][1];
    const xj = points[j][0];
    const yj = points[j][1];
    const intersects =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function isPointInsideWallShape(
  px: number,
  py: number,
  wall: PlacedWall,
  edgeToleranceM: number
): boolean {
  const resolved = resolveWallShape(wall);

  if (resolved.shapeType === "line") {
    const tol = Math.max(resolved.thicknessM / 2, edgeToleranceM);
    return (
      pointToSegmentDistance(
        px,
        py,
        resolved.x1,
        resolved.y1,
        resolved.x2,
        resolved.y2
      ) <= tol
    );
  }

  if (resolved.shapeType === "rect") {
    const pad = edgeToleranceM * 0.5;
    return (
      px >= resolved.x - pad &&
      px <= resolved.x + resolved.width + pad &&
      py >= resolved.y - pad &&
      py <= resolved.y + resolved.depth + pad
    );
  }

  if (resolved.shapeType === "cyl") {
    return (
      Math.hypot(px - resolved.cx, py - resolved.cy) <=
      resolved.radius + edgeToleranceM * 0.5
    );
  }

  if (isPointInPolygon(px, py, resolved.points)) {
    return true;
  }
  const segs = toWallBoundarySegments(wall);
  return segs.some(
    (s) =>
      pointToSegmentDistance(px, py, s.x1, s.y1, s.x2, s.y2) <= edgeToleranceM
  );
}

/**
 * Traslada rígidamente una figura de muro manteniendo intacta su geometría y tamaño.
 */
export function translateWallShape(
  wall: PlacedWall,
  dx: number,
  dy: number
): PlacedWall {
  const resolved = resolveWallShape(wall);

  if (resolved.shapeType === "rect") {
    const nx = roundMetric(resolved.x + dx);
    const ny = roundMetric(resolved.y + dy);
    return {
      ...wall,
      x1Meters: nx,
      y1Meters: ny,
      x2Meters: roundMetric(nx + resolved.width),
      y2Meters: roundMetric(ny + resolved.depth),
      shape_type: "rect",
      geometry: {
        ...wall.geometry,
        x: nx,
        y: ny,
        width: roundMetric(resolved.width),
        depth: roundMetric(resolved.depth),
        height: roundMetric(resolved.depth),
        h: resolved.heightM,
      },
    };
  }

  if (resolved.shapeType === "cyl") {
    const cx = roundMetric(resolved.cx + dx);
    const cy = roundMetric(resolved.cy + dy);
    return {
      ...wall,
      x1Meters: cx,
      y1Meters: cy,
      x2Meters: roundMetric(cx + resolved.radius),
      y2Meters: cy,
      shape_type: "cyl",
      geometry: {
        ...wall.geometry,
        x: cx,
        y: cy,
        radius: roundMetric(resolved.radius),
        h: resolved.heightM,
      },
    };
  }

  if (resolved.shapeType === "poly") {
    const pts: Array<[number, number]> = resolved.points.map(([px, py]) => [
      roundMetric(px + dx),
      roundMetric(py + dy),
    ]);
    const bounds = computePointsBounds(pts);
    return {
      ...wall,
      x1Meters: roundMetric(bounds.minX),
      y1Meters: roundMetric(bounds.minY),
      x2Meters: roundMetric(bounds.maxX),
      y2Meters: roundMetric(bounds.maxY),
      shape_type: "poly",
      geometry: {
        ...wall.geometry,
        x: roundMetric(bounds.minX),
        y: roundMetric(bounds.minY),
        width: roundMetric(bounds.maxX - bounds.minX),
        depth: roundMetric(bounds.maxY - bounds.minY),
        points: pts,
        h: resolved.heightM,
      },
    };
  }

  const x1 = roundMetric(resolved.x1 + dx);
  const y1 = roundMetric(resolved.y1 + dy);
  const x2 = roundMetric(resolved.x2 + dx);
  const y2 = roundMetric(resolved.y2 + dy);
  return {
    ...wall,
    x1Meters: x1,
    y1Meters: y1,
    x2Meters: x2,
    y2Meters: y2,
    shape_type: "line",
    geometry: {
      ...wall.geometry,
      x1,
      y1,
      x2,
      y2,
      h: resolved.heightM,
    },
  };
}

/**
 * Escala uniformemente la posición y dimensiones del muro (calibración o realineación de plano).
 */
export function scaleWallShape(wall: PlacedWall, ratio: number): PlacedWall {
  const resolved = resolveWallShape(wall);

  if (resolved.shapeType === "rect") {
    const nx = roundMetric(resolved.x * ratio);
    const ny = roundMetric(resolved.y * ratio);
    const nw = Math.max(0.05, roundMetric(resolved.width * ratio));
    const nd = Math.max(0.05, roundMetric(resolved.depth * ratio));
    return {
      ...wall,
      x1Meters: nx,
      y1Meters: ny,
      x2Meters: roundMetric(nx + nw),
      y2Meters: roundMetric(ny + nd),
      shape_type: "rect",
      geometry: {
        ...wall.geometry,
        x: nx,
        y: ny,
        width: nw,
        depth: nd,
        height: nd,
        h: resolved.heightM,
      },
    };
  }

  if (resolved.shapeType === "cyl") {
    const cx = roundMetric(resolved.cx * ratio);
    const cy = roundMetric(resolved.cy * ratio);
    const r = Math.max(0.05, roundMetric(resolved.radius * ratio));
    return {
      ...wall,
      x1Meters: cx,
      y1Meters: cy,
      x2Meters: roundMetric(cx + r),
      y2Meters: cy,
      shape_type: "cyl",
      geometry: {
        ...wall.geometry,
        x: cx,
        y: cy,
        radius: r,
        h: resolved.heightM,
      },
    };
  }

  if (resolved.shapeType === "poly") {
    const pts: Array<[number, number]> = resolved.points.map(([px, py]) => [
      roundMetric(px * ratio),
      roundMetric(py * ratio),
    ]);
    const bounds = computePointsBounds(pts);
    return {
      ...wall,
      x1Meters: roundMetric(bounds.minX),
      y1Meters: roundMetric(bounds.minY),
      x2Meters: roundMetric(bounds.maxX),
      y2Meters: roundMetric(bounds.maxY),
      shape_type: "poly",
      geometry: {
        ...wall.geometry,
        x: roundMetric(bounds.minX),
        y: roundMetric(bounds.minY),
        width: Math.max(0.05, roundMetric(bounds.maxX - bounds.minX)),
        depth: Math.max(0.05, roundMetric(bounds.maxY - bounds.minY)),
        points: pts,
        h: resolved.heightM,
      },
    };
  }

  const x1 = roundMetric(resolved.x1 * ratio);
  const y1 = roundMetric(resolved.y1 * ratio);
  const x2 = roundMetric(resolved.x2 * ratio);
  const y2 = roundMetric(resolved.y2 * ratio);
  return {
    ...wall,
    x1Meters: x1,
    y1Meters: y1,
    x2Meters: x2,
    y2Meters: y2,
    shape_type: "line",
    geometry: {
      ...wall.geometry,
      x1,
      y1,
      x2,
      y2,
      h: resolved.heightM,
    },
  };
}

/**
 * Redimensiona una manija o vértice específico de la figura geométrica.
 */
export function resizeWallShapeVertex(
  wall: PlacedWall,
  vertexIndex: number,
  targetX: number,
  targetY: number,
  shiftKey = false
): PlacedWall {
  const resolved = resolveWallShape(wall);

  if (resolved.shapeType === "line") {
    const x1 = vertexIndex === 0 ? roundMetric(targetX) : resolved.x1;
    const y1 = vertexIndex === 0 ? roundMetric(targetY) : resolved.y1;
    const x2 = vertexIndex === 1 ? roundMetric(targetX) : resolved.x2;
    const y2 = vertexIndex === 1 ? roundMetric(targetY) : resolved.y2;
    return {
      ...wall,
      x1Meters: x1,
      y1Meters: y1,
      x2Meters: x2,
      y2Meters: y2,
      shape_type: "line",
      geometry: {
        ...wall.geometry,
        x1,
        y1,
        x2,
        y2,
        h: resolved.heightM,
      },
    };
  }

  if (resolved.shapeType === "rect") {
    const oppositeIdx = (vertexIndex + 2) % 4;
    const [anchorX, anchorY] = resolved.corners[oppositeIdx];
    const constrained = constrainDragEndPoint(
      anchorX,
      anchorY,
      targetX,
      targetY,
      "rect",
      shiftKey
    );
    const minX = roundMetric(Math.min(anchorX, constrained.x));
    const minY = roundMetric(Math.min(anchorY, constrained.y));
    const width = Math.max(0.08, roundMetric(Math.abs(constrained.x - anchorX)));
    const depth = Math.max(0.08, roundMetric(Math.abs(constrained.y - anchorY)));
    return {
      ...wall,
      x1Meters: minX,
      y1Meters: minY,
      x2Meters: roundMetric(minX + width),
      y2Meters: roundMetric(minY + depth),
      shape_type: "rect",
      geometry: {
        ...wall.geometry,
        x: minX,
        y: minY,
        width,
        depth,
        height: depth,
        h: resolved.heightM,
      },
    };
  }

  if (resolved.shapeType === "cyl") {
    const radius = Math.max(
      0.08,
      roundMetric(Math.hypot(targetX - resolved.cx, targetY - resolved.cy))
    );
    return {
      ...wall,
      x1Meters: roundMetric(resolved.cx),
      y1Meters: roundMetric(resolved.cy),
      x2Meters: roundMetric(resolved.cx + radius),
      y2Meters: roundMetric(resolved.cy),
      shape_type: "cyl",
      geometry: {
        ...wall.geometry,
        x: roundMetric(resolved.cx),
        y: roundMetric(resolved.cy),
        radius,
        h: resolved.heightM,
      },
    };
  }

  const pts = resolved.points.map<[number, number]>(([px, py], idx) =>
    idx === vertexIndex
      ? [roundMetric(targetX), roundMetric(targetY)]
      : [px, py]
  );
  const bounds = computePointsBounds(pts);
  return {
    ...wall,
    x1Meters: roundMetric(bounds.minX),
    y1Meters: roundMetric(bounds.minY),
    x2Meters: roundMetric(bounds.maxX),
    y2Meters: roundMetric(bounds.maxY),
    shape_type: "poly",
    geometry: {
      ...wall.geometry,
      x: roundMetric(bounds.minX),
      y: roundMetric(bounds.minY),
      width: Math.max(0.05, roundMetric(bounds.maxX - bounds.minX)),
      depth: Math.max(0.05, roundMetric(bounds.maxY - bounds.minY)),
      points: pts,
      h: resolved.heightM,
    },
  };
}

/**
 * Actualiza dimensiones paramétricas editadas desde el Panel de Propiedades.
 */
export function updateWallDimensions(
  wall: PlacedWall,
  patch: Partial<{
    heightM: number;
    thicknessM: number;
    width: number;
    depth: number;
    radius: number;
    wallType: WallType;
  }>
): PlacedWall {
  const resolved = resolveWallShape(wall);
  const nextHeightM =
    typeof patch.heightM === "number" && Number.isFinite(patch.heightM)
      ? Math.max(0.2, roundMetric(patch.heightM))
      : resolved.heightM;
  const nextThicknessM =
    typeof patch.thicknessM === "number" && Number.isFinite(patch.thicknessM)
      ? Math.max(0.02, roundMetric(patch.thicknessM))
      : resolved.thicknessM;
  const nextWallType = patch.wallType ?? wall.wallType;

  if (resolved.shapeType === "rect") {
    const nextW =
      typeof patch.width === "number" && Number.isFinite(patch.width)
        ? Math.max(0.08, roundMetric(patch.width))
        : roundMetric(resolved.width);
    const nextD =
      typeof patch.depth === "number" && Number.isFinite(patch.depth)
        ? Math.max(0.08, roundMetric(patch.depth))
        : roundMetric(resolved.depth);
    return {
      ...wall,
      wallType: nextWallType,
      heightM: nextHeightM,
      thicknessM: nextThicknessM,
      x1Meters: roundMetric(resolved.x),
      y1Meters: roundMetric(resolved.y),
      x2Meters: roundMetric(resolved.x + nextW),
      y2Meters: roundMetric(resolved.y + nextD),
      shape_type: "rect",
      geometry: {
        ...wall.geometry,
        x: roundMetric(resolved.x),
        y: roundMetric(resolved.y),
        width: nextW,
        depth: nextD,
        height: nextD,
        h: nextHeightM,
      },
    };
  }

  if (resolved.shapeType === "cyl") {
    const nextR =
      typeof patch.radius === "number" && Number.isFinite(patch.radius)
        ? Math.max(0.08, roundMetric(patch.radius))
        : roundMetric(resolved.radius);
    return {
      ...wall,
      wallType: nextWallType,
      heightM: nextHeightM,
      thicknessM: nextThicknessM,
      x1Meters: roundMetric(resolved.cx),
      y1Meters: roundMetric(resolved.cy),
      x2Meters: roundMetric(resolved.cx + nextR),
      y2Meters: roundMetric(resolved.cy),
      shape_type: "cyl",
      geometry: {
        ...wall.geometry,
        x: roundMetric(resolved.cx),
        y: roundMetric(resolved.cy),
        radius: nextR,
        h: nextHeightM,
      },
    };
  }

  if (resolved.shapeType === "poly") {
    const scaleX =
      typeof patch.width === "number" &&
      Number.isFinite(patch.width) &&
      resolved.width > 0.01
        ? Math.max(0.08, patch.width) / resolved.width
        : 1;
    const scaleY =
      typeof patch.depth === "number" &&
      Number.isFinite(patch.depth) &&
      resolved.depth > 0.01
        ? Math.max(0.08, patch.depth) / resolved.depth
        : 1;
    const nextPts: Array<[number, number]> =
      scaleX === 1 && scaleY === 1
        ? resolved.points
        : resolved.points.map(([px, py]) => [
            roundMetric(resolved.cx + (px - resolved.cx) * scaleX),
            roundMetric(resolved.cy + (py - resolved.cy) * scaleY),
          ]);
    const bounds = computePointsBounds(nextPts);
    return {
      ...wall,
      wallType: nextWallType,
      heightM: nextHeightM,
      thicknessM: nextThicknessM,
      x1Meters: roundMetric(bounds.minX),
      y1Meters: roundMetric(bounds.minY),
      x2Meters: roundMetric(bounds.maxX),
      y2Meters: roundMetric(bounds.maxY),
      shape_type: "poly",
      geometry: {
        ...wall.geometry,
        x: roundMetric(bounds.minX),
        y: roundMetric(bounds.minY),
        width: roundMetric(bounds.maxX - bounds.minX),
        depth: roundMetric(bounds.maxY - bounds.minY),
        points: nextPts,
        h: nextHeightM,
      },
    };
  }

  return {
    ...wall,
    wallType: nextWallType,
    heightM: nextHeightM,
    thicknessM: nextThicknessM,
    shape_type: "line",
    geometry: {
      ...wall.geometry,
      x1: resolved.x1,
      y1: resolved.y1,
      x2: resolved.x2,
      y2: resolved.y2,
      h: nextHeightM,
    },
  };
}

export function normalizeGeometryParams(
  wall: PlacedWall
): WallGeometryParams {
  const resolved = resolveWallShape(wall);
  if (resolved.shapeType === "rect") {
    return {
      x: roundMetric(resolved.x),
      y: roundMetric(resolved.y),
      width: roundMetric(resolved.width),
      depth: roundMetric(resolved.depth),
      height: roundMetric(resolved.depth),
      h: resolved.heightM,
    };
  }
  if (resolved.shapeType === "cyl") {
    return {
      x: roundMetric(resolved.cx),
      y: roundMetric(resolved.cy),
      radius: roundMetric(resolved.radius),
      h: resolved.heightM,
    };
  }
  if (resolved.shapeType === "poly") {
    return {
      x: roundMetric(resolved.x),
      y: roundMetric(resolved.y),
      width: roundMetric(resolved.width),
      depth: roundMetric(resolved.depth),
      points: resolved.points.map(([px, py]) => [
        roundMetric(px),
        roundMetric(py),
      ]),
      h: resolved.heightM,
    };
  }
  return {
    x1: roundMetric(resolved.x1),
    y1: roundMetric(resolved.y1),
    x2: roundMetric(resolved.x2),
    y2: roundMetric(resolved.y2),
    h: resolved.heightM,
  };
}
