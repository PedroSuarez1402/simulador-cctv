/**
 * Capa de Presentación - Espacio 2D: LprZoneCanvasOverlay
 * Responsabilidad Única (SRP): Dibujar en el lienzo 2D las franjas efectivas de
 * captura LPR/ANPR (borde discontinuo cian/índigo + etiqueta métrica) respetando
 * el polígono de visibilidad real de cada cámara habilitada.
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
import { calculateCameraLprZone } from "@/domain/optics/LprAnalysisEngine";

export interface DrawLprZonesOptions {
  cameras: PlacedCamera[];
  catalog?: CameraCatalogItem[];
  analyses: Record<string, CameraAnalysisResult>;
  selectedCameraId: string | null;
  visible: boolean;
  scale: number;
  zoom: number;
}

export function drawLprZonesOverlay(
  ctx: CanvasRenderingContext2D,
  opts: DrawLprZonesOptions
): void {
  const { cameras, catalog, analyses, selectedCameraId, visible, scale, zoom } = opts;
  if (!visible) return;

  const m2px = (m: number) => m * scale;

  for (const cam of cameras) {
    if (!cam.lprEnabled) continue;

    const zone = calculateCameraLprZone(cam, catalog);
    if (!zone.hasValidWindow) continue;

    const analysis = analyses[cam.id];
    const specs = resolvePlacedCameraSpecs(cam, catalog);
    const fisheyeMode = getFisheyeCoverageMode(cam, specs.category, catalog);
    const zenithal360 = fisheyeMode === "circle_360";
    const wall180 = fisheyeMode === "semicircle_180";

    const cx = m2px(cam.xMeters);
    const cy = m2px(cam.yMeters);
    const panRad = (cam.panDeg * Math.PI) / 180;
    const halfFov = wall180
      ? Math.PI / 2
      : ((zone.hfovDeg * Math.PI) / 180) * 0.5;
    const startAng = panRad - halfFov;
    const endAng = panRad + halfFov;

    const rInner = m2px(zone.minDistM);
    const rOuter = m2px(zone.maxDistM);
    const isSelected = selectedCameraId === cam.id;

    ctx.save();
    if (analysis && analysis.visibilityPolygonM.length >= 3) {
      ctx.beginPath();
      analysis.visibilityPolygonM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.clip();
    }

    ctx.beginPath();
    if (zenithal360) {
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2, false);
      if (rInner > 0.5) {
        ctx.moveTo(cx + rInner, cy);
        ctx.arc(cx, cy, rInner, 0, Math.PI * 2, true);
      }
      ctx.fillStyle = isSelected ? "rgba(8, 145, 178, 0.20)" : "rgba(8, 145, 178, 0.13)";
      ctx.fill("evenodd");
    } else {
      ctx.arc(cx, cy, rOuter, startAng, endAng, false);
      ctx.arc(cx, cy, rInner, endAng, startAng, true);
      ctx.closePath();
      ctx.fillStyle = isSelected ? "rgba(8, 145, 178, 0.20)" : "rgba(8, 145, 178, 0.13)";
      ctx.fill();
    }

    ctx.strokeStyle = isSelected ? "#0e7490" : "#0891b2";
    ctx.lineWidth = (isSelected ? 2.2 : 1.7) / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Etiqueta técnica centrada en el tramo LPR a lo largo del eje óptico
    const midR = (rInner + rOuter) * 0.5;
    const lx = cx + midR * Math.cos(panRad);
    const ly = cy + midR * Math.sin(panRad);
    const label = `LPR ${zone.minDistM.toFixed(1)}m–${zone.maxDistM.toFixed(1)}m`;

    ctx.save();
    const fontSize = Math.max(9, Math.round(10 / zoom));
    ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const tw = ctx.measureText(label).width;
    const padX = 5 / zoom;
    const pillH = 14 / zoom;
    const pillW = tw + padX * 2;
    ctx.fillStyle = "rgba(14, 116, 144, 0.92)";
    ctx.beginPath();
    ctx.roundRect(lx - pillW / 2, ly - pillH / 2, pillW, pillH, 3.5 / zoom);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, lx, ly + 0.5 / zoom);
    ctx.restore();
  }
}
