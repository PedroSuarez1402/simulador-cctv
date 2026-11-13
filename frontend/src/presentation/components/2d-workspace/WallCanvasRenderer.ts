/**
 * Capa de Presentación - Espacio 2D: WallCanvasRenderer
 * Responsabilidad Única (SRP): Renderizar en Canvas 2D muros lineales, volúmenes geométricos
 * (rectángulos, cilindros y prismas triangulares/poligonales), sus manijas de edición y
 * previsualizaciones interactivas de trazo.
 */
import { PlacedWall, WallShapeType, WallType } from "@/domain/types";
import {
  buildWallFromDrag,
  getWallEditHandles,
  resolveWallShape,
} from "@/domain/geometry/WallShapeGeometry";

export interface DraftWallState {
  x1M: number;
  y1M: number;
  x2M: number;
  y2M: number;
  wallType: WallType;
  shapeType: WallShapeType;
  shiftKey?: boolean;
}

function applyWallMaterialStyle(
  ctx: CanvasRenderingContext2D,
  wallType: WallType,
  isSelected: boolean,
  isVolumetric: boolean,
  thicknessM: number,
  scale: number,
  zoom: number
): void {
  if (wallType === "vidrio") {
    ctx.strokeStyle = isSelected ? "#06b6d4" : "rgba(14, 165, 233, 0.9)";
    ctx.fillStyle = isSelected
      ? "rgba(6, 182, 212, 0.30)"
      : "rgba(56, 189, 248, 0.24)";
    ctx.lineWidth = isVolumetric
      ? (isSelected ? 2.5 : 2) / zoom
      : Math.max(4 / zoom, (thicknessM || 0.12) * scale);
    ctx.setLineDash([8 / zoom, 4 / zoom]);
  } else {
    ctx.strokeStyle = isSelected ? "#f59e0b" : "#0f172a";
    ctx.fillStyle = isSelected
      ? "rgba(180, 83, 9, 0.42)"
      : "rgba(30, 41, 59, 0.85)";
    ctx.lineWidth = isVolumetric
      ? (isSelected ? 2.5 : 1.8) / zoom
      : Math.max(5 / zoom, (thicknessM || 0.2) * scale);
    if (!isVolumetric) {
      ctx.strokeStyle = isSelected ? "#f59e0b" : "#1e293b";
    }
    ctx.setLineDash([]);
  }
}

