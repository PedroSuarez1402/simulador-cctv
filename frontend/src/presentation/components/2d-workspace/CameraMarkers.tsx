/**
 * Capa de Presentación - Espacio 2D: CameraMarkers
 * Responsabilidad Única (SRP): Renderizar en pasadas ordenadas las sombras de oclusión
 * opcionales (solo cámara activa), los polígonos visibles DORI sin interferencia mutua,
 * los glifos 2D de cámara por categoría y el asa de puntería de la cámara seleccionada.
 */
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  PlacedCamera,
} from "@/domain/types";
import {
  getFisheyeCoverageMode,
  resolvePlacedCameraSpecs,
} from "@/domain/optics/CameraMetadataResolver";
import { drawCategoryCameraGlyph2D } from "./CameraGlyph2DRenderer";

export interface SelectedCameraEntityRef {
  kind: "camera" | "wall" | "object";
  id: string;
}

export interface DrawCameraMarkersOptions {
  cameras: PlacedCamera[];
  catalog?: CameraCatalogItem[];
  analyses: Record<string, CameraAnalysisResult>;
  selected: SelectedCameraEntityRef | null;
  showAllDoriCones: boolean;
  showOcclusionShadows?: boolean;
  showCameraLabels?: boolean;
  scale: number;
  zoom: number;
  planW: number;
  planH: number;
  bgImage?: HTMLImageElement | null;
}

