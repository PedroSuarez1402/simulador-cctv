/**
 * Capa de Presentación - Elevación Lateral: BlindSpotIndicator
 * Renderiza la zona muerta basal (punto ciego) en el suelo, marcas DORI y siluetas de obstáculos intersectados.
 */
import {
  CameraAnalysisResult,
  PlacedCamera,
  PlacedSceneObject,
} from "@/domain/types";

export interface DrawBlindSpotOptions {
  ctx: CanvasRenderingContext2D;
  camera: PlacedCamera;
  analysis: CameraAnalysisResult;
  objects: PlacedSceneObject[];
  camX: number;
  groundY: number;
  cw: number;
  padL: number;
  padR: number;
  maxDist: number;
  mx: (distM: number) => number;
  my: (heightM: number) => number;
}

export class BlindSpotIndicatorRenderer {
  public static draw(opts: DrawBlindSpotOptions): void {
    const { ctx, camera, analysis, objects, camX, groundY, cw, padL, padR, maxDist, mx, my } = opts;

    // 1. Resaltado de la zona muerta (punto ciego) basal en el suelo
    if (analysis.deadZoneM > 0.05) {
      const dzX = mx(analysis.deadZoneM);
      ctx.fillStyle = "rgba(239, 68, 68, 0.30)";
      ctx.fillRect(camX, groundY - 7, Math.max(2, dzX - camX), 7);
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(camX, groundY);
      ctx.lineTo(dzX, groundY);
      ctx.stroke();

      ctx.fillStyle = "#fca5a5";
      ctx.font = "bold 10px sans-serif";
      ctx.fillText(`Ciego: ${analysis.deadZoneM.toFixed(2)} m`, camX + 6, groundY - 10);
    }

    // 2. Marcas de umbrales DORI en el suelo
    for (const band of analysis.doriBands) {
      if (band.endM <= analysis.deadZoneM) continue;
      const bx = mx(band.endM);
      ctx.strokeStyle = band.colorHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, groundY - 5);
      ctx.lineTo(bx, groundY + 4);
      ctx.stroke();
    }

    // 3. Siluetas de objetos dentro del cono horizontal
    const panRad = (camera.panDeg * Math.PI) / 180;
    const hfovHalf = ((analysis.hfovDeg * Math.PI) / 180) * 0.5;
    for (const o of objects) {
      const dx = o.xMeters - camera.xMeters;
      const dy = o.yMeters - camera.yMeters;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist || dist < 0.2) continue;
      const ang = Math.atan2(dy, dx);
      const dAng = Math.abs(Math.atan2(Math.sin(ang - panRad), Math.cos(ang - panRad)));
      if (dAng > hfovHalf) continue;

      const ox = mx(dist);
      const oyTop = my(o.heightM);
      const ow = Math.max(5, ((o.depthM * 0.7) / maxDist) * (cw - padL - padR));
      ctx.fillStyle = o.type === "person" ? "#38bdf8" : "#94a3b8";
      ctx.fillRect(ox - ow / 2, oyTop, ow, groundY - oyTop);
    }
  }
}

export const BlindSpotIndicator = {
  draw: BlindSpotIndicatorRenderer.draw,
};

