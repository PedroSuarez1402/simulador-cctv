/**
 * Capa de Presentación - Espacio 2D: Canvas2DCaptureHelper
 * Responsabilidad Única (SRP): Renderizar el plano completo en un canvas offscreen
 * con márgenes calculados para exportación de informes PDF/DOCX, cargando el plano
 * por URL con `crossOrigin = "anonymous"` si aún no está en memoria.
 */
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  ProjectSceneState,
} from "@/domain/types";
import { loadCrossOriginImage } from "@/infrastructure/floorplan/FloorplanAssetUtils";
import {
  CanvasLayerVisibility,
  DEFAULT_CANVAS_LAYERS,
} from "@/presentation/hooks/useCanvasDraw";

export type RenderSceneFn = (
  ctx: CanvasRenderingContext2D,
  scene: ProjectSceneState,
  analyses: Record<string, CameraAnalysisResult>,
  bgImage: HTMLImageElement | null,
  selected: null,
  showCones: boolean,
  zoom: number,
  panOffset: { x: number; y: number },
  draftWall: null,
  calibPtsPx: Array<{ x: number; y: number }>,
  layers: CanvasLayerVisibility,
  hoveredObjectId: string | null,
  catalog?: CameraCatalogItem[]
) => void;

export function renderFullPlanToDataUrl(
  scene: ProjectSceneState,
  analyses: Record<string, CameraAnalysisResult>,
  bgImage: HTMLImageElement | null,
  renderCompleteScene: RenderSceneFn,
  catalog?: CameraCatalogItem[]
): string | null {
  if (typeof document === "undefined") return null;

  const pw = scene.floorPlan.widthPx || 1200;
  const ph = scene.floorPlan.heightPx || 750;
  const scale = scene.floorPlan.scalePxPerMeter || 25;

  let minX = 0;
  let minY = 0;
  let maxX = pw;
  let maxY = ph;

  for (const cam of scene.cameras) {
    const cx = cam.xMeters * scale;
    const cy = cam.yMeters * scale;
    const estHalfLabelW = Math.max(48, (cam.name.length * 7.5 + 18) * 0.5);
    minX = Math.min(minX, cx - estHalfLabelW - 14);
    maxX = Math.max(maxX, cx + estHalfLabelW + 14);
    minY = Math.min(minY, cy - 38);
    maxY = Math.max(maxY, cy + 22);
  }

  const pad = Math.max(56, Math.round(Math.max(pw, ph) * 0.06));
  const outW = Math.ceil(maxX - minX + pad * 2);
  const outH = Math.ceil(maxY - minY + pad * 2);

  const off = document.createElement("canvas");
  off.width = outW;
  off.height = outH;
  const ctx = off.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, outW, outH);

  renderCompleteScene(
    ctx,
    scene,
    analyses,
    bgImage,
    null,
    true,
    1.0,
    { x: Math.round(pad - minX), y: Math.round(pad - minY) },
    null,
    [],
    DEFAULT_CANVAS_LAYERS,
    null,
    catalog
  );
  return off.toDataURL("image/png");
}

export async function renderFullPlanToDataUrlAsync(
  scene: ProjectSceneState,
  analyses: Record<string, CameraAnalysisResult>,
  cachedBgImage: HTMLImageElement | null,
  renderCompleteScene: RenderSceneFn,
  catalog?: CameraCatalogItem[]
): Promise<string | null> {
  let effectiveBg = cachedBgImage;
  if (!effectiveBg && scene.floorPlan.dataUrl) {
    try {
      effectiveBg = await loadCrossOriginImage(scene.floorPlan.dataUrl);
    } catch {
      effectiveBg = null;
    }
  }
  return renderFullPlanToDataUrl(
    scene,
    analyses,
    effectiveBg,
    renderCompleteScene,
    catalog
  );
}
