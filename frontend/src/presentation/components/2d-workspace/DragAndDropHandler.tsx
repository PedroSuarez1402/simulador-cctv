/**
 * Capa de Presentación - Espacio 2D: DragAndDropHandler
 * Responsabilidad Única (SRP): Orquestar eventos de entrada (ratón, rueda, teclado Shift/Esc
 * y arrastrar-soltar) sobre el lienzo 2D delegando la geometría e intersecciones a
 * Canvas2DHitTester y el ajuste ortogonal a OrthogonalSnapper.
 */
import React, { useCallback, useEffect, useRef } from "react";
import {
  ActiveToolMode,
  DraftWallState,
  SelectedEntityRef,
} from "@/presentation/hooks/useCanvasDraw";
import {
  PlacedWall,
  ProjectSceneState,
  WallShapeType,
  WallType,
} from "@/domain/types";
import {
  getWallEditHandles,
  resizeWallShapeVertex,
  resolveWallShape,
  roundMetric,
} from "@/domain/geometry/WallShapeGeometry";
import { computePixelDistance } from "@/domain/geometry/ScaleCalibration";
import { OrthogonalSnapper } from "./OrthogonalSnapper";
import { Canvas2DHitTester, DragInteractionKind } from "./Canvas2DHitTester";

export interface DragAndDropHandlerProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  scene: ProjectSceneState;
  toolMode: ActiveToolMode;
  wallDrawShape: WallShapeType;
  selected: SelectedEntityRef | null;
  zoom: number;
  panOffset: { x: number; y: number };
  draftWall: DraftWallState | null;
  calibPtsPx: Array<{ x: number; y: number }>;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  setPanOffset: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  setDraftWall: React.Dispatch<React.SetStateAction<DraftWallState | null>>;
  setCalibPtsPx: React.Dispatch<React.SetStateAction<Array<{ x: number; y: number }>>>;
  setCursorMeters: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  onSelect: (sel: SelectedEntityRef | null) => void;
  onDropCatalogCamera: (catalogId: string, xMeters: number, yMeters: number) => void;
  onDropGlbPreset: (presetType: string, xMeters: number, yMeters: number) => void;
  onDropWallPreset: (wallType: WallType, xMeters: number, yMeters: number) => void;
  onCreateWall: (
    x1M: number,
    y1M: number,
    x2M: number,
    y2M: number,
    wallType: WallType,
    shapeType?: WallShapeType,
    shiftKey?: boolean
  ) => void;
  onCommitSceneDrag: (
    beforeSnapshot: ProjectSceneState,
    updatedScene: ProjectSceneState,
    label: string
  ) => void;
  onLiveScenePreview: (previewScene: ProjectSceneState) => void;
  onFinishCalibrationLine: (pixelDistance: number) => void;
  onDropFloorplanFile?: (file: File) => void;
  onHoverObjectChange?: (objectId: string | null) => void;
}

function findSnappedWallVertex(
  walls: PlacedWall[],
  xM: number,
  yM: number,
  zoom: number,
  scale: number
): { xM: number; yM: number } {
  const thresholdM = 12 / (zoom * (scale || 25));
  for (const w of walls) {
    for (const h of getWallEditHandles(w)) {
      if (Math.hypot(h.x - xM, h.y - yM) <= thresholdM) {
        return { xM: h.x, yM: h.y };
      }
    }
  }
  return { xM, yM };
}

