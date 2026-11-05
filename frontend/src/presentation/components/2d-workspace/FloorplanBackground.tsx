/**
 * Capa de Presentación - Espacio 2D: FloorplanBackground
 * Responsable de renderizar la imagen base del plano arquitectónico o la cuadrícula métrica inicial.
 */
import { DrawFloorplanOptions, drawFloorplanBackground } from "@/presentation/hooks/useCanvasDraw";

export interface FloorplanBackgroundProps extends DrawFloorplanOptions {}

export class FloorplanBackgroundRenderer {
  public static render(ctx: CanvasRenderingContext2D, options: DrawFloorplanOptions): void {
    drawFloorplanBackground(ctx, options);
  }
}

export const FloorplanBackground = {
  render: FloorplanBackgroundRenderer.render,
};

