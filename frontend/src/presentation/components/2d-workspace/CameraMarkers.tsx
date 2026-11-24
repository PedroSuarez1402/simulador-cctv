/**
 * Capa de Presentación - Espacio 2D: CameraMarkers
 * Responsabilidad Única (SRP): Renderizar conos ópticos y anillos circulares 360° (Fisheye cenital),
 * sectores concéntricos DORI, sombras de oclusión, zonas ciegas, iconos 2D diferenciados por
 * categoría (`dome | bullet | turret | ptz | fisheye | multisensor | box`) y asas de puntería.
 */
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  CameraCategoryType,
  PlacedCamera,
} from "@/domain/types";
import {
  getFisheyeCoverageMode,
  resolvePlacedCameraSpecs,
} from "@/domain/optics/CameraMetadataResolver";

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
  showCameraLabels?: boolean;
  scale: number;
  zoom: number;
  planW: number;
  planH: number;
  bgImage: HTMLImageElement | null;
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

function drawCategoryCameraGlyph2D(
  ctx: CanvasRenderingContext2D,
  category: CameraCategoryType,
  zenithal360: boolean,
  isSelected: boolean,
  zoom: number
): void {
  const fillPrimary = isSelected ? "#0284c7" : "#0f172a";

  if (category === "fisheye") {
    ctx.fillStyle = fillPrimary;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5 / zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(0, 0, 4.2 / zoom, 0, Math.PI * 2);
    ctx.fill();

    if (!zenithal360) {
      ctx.fillStyle = "#e0f2fe";
      ctx.beginPath();
      ctx.arc(5.5 / zoom, 0, 1.8 / zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (category === "dome" || category === "turret" || category === "ptz") {
    ctx.fillStyle = fillPrimary;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.arc(0, 0, 8 / zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = category === "ptz" ? "#f59e0b" : "#38bdf8";
    ctx.beginPath();
    ctx.arc(3.5 / zoom, 0, 3.2 / zoom, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (category === "multisensor") {
    ctx.fillStyle = fillPrimary;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.roundRect(-7 / zoom, -9.5 / zoom, 13 / zoom, 19 / zoom, 6 / zoom);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#38bdf8";
    for (const offsetY of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(4.2 / zoom, offsetY / zoom, 1.8 / zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // bullet | box
  ctx.fillStyle = fillPrimary;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2 / zoom;
  ctx.beginPath();
  ctx.roundRect(-9 / zoom, -6.5 / zoom, 15 / zoom, 13 / zoom, 3 / zoom);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(6 / zoom, -4 / zoom, 5 / zoom, 8 / zoom);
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
    scale,
    zoom,
    planW,
    planH,
    bgImage,
  } = opts;
  const m2px = (m: number) => m * scale;

  const shadowHatch = createLocalHatchPattern(
    ctx,
    "rgba(15, 23, 42, 0.32)",
    "rgba(15, 23, 42, 0.10)"
  );
  const deadZoneHatch = createLocalHatchPattern(
    ctx,
    "rgba(185, 28, 28, 0.42)",
    "rgba(239, 68, 68, 0.12)"
  );

  // 1. Zonas DORI (abanico direccional o círculo 360° Fisheye cenital), sombras y puntos ciegos
  for (const cam of cameras) {
    const isCamSelected = selected?.kind === "camera" && selected.id === cam.id;
    if (!showAllDoriCones && !isCamSelected) continue;

    const analysis = analyses[cam.id];
    if (!analysis) continue;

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
    const alphaMul = isCamSelected ? 1.0 : 0.65;

    if (analysis.occludedAreaRatio > 0.005 && analysis.unoccludedConeM.length >= 3) {
      ctx.save();
      ctx.beginPath();
      analysis.unoccludedConeM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.fillStyle = shadowHatch ?? "rgba(15, 23, 42, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.24)";
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.lineWidth = 1.2 / zoom;
      ctx.stroke();
      ctx.restore();
    }

    if (analysis.visibilityPolygonM.length >= 3) {
      ctx.save();
      ctx.beginPath();
      analysis.visibilityPolygonM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.clip();

      if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
        ctx.drawImage(bgImage, 0, 0, planW, planH);
      } else {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(0, 0, planW, planH);
      }

      const doriRgba: Record<string, string> = {
        detection: `rgba(59, 130, 246, ${0.13 * alphaMul})`,
        observation: `rgba(16, 185, 129, ${0.16 * alphaMul})`,
        recognition: `rgba(245, 158, 11, ${0.19 * alphaMul})`,
        identification: `rgba(239, 68, 68, ${0.22 * alphaMul})`,
      };

      const ordered = [...analysis.doriBands].reverse();
      for (const band of ordered) {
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
          ctx.lineWidth = (isCamSelected ? 1.6 : 1.0) / zoom;
          ctx.stroke();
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
          ctx.lineWidth = (isCamSelected ? 1.6 : 1.0) / zoom;
          ctx.stroke();
        }
      }

      if (!zenithal360 && !wall180 && analysis.deadZoneM > 0.05) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, m2px(analysis.deadZoneM), startAng, endAng, false);
        ctx.closePath();
        ctx.fillStyle = deadZoneHatch ?? "rgba(185, 28, 28, 0.18)";
        ctx.fill();
        ctx.strokeStyle = "#b91c1c";
        ctx.lineWidth = 1.4 / zoom;
        ctx.stroke();
      }

      ctx.restore();

      ctx.save();
      ctx.beginPath();
      analysis.visibilityPolygonM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.strokeStyle = isCamSelected ? "#0284c7" : "rgba(15, 23, 42, 0.45)";
      ctx.lineWidth = (isCamSelected ? 2.0 : 1.1) / zoom;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Iconos e indicadores visuales de cámara en capa superior
  for (const cam of cameras) {
    const isCamSelected = selected?.kind === "camera" && selected.id === cam.id;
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

  // 3. Asa interactiva de puntería / radio máximo en capa superior
  if (selected?.kind === "camera") {
    const selectedCam = cameras.find((c) => c.id === selected.id);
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
