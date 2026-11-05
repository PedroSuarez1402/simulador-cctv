/**
 * Capa de Presentación - Espacio 2D: CameraMarkers
 * Responsable de renderizar conos ópticos, sectores concéntricos DORI, sombras de oclusión,
 * zonas ciegas, asas de puntería y los iconos de cámaras en la capa superior del canvas.
 */
import {
  DrawCameraMarkersOptions,
  drawCameraMarkers,
} from "@/presentation/hooks/useCanvasDraw";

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

