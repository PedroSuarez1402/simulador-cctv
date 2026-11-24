/**
 * Capa de Presentación: Custom Hook y utilidades useCanvasDraw
 * Encapsula las instrucciones nativas del Canvas 2D (ctx.beginPath, patrones de sombreado,
 * cuadrícula métrica, polígonos DORI con oclusión y renderizado de entidades).
 */
import { useCallback } from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  GLB_OBJECT_PRESETS,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
} from "@/domain/types";
import {
  DrawCameraMarkersOptions,
  drawCameraMarkers,
} from "@/presentation/components/2d-workspace/CameraMarkers";
import {
  DraftWallState,
  renderDraftWallPreview,
  renderWallEntity,
} from "@/presentation/components/2d-workspace/WallCanvasRenderer";
import {
  DEFAULT_SCALE_PX_PER_METER,
  computePixelDistance,
  formatMeasuredMeters,
} from "@/domain/geometry/ScaleCalibration";

export type { DraftWallState };

export interface SelectedEntityRef {
  kind: "camera" | "wall" | "object";
  id: string;
}

export type ActiveToolMode =
  | "select"
  | "pan"
  | "draw_wall_muro"
  | "draw_wall_vidrio"
  | "calibrate_scale";

export interface CanvasLayerVisibility {
  doriCones: boolean;
  cameraLabels: boolean;
  objectLabels: boolean;
  wallsAndGlass: boolean;
  objects3D: boolean;
}

export const DEFAULT_CANVAS_LAYERS: CanvasLayerVisibility = {
  doriCones: true,
  cameraLabels: true,
  objectLabels: false,
  wallsAndGlass: true,
  objects3D: true,
};

export interface DrawFloorplanOptions {
  planW: number;
  planH: number;
  scale: number;
  zoom: number;
  bgImage: HTMLImageElement | null;
}

export interface DrawWallsOptions {
  walls: PlacedWall[];
  selected: SelectedEntityRef | null;
  draftWall: DraftWallState | null;
  scale: number;
  zoom: number;
  visible?: boolean;
}

export interface DrawObjectsOptions {
  objects: PlacedSceneObject[];
  selected: SelectedEntityRef | null;
  hoveredObjectId?: string | null;
  showAllObjectLabels?: boolean;
  visible?: boolean;
  scale: number;
  zoom: number;
}

export type { DrawCameraMarkersOptions };
export { drawCameraMarkers };

export interface DrawCalibrationOverlayOptions {
  calibPtsPx: Array<{ x: number; y: number }>;
  scale: number;
  zoom: number;
}

/**
 * Crea un patrón de rayas diagonales para zonas de sombra u oclusión.
 */
export function createDiagonalHatchPattern(
  ctx: CanvasRenderingContext2D,
  strokeHex: string,
  bgFill: string
): CanvasPattern | null {
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = 12;
  tile.height = 12;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;
  tctx.fillStyle = bgFill;
  tctx.fillRect(0, 0, 12, 12);
  tctx.strokeStyle = strokeHex;
  tctx.lineWidth = 1.5;
  tctx.beginPath();
  tctx.moveTo(-2, 14);
  tctx.lineTo(14, -2);
  tctx.stroke();
  return ctx.createPattern(tile, "repeat");
}

export function drawFloorplanBackground(
  ctx: CanvasRenderingContext2D,
  opts: DrawFloorplanOptions
): void {
  const { planW, planH, scale, zoom, bgImage } = opts;

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, planW, planH);

  if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
    ctx.drawImage(bgImage, 0, 0, planW, planH);
  } else {
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1 / zoom;
    for (let x = 0; x <= planW; x += scale) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, planH);
      ctx.stroke();
    }
    for (let y = 0; y <= planH; y += scale) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(planW, y);
      ctx.stroke();
    }
  }

  // Borde exterior del plano
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2 / zoom;
  ctx.strokeRect(0, 0, planW, planH);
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
  const rad = (obj.rotationDeg * Math.PI) / 180;
  return {
    ox,
    oy,
    ow,
    od,
    hx: ox - handleDistPx * Math.sin(rad),
    hy: oy + handleDistPx * Math.cos(rad),
  };
}