export function useDragAndDropHandler(props: DragAndDropHandlerProps) {
  const {
    canvasRef,
    scene,
    toolMode,
    wallDrawShape,
    selected,
    zoom,
    panOffset,
    draftWall,
    calibPtsPx,
    setZoom,
    setPanOffset,
    setDraftWall,
    setCalibPtsPx,
    setCursorMeters,
    onSelect,
    onDropCatalogCamera,
    onDropGlbPreset,
    onDropWallPreset,
    onCreateWall,
    onCommitSceneDrag,
    onLiveScenePreview,
    onFinishCalibrationLine,
    onDropFloorplanFile,
    onHoverObjectChange,
  } = props;

  const dragStateRef = useRef<{
    kind: DragInteractionKind;
    entityId?: string;
    vertexIndex?: number;
    startClientX: number;
    startClientY: number;
    startPlanXM: number;
    startPlanYM: number;
    initialPanOffset: { x: number; y: number };
    beforeScene: ProjectSceneState;
    latestScene: ProjectSceneState;
    moved: boolean;
  } | null>(null);

  const drawDragRef = useRef<{
    startedAtClientX: number;
    startedAtClientY: number;
    draggedEnough: boolean;
  } | null>(null);

  const draftWallRef = useRef<DraftWallState | null>(draftWall);
  draftWallRef.current = draftWall;

  const latestMouseRef = useRef<{ xM: number; yM: number } | null>(null);
  const lastHoveredObjectRef = useRef<string | null>(null);
  const rafFlushIdRef = useRef<number | null>(null);
  const pendingCursorRef = useRef<{ x: number; y: number } | null>(null);
  const lastEmittedCursorRef = useRef<{ x: number; y: number }>({ x: NaN, y: NaN });
  const pendingPreviewSceneRef = useRef<ProjectSceneState | null>(null);
  const pendingPanOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const onLiveScenePreviewRef = useRef(onLiveScenePreview);
  onLiveScenePreviewRef.current = onLiveScenePreview;

  const cancelPendingFrameFlush = useCallback(() => {
    if (rafFlushIdRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafFlushIdRef.current);
      rafFlushIdRef.current = null;
    }
    pendingCursorRef.current = null;
    pendingPreviewSceneRef.current = null;
    pendingPanOffsetRef.current = null;
  }, []);

  const scheduleFrameFlush = useCallback(() => {
    if (rafFlushIdRef.current !== null || typeof window === "undefined") return;
    rafFlushIdRef.current = window.requestAnimationFrame(() => {
      rafFlushIdRef.current = null;

      const nextCursor = pendingCursorRef.current;
      pendingCursorRef.current = null;
      if (
        nextCursor &&
        (nextCursor.x !== lastEmittedCursorRef.current.x ||
          nextCursor.y !== lastEmittedCursorRef.current.y)
      ) {
        lastEmittedCursorRef.current = nextCursor;
        setCursorMeters(nextCursor);
      }

      const nextPan = pendingPanOffsetRef.current;
      pendingPanOffsetRef.current = null;
      if (nextPan) {
        setPanOffset(nextPan);
      }

      const nextScene = pendingPreviewSceneRef.current;
      pendingPreviewSceneRef.current = null;
      if (nextScene) {
        onLiveScenePreviewRef.current(nextScene);
      }
    });
  }, [setCursorMeters, setPanOffset]);

  useEffect(() => {
    return () => {
      cancelPendingFrameFlush();
    };
  }, [cancelPendingFrameFlush]);

  const clientToPlanCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const sx = clientX - (rect?.left ?? 0);
      const sy = clientY - (rect?.top ?? 0);
      const planPxX = (sx - panOffset.x) / zoom;
      const planPxY = (sy - panOffset.y) / zoom;
      const scale = scene.floorPlan.scalePxPerMeter || 25;
      return {
        planPxX,
        planPxY,
        exactXM: planPxX / scale,
        exactYM: planPxY / scale,
        xMeters: Number((planPxX / scale).toFixed(2)),
        yMeters: Number((planPxY / scale).toFixed(2)),
      };
    },
    [canvasRef, panOffset.x, panOffset.y, scene.floorPlan.scalePxPerMeter, zoom]
  );

  const computeDraftEndpoint = useCallback(
    (
      draft: DraftWallState,
      targetXM: number,
      targetYM: number,
      isShiftPressed: boolean
    ): { xM: number; yM: number } => {
      const scale = scene.floorPlan.scalePxPerMeter || 25;
      if (draft.shapeType === "line") {
        const ortho = OrthogonalSnapper.snap(
          draft.x1M,
          draft.y1M,
          targetXM,
          targetYM,
          isShiftPressed
        );
        return findSnappedWallVertex(scene.walls, ortho.xM, ortho.yM, zoom, scale);
      }
      if (draft.shapeType === "cyl") {
        return { xM: roundMetric(targetXM), yM: roundMetric(targetYM) };
      }
      return findSnappedWallVertex(scene.walls, targetXM, targetYM, zoom, scale);
    },
    [scene.floorPlan.scalePxPerMeter, scene.walls, zoom]
  );

  // Escuchar Shift (bloqueo ortogonal/proporcional en vivo) y Esc (cancelar trazo o calibración)
  useEffect(() => {
    const updateDraftWithShift = (isShiftPressed: boolean) => {
      if (!draftWall || !latestMouseRef.current) return;
      const nextPt = computeDraftEndpoint(
        draftWall,
        latestMouseRef.current.xM,
        latestMouseRef.current.yM,
        isShiftPressed
      );
      setDraftWall((prev) =>
        prev
          ? {
              ...prev,
              x2M: nextPt.xM,
              y2M: nextPt.yM,
              shiftKey: isShiftPressed,
            }
          : null
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (toolMode === "calibrate_scale") {
          setCalibPtsPx([]);
        }
        if (draftWallRef.current) {
          drawDragRef.current = null;
          setDraftWall(null);
        }
      }
      if (e.key === "Shift") {
        updateDraftWithShift(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        updateDraftWithShift(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [computeDraftEndpoint, draftWall, setCalibPtsPx, setDraftWall, toolMode]);

  const tryFinalizeDraftWall = useCallback(
    (d: DraftWallState): boolean => {
      const dist = Math.hypot(d.x2M - d.x1M, d.y2M - d.y1M);
      const isValidSize =
        d.shapeType === "cyl"
          ? dist >= 0.12
          : d.shapeType === "rect" || d.shapeType === "poly"
          ? dist >= 0.15 &&
            (Math.abs(d.x2M - d.x1M) >= 0.08 || Math.abs(d.y2M - d.y1M) >= 0.08)
          : dist > 0.25;
      if (!isValidSize) return false;

      onCreateWall(
        d.x1M,
        d.y1M,
        d.x2M,
        d.y2M,
        d.wallType,
        d.shapeType,
        Boolean(d.shiftKey)
      );
      return true;
    },
    [onCreateWall]
  );

  const commitActiveDrag = useCallback(() => {
    cancelPendingFrameFlush();

    if (drawDragRef.current) {
      const wasDragged = drawDragRef.current.draggedEnough;
      drawDragRef.current = null;
      if (wasDragged && draftWallRef.current) {
        const created = tryFinalizeDraftWall(draftWallRef.current);
        if (created) {
          setDraftWall(null);
        }
      }
    }

    const state = dragStateRef.current;
    dragStateRef.current = null;

    if (canvasRef.current) {
      canvasRef.current.style.cursor = toolMode === "pan" ? "grab" : "default";
    }

    if (!state || !state.moved) return;

    const commitLabels: Partial<Record<DragInteractionKind, string>> = {
      move_camera: "Mover cámara",
      aim_camera: "Ajustar orientación/alcance",
      move_object: "Mover objeto 3D",
      rotate_object: "Rotar objeto 3D",
      move_wall: "Mover muro/volumen completo",
      move_wall_v1: "Modificar vértice de muro",
      move_wall_v2: "Modificar vértice de muro",
      move_wall_vertex: "Redimensionar figura geométrica",
    };

    const label = commitLabels[state.kind];
    if (label) {
      onCommitSceneDrag(state.beforeScene, state.latestScene, label);
    }
  }, [canvasRef, onCommitSceneDrag, setDraftWall, toolMode, tryFinalizeDraftWall]);

  // Finalizar arrastre incluso si se suelta el ratón fuera de los bordes del canvas
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (dragStateRef.current) {
        commitActiveDrag();
      }
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, [commitActiveDrag]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { planPxX, planPxY, exactXM, exactYM, xMeters, yMeters } = clientToPlanCoords(
      e.clientX,
      e.clientY
    );
    const scale = scene.floorPlan.scalePxPerMeter || 25;

    // Clic central o modo panorámica -> mover lienzo completo
    if (e.button === 1 || toolMode === "pan") {
      dragStateRef.current = {
        kind: "pan_canvas",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPlanXM: exactXM,
        startPlanYM: exactYM,
        initialPanOffset: { ...panOffset },
        beforeScene: scene,
        latestScene: scene,
        moved: false,
      };
      if (canvasRef.current) canvasRef.current.style.cursor = "grabbing";
      return;
    }

    if (e.button !== 0) return;

    // Modo Calibración de Escala
    if (toolMode === "calibrate_scale") {
      if (calibPtsPx.length === 0) {
        setCalibPtsPx([{ x: planPxX, y: planPxY }]);
      } else {
        const p1 = calibPtsPx[0];
        const ortho = OrthogonalSnapper.snap(p1.x, p1.y, planPxX, planPxY, e.shiftKey);
        const p2 = { x: ortho.xM, y: ortho.yM };
        const distPx = computePixelDistance(p1, p2);
        if (distPx > 5) {
          setCalibPtsPx([p1, p2]);
          onFinishCalibrationLine(distPx);
        } else {
          setCalibPtsPx([{ x: planPxX, y: planPxY }]);
        }
      }
      return;
    }

    // Modo Trazado de Muro / Vidrio (soporta arrastre continuo o doble clic por vértices)
    if (toolMode === "draw_wall_muro" || toolMode === "draw_wall_vidrio") {
      const wType: WallType = toolMode === "draw_wall_vidrio" ? "vidrio" : "muro";
      if (!draftWall) {
        const initialPt =
          wallDrawShape === "cyl"
            ? { xM: roundMetric(exactXM), yM: roundMetric(exactYM) }
            : findSnappedWallVertex(scene.walls, xMeters, yMeters, zoom, scale);
        setDraftWall({
          x1M: initialPt.xM,
          y1M: initialPt.yM,
          x2M: initialPt.xM,
          y2M: initialPt.yM,
          wallType: wType,
          shapeType: wallDrawShape,
          shiftKey: e.shiftKey,
        });
        drawDragRef.current = {
          startedAtClientX: e.clientX,
          startedAtClientY: e.clientY,
          draggedEnough: false,
        };
      } else {
        const finalPt = computeDraftEndpoint(
          draftWall,
          wallDrawShape === "cyl" ? exactXM : xMeters,
          wallDrawShape === "cyl" ? exactYM : yMeters,
          e.shiftKey
        );
        tryFinalizeDraftWall({
          ...draftWall,
          x2M: finalPt.xM,
          y2M: finalPt.yM,
          shiftKey: e.shiftKey,
        });
        drawDragRef.current = null;
        setDraftWall(null);
      }
      return;
    }

    // Modo Selección y Manipulación directa
    const hit = Canvas2DHitTester.hitTestSceneEntity(
      scene,
      selected,
      planPxX,
      planPxY,
      scale,
      zoom
    );

    if (hit) {
      if (selected?.kind !== hit.selectedRef.kind || selected.id !== hit.selectedRef.id) {
        onSelect(hit.selectedRef);
      }
      dragStateRef.current = {
        kind: hit.interactionKind,
        entityId: hit.selectedRef.id,
        vertexIndex: hit.vertexIndex,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPlanXM: exactXM,
        startPlanYM: exactYM,
        initialPanOffset: { ...panOffset },
        beforeScene: scene,
        latestScene: scene,
        moved: false,
      };
      return;
    }

    onSelect(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = clientToPlanCoords(e.clientX, e.clientY);
    pendingCursorRef.current = { x: coords.xMeters, y: coords.yMeters };
    scheduleFrameFlush();
    latestMouseRef.current = {
      xM: draftWall?.shapeType === "cyl" ? coords.exactXM : coords.xMeters,
      yM: draftWall?.shapeType === "cyl" ? coords.exactYM : coords.yMeters,
    };
    const scale = scene.floorPlan.scalePxPerMeter || 25;

    // Previsualización de línea de calibración
    if (toolMode === "calibrate_scale" && calibPtsPx.length >= 1) {
      const p1 = calibPtsPx[0];
      const ortho = OrthogonalSnapper.snap(p1.x, p1.y, coords.planPxX, coords.planPxY, e.shiftKey);
      setCalibPtsPx([p1, { x: ortho.xM, y: ortho.yM }]);
    }

    // Previsualización de trazo de muro / figura volumétrica
    if (draftWall) {
      if (
        drawDragRef.current &&
        Math.hypot(
          e.clientX - drawDragRef.current.startedAtClientX,
          e.clientY - drawDragRef.current.startedAtClientY
        ) > 6
      ) {
        drawDragRef.current.draggedEnough = true;
      }
      const targetXM = draftWall.shapeType === "cyl" ? coords.exactXM : coords.xMeters;
      const targetYM = draftWall.shapeType === "cyl" ? coords.exactYM : coords.yMeters;
      const nextPt = computeDraftEndpoint(draftWall, targetXM, targetYM, e.shiftKey);
      setDraftWall((prev) =>
        prev
          ? {
              ...prev,
              x2M: nextPt.xM,
              y2M: nextPt.yM,
              shiftKey: e.shiftKey,
            }
          : null
      );
    }

    const state = dragStateRef.current;

    if (onHoverObjectChange && !state) {
      const hitObjId = Canvas2DHitTester.hitTestHoveredObjectId(
        scene.objects,
        coords.planPxX,
        coords.planPxY,
        scale,
        zoom
      );
      if (lastHoveredObjectRef.current !== hitObjId) {
        lastHoveredObjectRef.current = hitObjId;
        onHoverObjectChange(hitObjId);
      }
    }

    if (canvasRef.current) {
      canvasRef.current.style.cursor = Canvas2DHitTester.resolveHoverCursor(
        toolMode,
        scene,
        selected,
        coords.planPxX,
        coords.planPxY,
        scale,
        zoom,
        state?.kind ?? null
      );
    }

    if (!state) return;

    const dx = e.clientX - state.startClientX;
    const dy = e.clientY - state.startClientY;
    if (Math.hypot(dx, dy) > 2) {
      state.moved = true;
    }

    if (state.kind === "pan_canvas") {
      pendingPanOffsetRef.current = {
        x: state.initialPanOffset.x + dx,
        y: state.initialPanOffset.y + dy,
      };
      scheduleFrameFlush();
      return;
    }

    if (state.kind === "aim_camera" && state.entityId) {
      const cam = state.beforeScene.cameras.find((c) => c.id === state.entityId);
      if (!cam) return;
      const cx = cam.xMeters * scale;
      const cy = cam.yMeters * scale;
      const angleRad = Math.atan2(coords.planPxY - cy, coords.planPxX - cx);
      let deg = Math.round((angleRad * 180) / Math.PI);
      if (deg < 0) deg += 360;
      const distM = Math.max(
        2,
        Math.round(Math.hypot(coords.planPxX - cx, coords.planPxY - cy) / scale)
      );

      const updated = {
        ...state.latestScene,
        cameras: state.latestScene.cameras.map((c) =>
          c.id === cam.id ? { ...c, panDeg: deg, maxReachM: Math.min(150, distM) } : c
        ),
      };
      state.latestScene = updated;
      pendingPreviewSceneRef.current = updated;
      scheduleFrameFlush();
      return;
    }

    if (state.kind === "move_camera" && state.entityId) {
      const cam = state.beforeScene.cameras.find((c) => c.id === state.entityId);
      if (!cam) return;
      const nextX = Number((cam.xMeters + (coords.exactXM - state.startPlanXM)).toFixed(3));
      const nextY = Number((cam.yMeters + (coords.exactYM - state.startPlanYM)).toFixed(3));
      const updated = {
        ...state.latestScene,
        cameras: state.latestScene.cameras.map((c) =>
          c.id === cam.id ? { ...c, xMeters: nextX, yMeters: nextY } : c
        ),
      };
      state.latestScene = updated;
      pendingPreviewSceneRef.current = updated;
      scheduleFrameFlush();
      return;
    }

    if (state.kind === "rotate_object" && state.entityId) {
      const obj = state.beforeScene.objects.find((o) => o.id === state.entityId);
      if (!obj) return;
      const dx = coords.exactXM - obj.xMeters;
      const dy = coords.exactYM - obj.yMeters;
      const rawDeg = (Math.atan2(-dx, dy) * 180) / Math.PI;
      const normalizedDeg = ((rawDeg % 360) + 360) % 360;
      const nextDeg = e.shiftKey
        ? Math.round(normalizedDeg / 15) * 15
        : Math.round(normalizedDeg);
      const updated = {
        ...state.latestScene,
        objects: state.latestScene.objects.map((o) =>
          o.id === obj.id ? { ...o, rotationDeg: nextDeg % 360 } : o
        ),
      };
      state.latestScene = updated;
      pendingPreviewSceneRef.current = updated;
      scheduleFrameFlush();
      return;
    }

    if (state.kind === "move_object" && state.entityId) {
      const obj = state.beforeScene.objects.find((o) => o.id === state.entityId);
      if (!obj) return;
      const nextX = Number((obj.xMeters + (coords.exactXM - state.startPlanXM)).toFixed(3));
      const nextY = Number((obj.yMeters + (coords.exactYM - state.startPlanYM)).toFixed(3));
      const updated = {
        ...state.latestScene,
        objects: state.latestScene.objects.map((o) =>
          o.id === obj.id ? { ...o, xMeters: nextX, yMeters: nextY } : o
        ),
      };
      state.latestScene = updated;
      pendingPreviewSceneRef.current = updated;
      scheduleFrameFlush();
      return;
    }

    if (state.kind === "move_wall" && state.entityId) {
      const beforeWall = state.beforeScene.walls.find((item) => item.id === state.entityId);
      if (!beforeWall) return;
      const translatedWall = Canvas2DHitTester.translateWall(
        beforeWall,
        coords.exactXM - state.startPlanXM,
        coords.exactYM - state.startPlanYM,
        e.shiftKey
      );
      const updated = {
        ...state.latestScene,
        walls: state.latestScene.walls.map((item) =>
          item.id === beforeWall.id ? translatedWall : item
        ),
      };
      state.latestScene = updated;
      pendingPreviewSceneRef.current = updated;
      scheduleFrameFlush();
      return;
    }

    if (state.kind === "move_wall_vertex" && state.entityId) {
      const w = state.beforeScene.walls.find((item) => item.id === state.entityId);
      if (!w) return;
      const resolved = resolveWallShape(w);
      let targetX = coords.exactXM;
      let targetY = coords.exactYM;
      if (resolved.shapeType !== "cyl") {
        const snapped = findSnappedWallVertex(
          state.beforeScene.walls.filter((item) => item.id !== w.id),
          coords.xMeters,
          coords.yMeters,
          zoom,
          scale
        );
        targetX = snapped.xM;
        targetY = snapped.yM;
      }
      const resizedWall = resizeWallShapeVertex(
        w,
        state.vertexIndex ?? 0,
        targetX,
        targetY,
        e.shiftKey
      );
      const updated = {
        ...state.latestScene,
        walls: state.latestScene.walls.map((item) =>
          item.id === w.id ? resizedWall : item
        ),
      };
      state.latestScene = updated;
      pendingPreviewSceneRef.current = updated;
      scheduleFrameFlush();
      return;
    }

    if ((state.kind === "move_wall_v1" || state.kind === "move_wall_v2") && state.entityId) {
      const w = state.beforeScene.walls.find((item) => item.id === state.entityId);
      if (!w) return;
      const originX = state.kind === "move_wall_v1" ? w.x2Meters : w.x1Meters;
      const originY = state.kind === "move_wall_v1" ? w.y2Meters : w.y1Meters;
      const ortho = OrthogonalSnapper.snap(
        originX,
        originY,
        coords.xMeters,
        coords.yMeters,
        e.shiftKey
      );
      const snapped = findSnappedWallVertex(
        state.beforeScene.walls.filter((item) => item.id !== w.id),
        ortho.xM,
        ortho.yM,
        zoom,
        scale
      );
      const vertexIdx = state.kind === "move_wall_v1" ? 0 : 1;
      const resizedLine = resizeWallShapeVertex(w, vertexIdx, snapped.xM, snapped.yM, e.shiftKey);
      const updated = {
        ...state.latestScene,
        walls: state.latestScene.walls.map((item) =>
          item.id === w.id ? resizedLine : item
        ),
      };
      state.latestScene = updated;
      pendingPreviewSceneRef.current = updated;
      scheduleFrameFlush();
    }
  };

  const handleMouseUp = () => {
    commitActiveDrag();
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    const mouseX = e.clientX - (rect?.left ?? 0);
    const mouseY = e.clientY - (rect?.top ?? 0);

    const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.max(0.15, Math.min(3.5, zoom * zoomFactor));

    const newPanX = mouseX - (mouseX - panOffset.x) * (nextZoom / zoom);
    const newPanY = mouseY - (mouseY - panOffset.y) * (nextZoom / zoom);

    setZoom(nextZoom);
    setPanOffset({ x: Math.round(newPanX), y: Math.round(newPanY) });
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (onDropFloorplanFile && /\.(pdf|png|jpe?g|webp|bmp)$/i.test(file.name)) {
        onDropFloorplanFile(file);
        return;
      }
    }

    const coords = clientToPlanCoords(e.clientX, e.clientY);
    const catalogId = e.dataTransfer.getData("application/x-cctv-catalog-id");
    if (catalogId) {
      onDropCatalogCamera(catalogId, Math.max(0.5, coords.xMeters), Math.max(0.5, coords.yMeters));
      return;
    }
    const presetType = e.dataTransfer.getData("application/x-cctv-preset-type");
    if (presetType) {
      onDropGlbPreset(presetType, Math.max(0.5, coords.xMeters), Math.max(0.5, coords.yMeters));
      return;
    }
    const wallType = e.dataTransfer.getData("application/x-cctv-wall-type") as WallType;
    if (wallType) {
      onDropWallPreset(wallType, Math.max(0.5, coords.xMeters), Math.max(0.5, coords.yMeters));
    }
  };

  return {
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleWheel,
    handleDragOver,
    handleDrop,
  };
}

export const DragAndDropHandler: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  return <>{children}</>;
};