export function renderWallEntity(
  ctx: CanvasRenderingContext2D,
  w: PlacedWall,
  isSelected: boolean,
  scale: number,
  zoom: number
): void {
  const m2px = (m: number) => m * scale;
  const resolved = resolveWallShape(w);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const isVolumetric = resolved.shapeType !== "line";
  applyWallMaterialStyle(
    ctx,
    w.wallType,
    isSelected,
    isVolumetric,
    resolved.thicknessM,
    scale,
    zoom
  );

  let screenSpanPx = 0;

  if (resolved.shapeType === "line") {
    const x1 = m2px(resolved.x1);
    const y1 = m2px(resolved.y1);
    const x2 = m2px(resolved.x2);
    const y2 = m2px(resolved.y2);
    screenSpanPx = Math.hypot(x2 - x1, y2 - y1) * zoom;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  } else if (resolved.shapeType === "rect") {
    const rx = m2px(resolved.x);
    const ry = m2px(resolved.y);
    const rw = m2px(resolved.width);
    const rd = m2px(resolved.depth);
    screenSpanPx = Math.hypot(rw, rd) * zoom;

    ctx.beginPath();
    ctx.rect(rx, ry, rw, rd);
    ctx.fill();
    ctx.stroke();
  } else if (resolved.shapeType === "cyl") {
    const cx = m2px(resolved.cx);
    const cy = m2px(resolved.cy);
    const rPx = Math.max(3 / zoom, m2px(resolved.radius));
    screenSpanPx = rPx * 2 * zoom;

    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const pts = resolved.points;
    if (pts.length >= 3) {
      screenSpanPx = Math.hypot(m2px(resolved.width), m2px(resolved.depth)) * zoom;
      ctx.beginPath();
      ctx.moveTo(m2px(pts[0][0]), m2px(pts[0][1]));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(m2px(pts[i][0]), m2px(pts[i][1]));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.setLineDash([]);

  if (isSelected) {
    const mx = m2px(resolved.cx);
    const my = m2px(resolved.cy);

    if (resolved.shapeType === "cyl") {
      ctx.strokeStyle = "rgba(245, 158, 11, 0.75)";
      ctx.lineWidth = 1.4 / zoom;
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(m2px(resolved.cx + resolved.radius), my);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Manijas amarillas para ajustar extremos, esquinas, radio o vértices
    for (const h of getWallEditHandles(w)) {
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.arc(m2px(h.x), m2px(h.y), 5.5 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Manija azul central para trasladar toda la figura geométrica rígidamente
    if (screenSpanPx >= 24) {
      const r = 7 / zoom;
      const arm = 3.2 / zoom;

      ctx.fillStyle = "#005BAA";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6 / zoom;
      ctx.beginPath();
      ctx.moveTo(mx - arm, my);
      ctx.lineTo(mx + arm, my);
      ctx.moveTo(mx, my - arm);
      ctx.lineTo(mx, my + arm);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function renderDraftWallPreview(
  ctx: CanvasRenderingContext2D,
  draftWall: DraftWallState,
  scale: number,
  zoom: number
): void {
  const m2px = (m: number) => m * scale;
  const x1 = m2px(draftWall.x1M);
  const y1 = m2px(draftWall.y1M);
  const x2 = m2px(draftWall.x2M);
  const y2 = m2px(draftWall.y2M);
  const isGlass = draftWall.wallType === "vidrio";
  const prefix = isGlass ? "Vidrio" : "Muro";

  const previewWall = buildWallFromDrag({
    id: "__draft__",
    startX: draftWall.x1M,
    startY: draftWall.y1M,
    endX: draftWall.x2M,
    endY: draftWall.y2M,
    wallType: draftWall.wallType,
    shapeType: draftWall.shapeType,
    shiftKey: draftWall.shiftKey,
  });
  const resolved = resolveWallShape(previewWall);

  ctx.save();
  ctx.lineJoin = "round";
  ctx.setLineDash([6 / zoom, 4 / zoom]);

  const strokeAccent = isGlass ? "#06b6d4" : "#f97316";
  const fillAccent = isGlass
    ? "rgba(6, 182, 212, 0.18)"
    : "rgba(249, 115, 22, 0.22)";

  if (resolved.shapeType === "line") {
    const lenM = Math.hypot(
      draftWall.x2M - draftWall.x1M,
      draftWall.y2M - draftWall.y1M
    );
    const isOrtho =
      Math.abs(draftWall.x1M - draftWall.x2M) < 0.02 ||
      Math.abs(draftWall.y1M - draftWall.y2M) < 0.02;

    ctx.strokeStyle = isOrtho
      ? isGlass
        ? "#0891b2"
        : "#ea580c"
      : strokeAccent;
    ctx.lineWidth = (isOrtho ? 6 : 5) / zoom;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = isOrtho ? "#047857" : "#0f172a";
    ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
    const orthoBadge = isOrtho ? " [Ortogonal]" : "";
    ctx.fillText(
      `${prefix}: ${lenM.toFixed(2)} m${orthoBadge}`,
      (x1 + x2) / 2 + 8 / zoom,
      (y1 + y2) / 2 - 8 / zoom
    );
    ctx.restore();
    return;
  }

  ctx.strokeStyle = draftWall.shiftKey && !isGlass ? "#ea580c" : strokeAccent;
  ctx.fillStyle = fillAccent;
  ctx.lineWidth = 2.4 / zoom;

  if (resolved.shapeType === "rect") {
    const rx = m2px(resolved.x);
    const ry = m2px(resolved.y);
    const rw = m2px(resolved.width);
    const rd = m2px(resolved.depth);
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rd);
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
    const sqBadge = draftWall.shiftKey ? " [Cuadrado]" : "";
    ctx.fillText(
      `${prefix} Rectángulo: ${resolved.width.toFixed(2)} × ${resolved.depth.toFixed(2)} m${sqBadge}`,
      rx,
      ry - 8 / zoom
    );
  } else if (resolved.shapeType === "cyl") {
    const cx = m2px(resolved.cx);
    const cy = m2px(resolved.cy);
    const rPx = m2px(resolved.radius);
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Radio guía desde centro al cursor
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
    ctx.fillText(
      `${prefix} Cilindro: R ${resolved.radius.toFixed(2)} m (Ø ${(resolved.radius * 2).toFixed(2)} m)`,
      cx + 8 / zoom,
      cy - rPx - 8 / zoom
    );
  } else {
    const pts = resolved.points;
    if (pts.length >= 3) {
      ctx.beginPath();
      ctx.moveTo(m2px(pts[0][0]), m2px(pts[0][1]));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(m2px(pts[i][0]), m2px(pts[i][1]));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
    const sqBadge = draftWall.shiftKey ? " [Equilátero]" : "";
    ctx.fillText(
      `${prefix} Prisma: ${resolved.width.toFixed(2)} × ${resolved.depth.toFixed(2)} m${sqBadge}`,
      m2px(resolved.x),
      m2px(resolved.y) - 8 / zoom
    );
  }

  ctx.restore();
}
