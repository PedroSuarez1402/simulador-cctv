/**
 * Capa de Presentación - Espacio 2D: WallsAndObstacles
 * Responsable de renderizar muros opacos ('muro'), vidrios transparentes ('vidrio'),
 * previsualizaciones de dibujo y las huellas 2D de objetos volumétricos 3D (.glb).
 */
import {
  DrawObjectsOptions,
  DrawWallsOptions,
  drawWallsAndObstacles,
} from "@/presentation/hooks/useCanvasDraw";

export class WallsAndObstaclesRenderer {
  public static render(
    ctx: CanvasRenderingContext2D,
    wallOpts: DrawWallsOptions,
    objOpts: DrawObjectsOptions
  ): void {
    drawWallsAndObstacles(ctx, wallOpts, objOpts);
  }
}

export const WallsAndObstacles = {
  render: WallsAndObstaclesRenderer.render,
};

