/**
 * Capa de Presentación - Espacio 2D: SceneObjects2DRenderer
 * Responsabilidad Única (SRP): Renderizar los obstáculos y vehículos 3D proyectados
 * en el lienzo 2D, su indicador frontal de matrícula (para vehículos LPR), etiquetas
 * bajo demanda y la manija de rotación del objeto seleccionado.
 */
import { GLB_OBJECT_PRESETS, PlacedSceneObject } from "@/domain/types";
import {
  resolveObjectLongitudinalAxis2D,
  toCanvasRotationRad,
} from "@/domain/geometry/SceneTransform3D";
import { isVehicleSceneObject } from "@/domain/optics/LprAnalysisEngine";
import type { SelectedEntityRef } from "@/presentation/hooks/useCanvasDraw";

const PRESET_ACCENT_BY_TYPE = new Map<string, string>(
  GLB_OBJECT_PRESETS.map((p) => [p.type, p.accentHex])
);

export interface DrawSceneObjects2DOptions {
  objects: PlacedSceneObject[];
  selected: SelectedEntityRef | null;
  hoveredObjectId?: string | null;
  showAllObjectLabels?: boolean;
  scale: number;
  zoom: number;
}

export function getObjectRotationHandlePx(
  obj: PlacedSceneObject,
  scale: number,
  zoom: number
): { ox: number; oy: number; ow: number; od: number; hx: number; hy: number } {
  const ox = obj.xMeters * scale;
  const oy = obj.yMeters * scale;
  const ow = Math.max(16 / zoom, obj.widthM * scale);
  const od = Math.max(16 / zoom, obj.depthM * scale);
  const handleDistPx = od / 2 + 18 / zoom;
  const rad = toCanvasRotationRad(obj.rotationDeg);
  return {
    ox,
    oy,
    ow,
    od,
    hx: ox - handleDistPx * Math.sin(rad),
    hy: oy + handleDistPx * Math.cos(rad),
  };
}

function drawVehicleFrontIndicator(
  ctx: CanvasRenderingContext2D,
  ow: number,
  od: number,
  isLongAlongLocalX: boolean,
  isSelected: boolean,
  zoom: number
): void {
  const markerColor = isSelected ? "#fbbf24" : "#38bdf8";
  ctx.strokeStyle = markerColor;
  ctx.fillStyle = markerColor;
  ctx.lineCap = "round";
  ctx.lineWidth = 2.6 / zoom;

  if (!isLongAlongLocalX) {
    // Extremo corto frontal en y = +od / 2 (eje longitudinal local +Y)
    const barHalf = Math.max(3 / zoom, ow * 0.34);
    const barY = od / 2 - 2.5 / zoom;
    ctx.beginPath();
    ctx.moveTo(-barHalf, barY);
    ctx.lineTo(barHalf, barY);
    ctx.stroke();

    const tipY = od / 2 + 5 / zoom;
    const baseY = od / 2 + 0.5 / zoom;
    const chevHalf = Math.min(4.5 / zoom, ow * 0.18);
    ctx.beginPath();
    ctx.moveTo(0, tipY);
    ctx.lineTo(-chevHalf, baseY);
    ctx.lineTo(chevHalf, baseY);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // Caso con dimensiones invertidas (widthM > depthM): frente en x = +ow / 2 (eje longitudinal +X)
  const barHalf = Math.max(3 / zoom, od * 0.34);
  const barX = ow / 2 - 2.5 / zoom;
  ctx.beginPath();
  ctx.moveTo(barX, -barHalf);
  ctx.lineTo(barX, barHalf);
  ctx.stroke();

  const tipX = ow / 2 + 5 / zoom;
  const baseX = ow / 2 + 0.5 / zoom;
  const chevHalf = Math.min(4.5 / zoom, od * 0.18);
  ctx.beginPath();
  ctx.moveTo(tipX, 0);
  ctx.lineTo(baseX, -chevHalf);
  ctx.lineTo(baseX, chevHalf);
  ctx.closePath();
  ctx.fill();
}

export function drawSceneObjects2D(
  ctx: CanvasRenderingContext2D,
  opts: DrawSceneObjects2DOptions
): void {
  const { objects, selected, hoveredObjectId, showAllObjectLabels, scale, zoom } = opts;
  const m2px = (m: number) => m * scale;

  for (const obj of objects) {
    const isObjSelected = selected?.kind === "object" && selected.id === obj.id;
    const isObjHovered = hoveredObjectId === obj.id;
    const accent = PRESET_ACCENT_BY_TYPE.get(obj.type) ?? "#38bdf8";

    const ox = m2px(obj.xMeters);
    const oy = m2px(obj.yMeters);
    const ow = Math.max(12 / zoom, m2px(obj.widthM));
    const od = Math.max(12 / zoom, m2px(obj.depthM));

    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(toCanvasRotationRad(obj.rotationDeg));

    ctx.fillStyle = obj.blocksVision ? "rgba(15, 23, 42, 0.78)" : "rgba(30, 41, 59, 0.68)";
    ctx.strokeStyle = isObjSelected ? "#f59e0b" : isObjHovered ? "#0284c7" : accent;
    ctx.lineWidth = (isObjSelected ? 2.6 : isObjHovered ? 2.2 : 1.8) / zoom;
    ctx.beginPath();
    ctx.roundRect(-ow / 2, -od / 2, ow, od, 3 / zoom);
    ctx.fill();
    ctx.stroke();

    if (isVehicleSceneObject(obj)) {
      const { isLongAlongLocalX } = resolveObjectLongitudinalAxis2D(obj);
      drawVehicleFrontIndicator(ctx, ow, od, isLongAlongLocalX, isObjSelected, zoom);
    } else {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6 / zoom;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, od / 2 + 5 / zoom);
      ctx.stroke();
    }
    ctx.restore();

    const shouldRenderObjLabel =
      Boolean(showAllObjectLabels) || isObjSelected || isObjHovered;

    if (shouldRenderObjLabel) {
      ctx.save();
      const fontSize = Math.max(9.5, Math.round(10.5 / zoom));
      ctx.font = `700 ${fontSize}px sans-serif`;
      const tw = ctx.measureText(obj.label).width;
      const padX = 5.5 / zoom;
      const pillH = 15 / zoom;
      const pillW = tw + padX * 2;
      const px = ox - pillW / 2;
      const py = oy - od / 2 - pillH - 5 / zoom;
      ctx.fillStyle = isObjSelected
        ? "#005BAA"
        : isObjHovered
          ? "rgba(2, 132, 199, 0.94)"
          : "rgba(15, 23, 42, 0.88)";
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 4 / zoom);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(obj.label, ox, py + pillH / 2 + 0.5 / zoom);
      ctx.restore();
    }
  }

  // Manija amarilla de rotación para el objeto 3D seleccionado (capa superior)
  if (selected?.kind === "object") {
    const selectedObj = objects.find((o) => o.id === selected.id);
    if (selectedObj) {
      const { ox, oy, hx, hy } = getObjectRotationHandlePx(selectedObj, scale, zoom);
      ctx.save();
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 1.4 / zoom;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath();
      ctx.arc(hx, hy, 7 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
