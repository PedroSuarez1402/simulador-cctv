/**
 * Capa de Presentación - Espacio 2D: Canvas2DHitTester
 * Responsabilidad Única (SRP): Resolver detección geométrica (hit-testing) sobre entidades del lienzo 2D,
 * identificar manijas de manipulación (extremos de muro y punto medio para mover el muro completo),
 * calcular traslaciones rígidas de muros y determinar el cursor contextual en tiempo real.
 */
import { PlacedWall, ProjectSceneState } from "@/domain/types";
import {
  getWallEditHandles,
  isPointInsideWallShape,
  resolveWallShape,
  translateWallShape,
} from "@/domain/geometry/WallShapeGeometry";
import {
  ActiveToolMode,
  SelectedEntityRef,
  getObjectRotationHandlePx,
} from "@/presentation/hooks/useCanvasDraw";

export type WallHandleKind =
  | "move_wall"
  | "move_wall_v1"
  | "move_wall_v2"
  | "move_wall_vertex";

export type DragInteractionKind =
  | "pan_canvas"
  | "move_camera"
  | "aim_camera"
  | "move_object"
  | "rotate_object"
  | WallHandleKind;

export interface SceneHitResult {
  interactionKind: Exclude<DragInteractionKind, "pan_canvas">;
  selectedRef: SelectedEntityRef;
  vertexIndex?: number;
}

export class Canvas2DHitTester {
  /**
   * Distancia mínima en píxeles de pantalla para mostrar y priorizar la manija central
   * sin solaparse con los extremos de un muro muy corto.
   */
  public static readonly MIN_SCREEN_LEN_FOR_MIDPOINT_PX = 24;

  /**
   * Comprueba si el cursor apunta a una de las 3 manijas del muro seleccionado:
   * - Punto medio -> `"move_wall"` (traslada todo el muro manteniendo longitud y ángulo)
   * - Extremo 1 -> `"move_wall_v1"` (estira, retrae o rota el vértice 1)
   * - Extremo 2 -> `"move_wall_v2"` (estira, retrae o rota el vértice 2)
   */
  public static hitTestWallHandles(
    wall: PlacedWall,
    planPxX: number,
    planPxY: number,
    scale: number,
    zoom: number
  ): { kind: WallHandleKind; vertexIndex?: number } | null {
    const resolved = resolveWallShape(wall);
    const handles = getWallEditHandles(wall);
    const mx = resolved.cx * scale;
    const my = resolved.cy * scale;

    const thresholdPx = 13 / zoom;
    const candidates: Array<{
      kind: WallHandleKind;
      vertexIndex?: number;
      dist: number;
    }> = [];

    for (const h of handles) {
      const hx = h.x * scale;
      const hy = h.y * scale;
      let kind: WallHandleKind = "move_wall_vertex";
      if (resolved.shapeType === "line") {
        kind = h.index === 0 ? "move_wall_v1" : "move_wall_v2";
      }
      candidates.push({
        kind,
        vertexIndex: h.index,
        dist: Math.hypot(planPxX - hx, planPxY - hy),
      });
    }

    let screenSpanPx = 0;
    if (resolved.shapeType === "line") {
      screenSpanPx = resolved.length * scale * zoom;
    } else if (resolved.shapeType === "cyl") {
      screenSpanPx = resolved.radius * 2 * scale * zoom;
    } else {
      screenSpanPx = Math.hypot(resolved.width, resolved.depth) * scale * zoom;
    }

    if (screenSpanPx >= this.MIN_SCREEN_LEN_FOR_MIDPOINT_PX) {
      candidates.push({
        kind: "move_wall",
        dist: Math.hypot(planPxX - mx, planPxY - my),
      });
    }

    const inRange = candidates
      .filter((c) => c.dist <= thresholdPx)
      .sort((a, b) => a.dist - b.dist);

    if (inRange.length === 0) return null;
    return {
      kind: inRange[0].kind,
      vertexIndex: inRange[0].vertexIndex,
    };
  }

  /**
   * Comprueba si el cursor toca el cuerpo o área interna de algún muro o volumen geométrico.
   */
  public static hitTestWallBody(
    walls: PlacedWall[],
    planPxX: number,
    planPxY: number,
    scale: number,
    zoom: number
  ): PlacedWall | null {
    const safeScale = scale || 25;
    const mx = planPxX / safeScale;
    const my = planPxY / safeScale;
    const tolM = Math.max(10 / (zoom * safeScale), 0.12);

    for (const w of [...walls].reverse()) {
      if (isPointInsideWallShape(mx, my, w, tolM)) {
        return w;
      }
    }
    return null;
  }

