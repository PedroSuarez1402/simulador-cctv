/**
 * Capa de Presentación: Custom Hook y utilidades useCanvasDraw
 * Encapsula las instrucciones nativas del Canvas 2D (ctx.beginPath, patrones de sombreado,
 * cuadrícula métrica, polígonos DORI con oclusión y renderizado de entidades).
 */
import { useCallback } from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
} from "@/domain/types";
import {
  DrawCameraMarkersOptions,
  drawCameraMarkers,
} from "@/presentation/components/2d-workspace/CameraMarkers";
import { drawLprZonesOverlay } from "@/presentation/components/2d-workspace/LprZoneCanvasOverlay";
import {
  drawSceneObjects2D,
  getObjectRotationHandlePx,
} from "@/presentation/components/2d-workspace/SceneObjects2DRenderer";
import {
  DraftWallState,
  renderDraftWallPreview,
  renderWallEntity,
} from "@/presentation/components/2d-workspace/WallCanvasRenderer";
import {
  DrawCalibrationOverlayOptions,
  drawCalibrationOverlay,
} from "@/presentation/components/2d-workspace/CalibrationOverlayRenderer";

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
  occlusionShadows: boolean;
  lprZones: boolean;
  cameraLabels: boolean;
  objectLabels: boolean;
  wallsAndGlass: boolean;
  objects3D: boolean;
}

export const DEFAULT_CANVAS_LAYERS: CanvasLayerVisibility = {
  doriCones: true,
  occlusionShadows: false,
  lprZones: true,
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

export type { DrawCalibrationOverlayOptions, DrawCameraMarkersOptions };
export { drawCalibrationOverlay, drawCameraMarkers, getObjectRotationHandlePx };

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

export function drawWallsAndObstacles(
  ctx: CanvasRenderingContext2D,
  wallOpts: DrawWallsOptions,
  objOpts: DrawObjectsOptions
): void {
  const { walls, selected, draftWall, scale, zoom } = wallOpts;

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

  // 3. Obstáculos y vehículos 3D proyectados en 2D
  drawSceneObjects2D(ctx, {
    objects: objOpts.objects,
    selected,
    hoveredObjectId: objOpts.hoveredObjectId,
    showAllObjectLabels: objOpts.showAllObjectLabels,
    scale: objOpts.scale,
    zoom: objOpts.zoom,
  });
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
    showOcclusionShadows: layers.occlusionShadows,
    showCameraLabels: layers.cameraLabels,
    scale,
    zoom,
    planW,
    planH,
    bgImage,
  });

  // Capa 2b: Franjas efectivas de validación LPR/ANPR
  drawLprZonesOverlay(ctx, {
    cameras: scene.cameras,
    catalog,
    analyses,
    selectedCameraId: selected?.kind === "camera" ? selected.id : null,
    visible: layers.lprZones,
    scale,
    zoom,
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
