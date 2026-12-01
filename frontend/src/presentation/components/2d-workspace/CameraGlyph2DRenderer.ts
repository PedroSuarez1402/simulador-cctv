/**
 * Capa de Presentación - Espacio 2D: CameraGlyph2DRenderer
 * Responsabilidad Única (SRP): Dibujar en Canvas HTML5 el glifo vectorial 2D
 * diferenciado por categoría física de cámara (`dome | bullet | turret | ptz | fisheye | multisensor | box`).
 */
import { CameraCategoryType } from "@/domain/types";

export function drawCategoryCameraGlyph2D(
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
