/**
 * Capa de Presentación: Custom Hook y utilidades useCanvasDraw
 * Encapsula las instrucciones nativas del Canvas 2D (ctx.beginPath, patrones de sombreado,
 * cuadrícula métrica, polígonos DORI con oclusión y renderizado de entidades).
 */
import { useCallback } from "react";
import {
  CameraAnalysisResult,
  GLB_OBJECT_PRESETS,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
  WallType,
} from "@/domain/types";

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
  draftWall: { x1M: number; y1M: number; x2M: number; y2M: number; wallType: WallType } | null;
  scale: number;
  zoom: number;
}

export interface DrawObjectsOptions {
  objects: PlacedSceneObject[];
  selected: SelectedEntityRef | null;
  scale: number;
  zoom: number;
}

export interface DrawCameraMarkersOptions {
  cameras: PlacedCamera[];
  analyses: Record<string, CameraAnalysisResult>;
  selected: SelectedEntityRef | null;
  showAllDoriCones: boolean;
  scale: number;
  zoom: number;
  planW: number;
  planH: number;
  bgImage: HTMLImageElement | null;
}

export interface DrawCalibrationOverlayOptions {
  calibPtsPx: Array<{ x: number; y: number }>;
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

export function drawWallsAndObstacles(
  ctx: CanvasRenderingContext2D,
  wallOpts: DrawWallsOptions,
  objOpts: DrawObjectsOptions
): void {
  const { walls, selected, draftWall, scale, zoom } = wallOpts;
  const m2px = (m: number) => m * scale;

  // 1. Muros arquitectónicos
  for (const w of walls) {
    const isWallSelected = selected?.kind === "wall" && selected.id === w.id;
    const x1 = m2px(w.x1Meters);
    const y1 = m2px(w.y1Meters);
    const x2 = m2px(w.x2Meters);
    const y2 = m2px(w.y2Meters);

    ctx.save();
    ctx.lineCap = "round";
    if (w.wallType === "vidrio") {
      ctx.strokeStyle = isWallSelected ? "#06b6d4" : "rgba(14, 165, 233, 0.85)";
      ctx.lineWidth = Math.max(4 / zoom, m2px(w.thicknessM || 0.12));
      ctx.setLineDash([8 / zoom, 4 / zoom]);
    } else {
      ctx.strokeStyle = isWallSelected ? "#f59e0b" : "#1e293b";
      ctx.lineWidth = Math.max(5 / zoom, m2px(w.thicknessM || 0.2));
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isWallSelected) {
      for (const [vx, vy] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.5 / zoom;
        ctx.beginPath();
        ctx.arc(vx, vy, 5.5 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. Previsualización del muro en construcción
  if (draftWall) {
    const x1 = m2px(draftWall.x1M);
    const y1 = m2px(draftWall.y1M);
    const x2 = m2px(draftWall.x2M);
    const y2 = m2px(draftWall.y2M);
    const lenM = Math.hypot(draftWall.x2M - draftWall.x1M, draftWall.y2M - draftWall.y1M);

    ctx.save();
    ctx.strokeStyle = draftWall.wallType === "vidrio" ? "#06b6d4" : "#f97316";
    ctx.lineWidth = 5 / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
    ctx.fillText(
      `${draftWall.wallType === "vidrio" ? "Vidrio" : "Muro"}: ${lenM.toFixed(2)} m`,
      (x1 + x2) / 2 + 8 / zoom,
      (y1 + y2) / 2 - 8 / zoom
    );
    ctx.restore();
  }

  // 3. Obstáculos 3D (bounding box proyectada 2D)
  for (const obj of objOpts.objects) {
    const isObjSelected = selected?.kind === "object" && selected.id === obj.id;
    const preset = GLB_OBJECT_PRESETS.find((p) => p.type === obj.type);
    const accent = preset?.accentHex ?? "#38bdf8";

    const ox = m2px(obj.xMeters);
    const oy = m2px(obj.yMeters);
    const ow = Math.max(12 / zoom, m2px(obj.widthM));
    const od = Math.max(12 / zoom, m2px(obj.depthM));

    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate((obj.rotationDeg * Math.PI) / 180);

    ctx.fillStyle = obj.blocksVision ? "rgba(15, 23, 42, 0.82)" : "rgba(30, 41, 59, 0.72)";
    ctx.strokeStyle = isObjSelected ? "#f59e0b" : accent;
    ctx.lineWidth = (isObjSelected ? 2.6 : 1.8) / zoom;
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

    ctx.save();
    ctx.font = `600 ${Math.max(9, Math.round(10.5 / zoom))}px sans-serif`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(obj.label, ox - ow / 2, oy - od / 2 - 5 / zoom);
    ctx.restore();
  }
}

export function drawCameraMarkers(
  ctx: CanvasRenderingContext2D,
  opts: DrawCameraMarkersOptions
): void {
  const { cameras, analyses, selected, showAllDoriCones, scale, zoom, planW, planH, bgImage } = opts;
  const m2px = (m: number) => m * scale;

  const shadowHatch = createDiagonalHatchPattern(
    ctx,
    "rgba(15, 23, 42, 0.55)",
    "rgba(15, 23, 42, 0.22)"
  );
  const deadZoneHatch = createDiagonalHatchPattern(
    ctx,
    "rgba(185, 28, 28, 0.7)",
    "rgba(239, 68, 68, 0.24)"
  );

  // 1. Zonas DORI, sombras de obstáculos y puntos ciegos
  for (const cam of cameras) {
    const isCamSelected = selected?.kind === "camera" && selected.id === cam.id;
    if (!showAllDoriCones && !isCamSelected) continue;

    const analysis = analyses[cam.id];
    if (!analysis) continue;

    const cx = m2px(cam.xMeters);
    const cy = m2px(cam.yMeters);
    const panRad = (cam.panDeg * Math.PI) / 180;
    const halfFov = ((analysis.hfovDeg * Math.PI) / 180) * 0.5;
    const startAng = panRad - halfFov;
    const endAng = panRad + halfFov;
    const alphaMul = isCamSelected ? 1.0 : 0.65;

    // Sombra generada por obstáculos
    if (analysis.occludedAreaRatio > 0.005 && analysis.unoccludedConeM.length >= 3) {
      ctx.save();
      ctx.beginPath();
      analysis.unoccludedConeM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.fillStyle = shadowHatch ?? "rgba(15, 23, 42, 0.28)";
      ctx.fill();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.lineWidth = 1.2 / zoom;
      ctx.stroke();
      ctx.restore();
    }

    // Sectores concéntricos DORI recortados al polígono de visibilidad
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
        detection: `rgba(59, 130, 246, ${0.22 * alphaMul})`,
        observation: `rgba(16, 185, 129, ${0.28 * alphaMul})`,
        recognition: `rgba(245, 158, 11, ${0.34 * alphaMul})`,
        identification: `rgba(239, 68, 68, ${0.40 * alphaMul})`,
      };

      const ordered = [...analysis.doriBands].reverse();
      for (const band of ordered) {
        if (band.endM <= band.startM + 0.01) continue;
        const rInner = m2px(band.startM);
        const rOuter = m2px(band.endM);
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, startAng, endAng, false);
        ctx.arc(cx, cy, rInner, endAng, startAng, true);
        ctx.closePath();
        ctx.fillStyle = doriRgba[band.level] ?? "rgba(59,130,246,0.2)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, startAng, endAng, false);
        ctx.strokeStyle = band.colorHex;
        ctx.lineWidth = (isCamSelected ? 1.6 : 1.0) / zoom;
        ctx.stroke();
      }

      // Zona ciega basal
      if (analysis.deadZoneM > 0.05) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, m2px(analysis.deadZoneM), startAng, endAng, false);
        ctx.closePath();
        ctx.fillStyle = deadZoneHatch ?? "rgba(185, 28, 28, 0.35)";
        ctx.fill();
        ctx.strokeStyle = "#b91c1c";
        ctx.lineWidth = 1.4 / zoom;
        ctx.stroke();
      }

      ctx.restore();

      // Contorno del polígono de visibilidad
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

    // Asa interactiva de puntería y alcance
    if (isCamSelected) {
      const hx = cx + m2px(cam.maxReachM) * Math.cos(panRad);
      const hy = cy + m2px(cam.maxReachM) * Math.sin(panRad);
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

  // 2. Iconos e indicadores visuales de cámara en capa superior
  for (const cam of cameras) {
    const isCamSelected = selected?.kind === "camera" && selected.id === cam.id;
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

    ctx.fillStyle = isCamSelected ? "#0284c7" : "#0f172a";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.roundRect(-9 / zoom, -6.5 / zoom, 15 / zoom, 13 / zoom, 3 / zoom);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(6 / zoom, -4 / zoom, 5 / zoom, 8 / zoom);
    ctx.restore();

    // Etiqueta flotante con especificación
    ctx.save();
    const label = `${cam.name} (${cam.megapixels}MP · ${cam.focalLengthMm}mm)`;
    ctx.font = `bold ${Math.round(11 / zoom)}px sans-serif`;
    const tw = ctx.measureText(label).width;
    const px = cx - tw / 2 - 5 / zoom;
    const py = cy - 26 / zoom;
    ctx.fillStyle = isCamSelected ? "#0284c7" : "rgba(15, 23, 42, 0.88)";
    ctx.beginPath();
    ctx.roundRect(px, py, tw + 10 / zoom, 17 / zoom, 4 / zoom);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cx - tw / 2, py + 12.5 / zoom);
    ctx.restore();
  }
}

export function drawCalibrationOverlay(
  ctx: CanvasRenderingContext2D,
  opts: DrawCalibrationOverlayOptions
): void {
  const { calibPtsPx, zoom } = opts;
  if (calibPtsPx.length === 0) return;

  ctx.save();
  ctx.strokeStyle = "#d97706";
  ctx.fillStyle = "#f59e0b";
  ctx.lineWidth = 2.5 / zoom;
  for (const pt of calibPtsPx) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 6 / zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (calibPtsPx.length === 2) {
    const [p1, p2] = calibPtsPx;
    const distPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    ctx.setLineDash([7 / zoom, 4 / zoom]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
    ctx.fillText(`${distPx.toFixed(1)} px medidos`, midX + 8 / zoom, midY - 8 / zoom);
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
  draftWall: { x1M: number; y1M: number; x2M: number; y2M: number; wallType: WallType } | null,
  calibPtsPx: Array<{ x: number; y: number }>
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
    analyses,
    selected,
    showAllDoriCones,
    scale,
    zoom,
    planW,
    planH,
    bgImage,
  });

  // Capa 3: Muros arquitectónicos y obstáculos 3D
  drawWallsAndObstacles(
    ctx,
    { walls: scene.walls, selected, draftWall, scale, zoom },
    { objects: scene.objects, selected, scale, zoom }
  );

  // Capa 4: Regla de calibración métrica
  drawCalibrationOverlay(ctx, { calibPtsPx, zoom });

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
      draftWall: { x1M: number; y1M: number; x2M: number; y2M: number; wallType: WallType } | null,
      calibPtsPx: Array<{ x: number; y: number }>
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
        calibPtsPx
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