  /**
   * Resuelve qué entidad o manija está bajo el cursor siguiendo prioridad visual:
   * 1. Manija de puntería de cámara seleccionada
   * 2. Manijas del muro seleccionado (extremos y punto medio)
   * 3. Cuerpo de cámaras
   * 4. Huella de objetos 3D (con soporte a rotación)
   * 5. Cuerpo de muros (permite seleccionar y arrastrar el muro completo directamente)
   */
  public static hitTestSceneEntity(
    scene: ProjectSceneState,
    selected: SelectedEntityRef | null,
    planPxX: number,
    planPxY: number,
    scale: number,
    zoom: number
  ): SceneHitResult | null {
    if (selected?.kind === "camera") {
      const selCam = scene.cameras.find((c) => c.id === selected.id);
      if (selCam) {
        const panRad = (selCam.panDeg * Math.PI) / 180;
        const hx = selCam.xMeters * scale + selCam.maxReachM * scale * Math.cos(panRad);
        const hy = selCam.yMeters * scale + selCam.maxReachM * scale * Math.sin(panRad);
        if (Math.hypot(planPxX - hx, planPxY - hy) <= 13 / zoom) {
          return {
            interactionKind: "aim_camera",
            selectedRef: { kind: "camera", id: selCam.id },
          };
        }
      }
    }

    if (selected?.kind === "wall") {
      const selWall = scene.walls.find((w) => w.id === selected.id);
      if (selWall) {
        const handleHit = this.hitTestWallHandles(selWall, planPxX, planPxY, scale, zoom);
        if (handleHit) {
          return {
            interactionKind: handleHit.kind,
            selectedRef: { kind: "wall", id: selWall.id },
            vertexIndex: handleHit.vertexIndex,
          };
        }
      }
    }

    if (selected?.kind === "object") {
      const selObj = scene.objects.find((o) => o.id === selected.id);
      if (selObj) {
        const { hx, hy } = getObjectRotationHandlePx(selObj, scale, zoom);
        if (Math.hypot(planPxX - hx, planPxY - hy) <= 13 / zoom) {
          return {
            interactionKind: "rotate_object",
            selectedRef: { kind: "object", id: selObj.id },
          };
        }
      }
    }

    for (const cam of [...scene.cameras].reverse()) {
      const cx = cam.xMeters * scale;
      const cy = cam.yMeters * scale;
      if (Math.hypot(planPxX - cx, planPxY - cy) <= 16 / zoom) {
        return {
          interactionKind: "move_camera",
          selectedRef: { kind: "camera", id: cam.id },
        };
      }
    }

    for (const obj of [...scene.objects].reverse()) {
      const ox = obj.xMeters * scale;
      const oy = obj.yMeters * scale;
      const ow = Math.max(16 / zoom, obj.widthM * scale);
      const od = Math.max(16 / zoom, obj.depthM * scale);
      const rad = -(obj.rotationDeg * Math.PI) / 180;
      const dx = planPxX - ox;
      const dy = planPxY - oy;
      const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
      const localY = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(localX) <= ow / 2 && Math.abs(localY) <= od / 2) {
        return {
          interactionKind: "move_object",
          selectedRef: { kind: "object", id: obj.id },
        };
      }
    }

    const hitWall = this.hitTestWallBody(scene.walls, planPxX, planPxY, scale, zoom);
    if (hitWall) {
      return {
        interactionKind: "move_wall",
        selectedRef: { kind: "wall", id: hitWall.id },
      };
    }

    return null;
  }

  /**
   * Detecta si el puntero se encuentra sobre algún objeto 3D proyectado en el plano 2D
   * para mostrar su etiqueta flotante bajo demanda (hover).
   */
  public static hitTestHoveredObjectId(
    objects: ProjectSceneState["objects"],
    planPxX: number,
    planPxY: number,
    scale: number,
    zoom: number
  ): string | null {
    for (let i = objects.length - 1; i >= 0; i--) {
      const obj = objects[i];
      const ox = obj.xMeters * scale;
      const oy = obj.yMeters * scale;
      const ow = Math.max(16 / zoom, obj.widthM * scale);
      const od = Math.max(16 / zoom, obj.depthM * scale);
      const rad = -(obj.rotationDeg * Math.PI) / 180;
      const dx = planPxX - ox;
      const dy = planPxY - oy;
      const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
      const localY = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(localX) <= ow / 2 && Math.abs(localY) <= od / 2) {
        return obj.id;
      }
    }
    return null;
  }

  /**
   * Traslada un muro o volumen geométrico manteniendo exactamente sus dimensiones y ángulo.
   * Si `lockOrthoAxis` está activo (Shift), restringe el movimiento al eje X o Y dominante.
   */
  public static translateWall(
    beforeWall: PlacedWall,
    dxMeters: number,
    dyMeters: number,
    lockOrthoAxis: boolean
  ): PlacedWall {
    let effDx = dxMeters;
    let effDy = dyMeters;

    if (lockOrthoAxis) {
      if (Math.abs(effDx) >= Math.abs(effDy)) {
        effDy = 0;
      } else {
        effDx = 0;
      }
    }

    return translateWallShape(beforeWall, effDx, effDy);
  }

  /**
   * Determina el cursor CSS contextual al pasar el ratón sobre el lienzo.
   */
  public static resolveHoverCursor(
    toolMode: ActiveToolMode,
    scene: ProjectSceneState,
    selected: SelectedEntityRef | null,
    planPxX: number,
    planPxY: number,
    scale: number,
    zoom: number,
    activeDragKind?: DragInteractionKind | null
  ): string {
    if (activeDragKind === "pan_canvas") return "grabbing";
    if (activeDragKind) {
      return activeDragKind === "aim_camera" ||
        activeDragKind === "rotate_object" ||
        activeDragKind === "move_wall_v1" ||
        activeDragKind === "move_wall_v2" ||
        activeDragKind === "move_wall_vertex"
        ? "pointer"
        : "move";
    }

    if (toolMode === "pan") return "grab";
    if (
      toolMode === "calibrate_scale" ||
      toolMode === "draw_wall_muro" ||
      toolMode === "draw_wall_vidrio"
    ) {
      return "crosshair";
    }

    const hit = this.hitTestSceneEntity(scene, selected, planPxX, planPxY, scale, zoom);
    if (!hit) return "default";
    if (
      hit.interactionKind === "aim_camera" ||
      hit.interactionKind === "rotate_object" ||
      hit.interactionKind === "move_wall_v1" ||
      hit.interactionKind === "move_wall_v2" ||
      hit.interactionKind === "move_wall_vertex"
    ) {
      return "pointer";
    }
    return "move";
  }
}