function createLocalHatchPattern(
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

function tracePolygonPath(
  ctx: CanvasRenderingContext2D,
  points: Array<[number, number]>,
  m2px: (m: number) => number
): void {
  if (points.length === 0) return;
  points.forEach(([mx, my], idx) => {
    const px = m2px(mx);
    const py = m2px(my);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
}

export function drawCameraMarkers(
  ctx: CanvasRenderingContext2D,
  opts: DrawCameraMarkersOptions
): void {
  const {
    cameras,
    catalog,
    analyses,
    selected,
    showAllDoriCones,
    showOcclusionShadows = false,
    scale,
    zoom,
    planW,
    planH,
  } = opts;
  const m2px = (m: number) => m * scale;

  const selectedCameraId = selected?.kind === "camera" ? selected.id : null;

  const deadZoneHatch = createLocalHatchPattern(
    ctx,
    "rgba(185, 28, 28, 0.42)",
    "rgba(239, 68, 68, 0.12)"
  );

  // Pasada 1: Sombra de oclusión opcional (exclusivamente para la cámara seleccionada,
  // usando fill "evenodd" recortado al plano para no invadir otras habitaciones ni borrar conos).
  if (showOcclusionShadows && selectedCameraId) {
    const selectedCam = cameras.find((c) => c.id === selectedCameraId);
    const selectedAnalysis = selectedCam ? analyses[selectedCam.id] : undefined;
    if (
      selectedCam &&
      selectedAnalysis &&
      selectedAnalysis.occludedAreaRatio > 0.005 &&
      selectedAnalysis.unoccludedConeM.length >= 3
    ) {
      const shadowHatch = createLocalHatchPattern(
        ctx,
        "rgba(15, 23, 42, 0.22)",
        "rgba(15, 23, 42, 0.06)"
      );
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, planW, planH);
      ctx.clip();

      ctx.beginPath();
      tracePolygonPath(ctx, selectedAnalysis.unoccludedConeM, m2px);
      if (selectedAnalysis.visibilityPolygonM.length >= 3) {
        tracePolygonPath(ctx, selectedAnalysis.visibilityPolygonM, m2px);
      }
      ctx.fillStyle = shadowHatch ?? "rgba(15, 23, 42, 0.10)";
      ctx.fill("evenodd");

      ctx.beginPath();
      tracePolygonPath(ctx, selectedAnalysis.unoccludedConeM, m2px);
      ctx.strokeStyle = "rgba(15, 23, 42, 0.20)";
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.lineWidth = 1.1 / zoom;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pasada 2: Conos DORI estrictamente recortados por `visibilityPolygonM` (muros opacos).
  // Se dibujan primero las cámaras secundarias y al final la seleccionada, sin repintar fondo.
  const orderedCameras = [...cameras].sort((a, b) => {
    if (a.id === selectedCameraId) return 1;
    if (b.id === selectedCameraId) return -1;
    return 0;
  });

  for (const cam of orderedCameras) {
    const isCamSelected = selectedCameraId === cam.id;
    if (!showAllDoriCones && !isCamSelected) continue;

    const analysis = analyses[cam.id];
    if (!analysis || analysis.visibilityPolygonM.length < 3) continue;

    const specs = resolvePlacedCameraSpecs(cam, catalog);
    const fisheyeMode = getFisheyeCoverageMode(cam, specs.category, catalog);
    const zenithal360 = fisheyeMode === "circle_360";
    const wall180 = fisheyeMode === "semicircle_180";

    const cx = m2px(cam.xMeters);
    const cy = m2px(cam.yMeters);
    const panRad = (cam.panDeg * Math.PI) / 180;
    const halfFov = wall180 ? Math.PI / 2 : ((analysis.hfovDeg * Math.PI) / 180) * 0.5;
    const startAng = panRad - halfFov;
    const endAng = panRad + halfFov;
    const alphaMul = selectedCameraId ? (isCamSelected ? 1.0 : 0.45) : 0.72;

    ctx.save();
    ctx.beginPath();
    tracePolygonPath(ctx, analysis.visibilityPolygonM, m2px);
    ctx.clip();

    const doriRgba: Record<string, string> = {
      detection: `rgba(59, 130, 246, ${0.13 * alphaMul})`,
      observation: `rgba(16, 185, 129, ${0.16 * alphaMul})`,
      recognition: `rgba(245, 158, 11, ${0.19 * alphaMul})`,
      identification: `rgba(239, 68, 68, ${0.22 * alphaMul})`,
    };

    const orderedBands = [...analysis.doriBands].reverse();
    for (const band of orderedBands) {
      if (band.endM <= band.startM + 0.01) continue;
      const rInner = m2px(band.startM);
      const rOuter = m2px(band.endM);

      if (zenithal360) {
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, 0, Math.PI * 2, false);
        if (rInner > 0.5) {
          ctx.moveTo(cx + rInner, cy);
          ctx.arc(cx, cy, rInner, 0, Math.PI * 2, true);
        }
        ctx.fillStyle = doriRgba[band.level] ?? "rgba(59, 130, 246, 0.12)";
        ctx.fill("evenodd");

        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, 0, Math.PI * 2, false);
        ctx.strokeStyle = band.colorHex;
        ctx.globalAlpha = isCamSelected ? 1 : 0.55;
        ctx.lineWidth = (isCamSelected ? 1.5 : 0.9) / zoom;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, startAng, endAng, false);
        ctx.arc(cx, cy, rInner, endAng, startAng, true);
        ctx.closePath();
        ctx.fillStyle = doriRgba[band.level] ?? "rgba(59, 130, 246, 0.12)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, startAng, endAng, false);
        ctx.strokeStyle = band.colorHex;
        ctx.globalAlpha = isCamSelected ? 1 : 0.55;
        ctx.lineWidth = (isCamSelected ? 1.5 : 0.9) / zoom;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    if (!zenithal360 && !wall180 && analysis.deadZoneM > 0.05) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, m2px(analysis.deadZoneM), startAng, endAng, false);
      ctx.closePath();
      ctx.fillStyle = deadZoneHatch ?? "rgba(185, 28, 28, 0.18)";
      ctx.fill();
      ctx.strokeStyle = isCamSelected ? "#b91c1c" : "rgba(185, 28, 28, 0.5)";
      ctx.lineWidth = (isCamSelected ? 1.4 : 0.9) / zoom;
      ctx.stroke();
    }

    ctx.restore();

    ctx.save();
    ctx.beginPath();
    tracePolygonPath(ctx, analysis.visibilityPolygonM, m2px);
    ctx.strokeStyle = isCamSelected ? "#0284c7" : "rgba(15, 23, 42, 0.28)";
    ctx.lineWidth = (isCamSelected ? 1.9 : 1.0) / zoom;
    ctx.stroke();
    ctx.restore();
  }

  // Pasada 3: Iconos e indicadores visuales de cámara en capa superior
  for (const cam of cameras) {
    const isCamSelected = selectedCameraId === cam.id;
    const specs = resolvePlacedCameraSpecs(cam, catalog);
    const fisheyeMode = getFisheyeCoverageMode(cam, specs.category, catalog);
    const zenithal360 = fisheyeMode === "circle_360";
    const wall180 = fisheyeMode === "semicircle_180";
    const cx = m2px(cam.xMeters);
    const cy = m2px(cam.yMeters);
    const panRad = (cam.panDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(panRad);

    if (isCamSelected) {
      ctx.fillStyle = "rgba(14, 165, 233, 0.25)";
      ctx.beginPath();
      ctx.arc(0, 0, 15 / zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    drawCategoryCameraGlyph2D(ctx, specs.category, zenithal360, isCamSelected, zoom);
    ctx.restore();

    if (opts.showCameraLabels !== false) {
      ctx.save();
      const fisheyeSuffix = zenithal360 ? " 360°" : wall180 ? " 180°" : "";
      const label = isCamSelected
        ? `${cam.name} · ${specs.brand} · ${specs.categoryLabel}${fisheyeSuffix}`
        : cam.name;
      const fontSize = Math.max(9.5, Math.round(10 / zoom));
      ctx.font = `700 ${fontSize}px sans-serif`;
      const tw = ctx.measureText(label).width;
      const padX = 4.5 / zoom;
      const pillH = 14 / zoom;
      const px = cx - tw / 2 - padX;
      const py = cy - 22 / zoom;
      ctx.fillStyle = isCamSelected ? "#005BAA" : "rgba(15, 23, 42, 0.86)";
      ctx.beginPath();
      ctx.roundRect(px, py, tw + padX * 2, pillH, 3.5 / zoom);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.fillText(label, cx - tw / 2, py + pillH / 2 + 0.5 / zoom);
      ctx.restore();
    }
  }

  // Pasada 4: Asa interactiva de puntería / radio máximo de la cámara seleccionada
  if (selectedCameraId) {
    const selectedCam = cameras.find((c) => c.id === selectedCameraId);
    if (selectedCam) {
      const cx = m2px(selectedCam.xMeters);
      const cy = m2px(selectedCam.yMeters);
      const panRad = (selectedCam.panDeg * Math.PI) / 180;
      const hx = cx + m2px(selectedCam.maxReachM) * Math.cos(panRad);
      const hy = cy + m2px(selectedCam.maxReachM) * Math.sin(panRad);

      ctx.save();
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 1.4 / zoom;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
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

export class CameraMarkersRenderer {
  public static render(
    ctx: CanvasRenderingContext2D,
    options: DrawCameraMarkersOptions
  ): void {
    drawCameraMarkers(ctx, options);
  }
}

export const CameraMarkers = {
  render: CameraMarkersRenderer.render,
};
