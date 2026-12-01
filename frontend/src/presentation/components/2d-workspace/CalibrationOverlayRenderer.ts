/**
 * Capa de Presentación - Espacio 2D: CalibrationOverlayRenderer
 * Responsabilidad Única (SRP): Dibujar la regla métrica interactiva de calibración
 * de escala y su etiqueta de distancia en tiempo real sobre el lienzo 2D.
 */
import {
  DEFAULT_SCALE_PX_PER_METER,
  computePixelDistance,
  formatMeasuredMeters,
} from "@/domain/geometry/ScaleCalibration";

export interface DrawCalibrationOverlayOptions {
  calibPtsPx: Array<{ x: number; y: number }>;
  scale: number;
  zoom: number;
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
