/**
 * Capa de Presentación - Elevación Lateral: CameraFrustum
 * Renderiza el cono vertical de visión (VFOV), el eje óptico central y el poste de montaje de la cámara.
 */
import { CameraAnalysisResult, PlacedCamera } from "@/domain/types";

export interface DrawCameraFrustumOptions {
  ctx: CanvasRenderingContext2D;
  camera: PlacedCamera;
  analysis: CameraAnalysisResult;
  camX: number;
  camY: number;
  farX: number;
  groundY: number;
  cw: number;
  padL: number;
  padR: number;
  my: (heightM: number) => number;
}

export class CameraFrustumRenderer {
  public static draw(opts: DrawCameraFrustumOptions): void {
    const { ctx, camera, analysis, camX, camY, farX, groundY, cw, padL, padR, my } = opts;

    const tiltRad = (camera.tiltDeg * Math.PI) / 180;
    const vfovHalf = ((analysis.vfovDeg * Math.PI) / 180) * 0.5;
    const alphaLow = tiltRad + vfovHalf;
    const alphaHigh = tiltRad - vfovHalf;

    const yAtReachUpper = camera.mountHeightM - camera.maxReachM * Math.tan(alphaHigh);
    const yAtReachLower = camera.mountHeightM - camera.maxReachM * Math.tan(alphaLow);

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, 8, cw - padL - padR, groundY - 8);
    ctx.clip();

    // Relleno del cono vertical
    ctx.beginPath();
    ctx.moveTo(camX, camY);
    ctx.lineTo(farX, my(yAtReachUpper));
    ctx.lineTo(farX, my(yAtReachLower));
    ctx.closePath();
    ctx.fillStyle = "rgba(14, 165, 233, 0.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Eje óptico central
    const yAxisFar = camera.mountHeightM - camera.maxReachM * Math.tan(tiltRad);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(camX, camY);
    ctx.lineTo(farX, my(yAxisFar));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Poste y cuerpo de la cámara
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(camX, groundY);
    ctx.lineTo(camX, camY);
    ctx.stroke();

    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath();
    ctx.arc(camX, camY, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export const CameraFrustum = {
  draw: CameraFrustumRenderer.draw,
};

