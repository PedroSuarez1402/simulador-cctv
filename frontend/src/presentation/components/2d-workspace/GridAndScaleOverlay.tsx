/**
 * Capa de Presentación - Espacio 2D: GridAndScaleOverlay
 * Responsable de renderizar la escala métrica de calibración visual y líneas guía del plano.
 */
import {
  DrawCalibrationOverlayOptions,
  drawCalibrationOverlay,
} from "@/presentation/hooks/useCanvasDraw";

export class GridAndScaleOverlayRenderer {
  public static render(
    ctx: CanvasRenderingContext2D,
    options: DrawCalibrationOverlayOptions
  ): void {
    drawCalibrationOverlay(ctx, options);
  }
}

export const GridAndScaleOverlay = {
  render: GridAndScaleOverlayRenderer.render,
};