export function drawWallsAndObstacles(
  ctx: CanvasRenderingContext2D,
  wallOpts: DrawWallsOptions,
  objOpts: DrawObjectsOptions
): void {
  const { walls, selected, draftWall, scale, zoom } = wallOpts;
  const m2px = (m: number) => m * scale;

  // 1. Muros arquitectónicos y volúmenes geométricos
  if (wallOpts.visible !== false) {
    for (const w of walls) {
      const isWallSelected = selected?.kind === "wall" && selected.id === w.id;
      renderWallEntity(ctx, w, isWallSelected, scale, zoom);
    }
  }

  // 2. Previsualización del trazado activo (línea o figura volumétrica)
  if (draftWall) {
    renderDraftWallPreview(ctx, draftWall, scale, zoom);
  }

  if (objOpts.visible === false) {
    return;
  }

  // 3. Obstáculos 3D (bounding box proyectada 2D)
  for (const obj of objOpts.objects) {
    const isObjSelected = selected?.kind === "object" && selected.id === obj.id;
    const isObjHovered = objOpts.hoveredObjectId === obj.id;
    const preset = GLB_OBJECT_PRESETS.find((p) => p.type === obj.type);
    const accent = preset?.accentHex ?? "#38bdf8";

    const ox = m2px(obj.xMeters);
    const oy = m2px(obj.yMeters);
    const ow = Math.max(12 / zoom, m2px(obj.widthM));
    const od = Math.max(12 / zoom, m2px(obj.depthM));

    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate((obj.rotationDeg * Math.PI) / 180);

    ctx.fillStyle = obj.blocksVision ? "rgba(15, 23, 42, 0.78)" : "rgba(30, 41, 59, 0.68)";
    ctx.strokeStyle = isObjSelected ? "#f59e0b" : isObjHovered ? "#0284c7" : accent;
    ctx.lineWidth = (isObjSelected ? 2.6 : isObjHovered ? 2.2 : 1.8) / zoom;
    ctx.beginPath();
    ctx.roundRect(-ow / 2, -od / 2, ow, od, 3 / zoom);
    ctx.fill();
    ctx.stroke();

    // Flecha de orientación hacia el frente
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6 / zoom;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, od / 2 + 5 / zoom);
    ctx.stroke();
    ctx.restore();

    // Etiqueta limpia: oculta por defecto, visible al hacer hover, seleccionar o activar capa explícita
    const shouldRenderObjLabel =
      Boolean(objOpts.showAllObjectLabels) || isObjSelected || isObjHovered;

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

  // 4. Manija amarilla de rotación para el objeto 3D seleccionado (capa superior)
  if (selected?.kind === "object") {
    const selectedObj = objOpts.objects.find((o) => o.id === selected.id);
    if (selectedObj) {
      const { ox, oy, hx, hy } = getObjectRotationHandlePx(
        selectedObj,
        scale,
        zoom
      );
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

export function drawCalibrationOverlay(
  ctx: CanvasRenderingContext2D,
  opts: DrawCalibrationOverlayOptions
): void {
  const { calibPtsPx, scale, zoom } = opts;
  if (calibPtsPx.length === 0) return;

  ctx.save();
  ctx.strokeStyle = "#059669";
  ctx.fillStyle = "#10b981";
  ctx.lineWidth = 2.5 / zoom;
  for (const pt of calibPtsPx) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 6 / zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (calibPtsPx.length === 2) {
    const [p1, p2] = calibPtsPx;
    const distPx = computePixelDistance(p1, p2);
    const measuredMeters = formatMeasuredMeters(distPx, scale || DEFAULT_SCALE_PX_PER_METER);
    ctx.setLineDash([7 / zoom, 4 / zoom]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    const label = `${measuredMeters} m (${distPx.toFixed(0)} px)`;
    const fontSize = Math.max(10, Math.round(12 / zoom));
    ctx.font = `bold ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const padX = 6 / zoom;
    const padY = 4 / zoom;
    const textWidth = ctx.measureText(label).width;
    const boxX = midX + 8 / zoom;
    const boxY = midY - fontSize - padY * 2 - 4 / zoom;
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, textWidth + padX * 2, fontSize + padY * 2, 4 / zoom);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, boxX + padX, boxY + fontSize + padY * 0.6);
  }
  ctx.restore();
}

/**
 * Renderiza la escena 2D completa en el contexto del canvas con todas las capas orquestadas.
 */
export function renderCompleteScene2D(
  ctx: CanvasRenderingContext2D,
  scene: ProjectSceneState,
  analyses: Record<string, CameraAnalysisResult>,
  bgImage: HTMLImageElement | null,
  selected: SelectedEntityRef | null,
  showAllDoriCones: boolean,
  zoom: number,
  panOffset: { x: number; y: number },
  draftWall: DraftWallState | null,
  calibPtsPx: Array<{ x: number; y: number }>,
  layers: CanvasLayerVisibility = DEFAULT_CANVAS_LAYERS,
  hoveredObjectId: string | null = null,
  catalog?: CameraCatalogItem[]
): void {
  const scale = scene.floorPlan.scalePxPerMeter || 25;
  const planW = scene.floorPlan.widthPx || 1200;
  const planH = scene.floorPlan.heightPx || 750;

  ctx.save();
  ctx.translate(panOffset.x, panOffset.y);
  ctx.scale(zoom, zoom);

  // Capa 1: Fondo y cuadrícula
  drawFloorplanBackground(ctx, { planW, planH, scale, zoom, bgImage });

  // Capa 2: Conos DORI y marcadores ópticos
  drawCameraMarkers(ctx, {
    cameras: scene.cameras,
    catalog,
    analyses,
    selected,
    showAllDoriCones: layers.doriCones && showAllDoriCones,
    showCameraLabels: layers.cameraLabels,
    scale,
    zoom,
    planW,
    planH,
    bgImage,
  });

  // Capa 3: Muros arquitectónicos y obstáculos 3D
  drawWallsAndObstacles(
    ctx,
    {
      walls: scene.walls,
      selected,
      draftWall,
      scale,
      zoom,
      visible: layers.wallsAndGlass,
    },
    {
      objects: scene.objects,
      selected,
      hoveredObjectId,
      showAllObjectLabels: layers.objectLabels,
      visible: layers.objects3D,
      scale,
      zoom,
    }
  );

  // Capa 4: Regla de calibración métrica y cinta métrica en vivo
  drawCalibrationOverlay(ctx, { calibPtsPx, scale, zoom });

  ctx.restore();
}

export function useCanvasDraw() {
  const render = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      scene: ProjectSceneState,
      analyses: Record<string, CameraAnalysisResult>,
      bgImage: HTMLImageElement | null,
      selected: SelectedEntityRef | null,
      showAllDoriCones: boolean,
      zoom: number,
      panOffset: { x: number; y: number },
      draftWall: DraftWallState | null,
      calibPtsPx: Array<{ x: number; y: number }>,
      layers: CanvasLayerVisibility = DEFAULT_CANVAS_LAYERS,
      hoveredObjectId: string | null = null,
      catalog?: CameraCatalogItem[]
    ) => {
      renderCompleteScene2D(
        ctx,
        scene,
        analyses,
        bgImage,
        selected,
        showAllDoriCones,
        zoom,
        panOffset,
        draftWall,
        calibPtsPx,
        layers,
        hoveredObjectId,
        catalog
      );
    },
    []
  );

  return {
    render,
    drawFloorplanBackground,
    drawWallsAndObstacles,
    drawCameraMarkers,
    drawCalibrationOverlay,
  };
}
