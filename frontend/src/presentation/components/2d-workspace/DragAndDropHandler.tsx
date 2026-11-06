/**
 * Capa de Presentación - Espacio 2D: DragAndDropHandler
 * Gestiona los eventos de ratón sobre el canvas 2D (panorámica, arrastrar y soltar desde el catálogo,
 * trazado de muros, manipulación de posición/ángulo de cámaras y objetos, y zoom).
 */
import React from "react";
import {
  ActiveToolMode,
  SelectedEntityRef,
} from "@/presentation/hooks/useCanvasDraw";
import {
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
  WallType,
} from "@/domain/types";

export interface DragAndDropHandlerProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  scene: ProjectSceneState;
  toolMode: ActiveToolMode;
  selected: SelectedEntityRef | null;
  zoom: number;
  panOffset: { x: number; y: number };
  draftWall: { x1M: number; y1M: number; x2M: number; y2M: number; wallType: WallType } | null;
  calibPtsPx: Array<{ x: number; y: number }>;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  setPanOffset: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  setDraftWall: React.Dispatch<
    React.SetStateAction<{
      x1M: number;
      y1M: number;
      x2M: number;
      y2M: number;
      wallType: WallType;
    } | null>
  >;
  setCalibPtsPx: React.Dispatch<React.SetStateAction<Array<{ x: number; y: number }>>>;
  setCursorMeters: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  onSelect: (sel: SelectedEntityRef | null) => void;
  onDropCatalogCamera: (catalogId: string, xMeters: number, yMeters: number) => void;
  onDropGlbPreset: (presetType: string, xMeters: number, yMeters: number) => void;
  onDropWallPreset: (wallType: WallType, xMeters: number, yMeters: number) => void;
  onCreateWall: (x1M: number, y1M: number, x2M: number, y2M: number, wallType: WallType) => void;
  onCommitSceneDrag: (
    beforeSnapshot: ProjectSceneState,
    updatedScene: ProjectSceneState,
    label: string
  ) => void;
  onLiveScenePreview: (previewScene: ProjectSceneState) => void;
  onFinishCalibrationLine: (pixelDistance: number) => void;
  onDropFloorplanFile?: (file: File) => void;
}

export function useDragAndDropHandler(props: DragAndDropHandlerProps) {
  const {
    canvasRef,
    scene,
    toolMode,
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
  } = props;

  const dragStateRef = React.useRef<{
    kind:
      | "pan_canvas"
      | "move_camera"
      | "aim_camera"
      | "move_object"
      | "move_wall_v1"
      | "move_wall_v2";
    entityId?: string;
    startClientX: number;
    startClientY: number;
    initialPanOffset: { x: number; y: number };
    beforeScene: ProjectSceneState;
    latestScene: ProjectSceneState;
    moved: boolean;
  } | null>(null);

  const clientToPlanCoords = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const sx = clientX - (rect?.left ?? 0);
    const sy = clientY - (rect?.top ?? 0);
    const planPxX = (sx - panOffset.x) / zoom;
    const planPxY = (sy - panOffset.y) / zoom;
    const scale = scene.floorPlan.scalePxPerMeter || 25;
    return {
      planPxX,
      planPxY,
      xMeters: Number((planPxX / scale).toFixed(2)),
      yMeters: Number((planPxY / scale).toFixed(2)),
    };
  };

  const snapWallVertex = (xM: number, yM: number): { xM: number; yM: number } => {
    const thresholdM = 12 / (zoom * (scene.floorPlan.scalePxPerMeter || 25));
    for (const w of scene.walls) {
      if (Math.hypot(w.x1Meters - xM, w.y1Meters - yM) <= thresholdM) {
        return { xM: w.x1Meters, yM: w.y1Meters };
      }
      if (Math.hypot(w.x2Meters - xM, w.y2Meters - yM) <= thresholdM) {
        return { xM: w.x2Meters, yM: w.y2Meters };
      }
    }
    return { xM, yM };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { planPxX, planPxY, xMeters, yMeters } = clientToPlanCoords(e.clientX, e.clientY);
    const scale = scene.floorPlan.scalePxPerMeter || 25;

    // Clic central o modo pan -> arrastrar lienzo
    if (e.button === 1 || toolMode === "pan") {
      dragStateRef.current = {
        kind: "pan_canvas",
        startClientX: e.clientX,
        startClientY: e.clientY,
        initialPanOffset: { ...panOffset },
        beforeScene: scene,
        latestScene: scene,
        moved: false,
      };
      return;
    }

    if (e.button !== 0) return;

    // Modo Calibración
    if (toolMode === "calibrate_scale") {
      if (calibPtsPx.length === 0) {
        setCalibPtsPx([{ x: planPxX, y: planPxY }]);
      } else if (calibPtsPx.length === 1) {
        const p1 = calibPtsPx[0];
        const p2 = { x: planPxX, y: planPxY };
        const distPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (distPx > 5) {
          setCalibPtsPx([p1, p2]);
          onFinishCalibrationLine(distPx);
        }
      } else {
        setCalibPtsPx([{ x: planPxX, y: planPxY }]);
      }
      return;
    }

    // Modo Dibujar Muro
    if (toolMode === "draw_wall_muro" || toolMode === "draw_wall_vidrio") {
      const wType: WallType = toolMode === "draw_wall_vidrio" ? "vidrio" : "muro";
      const snapped = snapWallVertex(xMeters, yMeters);
      if (!draftWall) {
        setDraftWall({
          x1M: snapped.xM,
          y1M: snapped.yM,
          x2M: snapped.xM,
          y2M: snapped.yM,
          wallType: wType,
        });
      } else {
        if (Math.hypot(snapped.xM - draftWall.x1M, snapped.yM - draftWall.y1M) > 0.25) {
          onCreateWall(draftWall.x1M, draftWall.y1M, snapped.xM, snapped.yM, wType);
        }
        setDraftWall(null);
      }
      return;
    }

    // Modo Selección y Manipulación
    if (selected?.kind === "camera") {
      const selCam = scene.cameras.find((c) => c.id === selected.id);
      if (selCam) {
        const panRad = (selCam.panDeg * Math.PI) / 180;
        const hx = selCam.xMeters * scale + selCam.maxReachM * scale * Math.cos(panRad);
        const hy = selCam.yMeters * scale + selCam.maxReachM * scale * Math.sin(panRad);
        if (Math.hypot(planPxX - hx, planPxY - hy) <= 13 / zoom) {
          dragStateRef.current = {
            kind: "aim_camera",
            entityId: selCam.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPanOffset: { ...panOffset },
            beforeScene: scene,
            latestScene: scene,
            moved: false,
          };
          return;
        }
      }
    }

    if (selected?.kind === "wall") {
      const selWall = scene.walls.find((w) => w.id === selected.id);
      if (selWall) {
        const v1x = selWall.x1Meters * scale;
        const v1y = selWall.y1Meters * scale;
        const v2x = selWall.x2Meters * scale;
        const v2y = selWall.y2Meters * scale;
        if (Math.hypot(planPxX - v1x, planPxY - v1y) <= 12 / zoom) {
          dragStateRef.current = {
            kind: "move_wall_v1",
            entityId: selWall.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPanOffset: { ...panOffset },
            beforeScene: scene,
            latestScene: scene,
            moved: false,
          };
          return;
        }
        if (Math.hypot(planPxX - v2x, planPxY - v2y) <= 12 / zoom) {
          dragStateRef.current = {
            kind: "move_wall_v2",
            entityId: selWall.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPanOffset: { ...panOffset },
            beforeScene: scene,
            latestScene: scene,
            moved: false,
          };
          return;
        }
      }
    }

    // Hit-testing: 1. Cámaras
    for (const cam of [...scene.cameras].reverse()) {
      const cx = cam.xMeters * scale;
      const cy = cam.yMeters * scale;
      if (Math.hypot(planPxX - cx, planPxY - cy) <= 16 / zoom) {
        onSelect({ kind: "camera", id: cam.id });
        dragStateRef.current = {
          kind: "move_camera",
          entityId: cam.id,
          startClientX: e.clientX,
          startClientY: e.clientY,
          initialPanOffset: { ...panOffset },
          beforeScene: scene,
          latestScene: scene,
          moved: false,
        };
        return;
      }
    }

    // Hit-testing: 2. Objetos 3D
    for (const obj of [...scene.objects].reverse()) {
      const ox = obj.xMeters * scale;
      const oy = obj.yMeters * scale;
      const ow = Math.max(16 / zoom, obj.widthM * scale);
      const od = Math.max(16 / zoom, obj.depthM * scale);
      if (Math.abs(planPxX - ox) <= ow / 2 && Math.abs(planPxY - oy) <= od / 2) {
        onSelect({ kind: "object", id: obj.id });
        dragStateRef.current = {
          kind: "move_object",
          entityId: obj.id,
          startClientX: e.clientX,
          startClientY: e.clientY,
          initialPanOffset: { ...panOffset },
          beforeScene: scene,
          latestScene: scene,
          moved: false,
        };
        return;
      }
    }

    // Hit-testing: 3. Muros
    for (const w of [...scene.walls].reverse()) {
      const x1 = w.x1Meters * scale;
      const y1 = w.y1Meters * scale;
      const x2 = w.x2Meters * scale;
      const y2 = w.y2Meters * scale;
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len > 0.001) {
        const u = Math.max(0, Math.min(1, ((planPxX - x1) * (x2 - x1) + (planPxY - y1) * (y2 - y1)) / (len * len)));
        const projX = x1 + u * (x2 - x1);
        const projY = y1 + u * (y2 - y1);
        if (Math.hypot(planPxX - projX, planPxY - projY) <= 10 / zoom) {
          onSelect({ kind: "wall", id: w.id });
          return;
        }
      }
    }

    onSelect(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = clientToPlanCoords(e.clientX, e.clientY);
    setCursorMeters({ x: coords.xMeters, y: coords.yMeters });
    const scale = scene.floorPlan.scalePxPerMeter || 25;

    // Actualizar previsualización de muro
    if (draftWall) {
      const snapped = snapWallVertex(coords.xMeters, coords.yMeters);
      setDraftWall((prev) => (prev ? { ...prev, x2M: snapped.xM, y2M: snapped.yM } : null));
    }

    const state = dragStateRef.current;
    if (!state) return;

    const dx = e.clientX - state.startClientX;
    const dy = e.clientY - state.startClientY;
    if (Math.hypot(dx, dy) > 2) {
      state.moved = true;
    }

    if (state.kind === "pan_canvas") {
      setPanOffset({
        x: state.initialPanOffset.x + dx,
        y: state.initialPanOffset.y + dy,
      });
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
      const distM = Math.max(2, Math.round(Math.hypot(coords.planPxX - cx, coords.planPxY - cy) / scale));

      const updated = {
        ...state.latestScene,
        cameras: state.latestScene.cameras.map((c) =>
          c.id === cam.id ? { ...c, panDeg: deg, maxReachM: Math.min(150, distM) } : c
        ),
      };
      state.latestScene = updated;
      onLiveScenePreview(updated);
      return;
    }

    if (state.kind === "move_camera" && state.entityId) {
      const cam = state.beforeScene.cameras.find((c) => c.id === state.entityId);
      if (!cam) return;
      const nextX = Math.max(0.5, coords.xMeters);
      const nextY = Math.max(0.5, coords.yMeters);
      const updated = {
        ...state.latestScene,
        cameras: state.latestScene.cameras.map((c) =>
          c.id === cam.id ? { ...c, xMeters: nextX, yMeters: nextY } : c
        ),
      };
      state.latestScene = updated;
      onLiveScenePreview(updated);
      return;
    }

    if (state.kind === "move_object" && state.entityId) {
      const obj = state.beforeScene.objects.find((o) => o.id === state.entityId);
      if (!obj) return;
      const nextX = Math.max(0.5, coords.xMeters);
      const nextY = Math.max(0.5, coords.yMeters);
      const updated = {
        ...state.latestScene,
        objects: state.latestScene.objects.map((o) =>
          o.id === obj.id ? { ...o, xMeters: nextX, yMeters: nextY } : o
        ),
      };
      state.latestScene = updated;
      onLiveScenePreview(updated);
      return;
    }

    if ((state.kind === "move_wall_v1" || state.kind === "move_wall_v2") && state.entityId) {
      const w = state.beforeScene.walls.find((item) => item.id === state.entityId);
      if (!w) return;
      const snapped = snapWallVertex(coords.xMeters, coords.yMeters);
      const updated = {
        ...state.latestScene,
        walls: state.latestScene.walls.map((item) => {
          if (item.id !== w.id) return item;
          return state.kind === "move_wall_v1"
            ? { ...item, x1Meters: snapped.xM, y1Meters: snapped.yM }
            : { ...item, x2Meters: snapped.xM, y2Meters: snapped.yM };
        }),
      };
      state.latestScene = updated;
      onLiveScenePreview(updated);
    }
  };

  const handleMouseUp = () => {
    const state = dragStateRef.current;
    dragStateRef.current = null;
    if (!state || !state.moved) return;

    if (state.kind === "move_camera") {
      onCommitSceneDrag(state.beforeScene, state.latestScene, "Mover cámara");
    } else if (state.kind === "aim_camera") {
      onCommitSceneDrag(state.beforeScene, state.latestScene, "Ajustar orientación/alcance");
    } else if (state.kind === "move_object") {
      onCommitSceneDrag(state.beforeScene, state.latestScene, "Mover objeto 3D");
    } else if (state.kind === "move_wall_v1" || state.kind === "move_wall_v2") {
      onCommitSceneDrag(state.beforeScene, state.latestScene, "Modificar vértice de muro");
    }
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

    // Detección directa de archivos soltados sobre el plano (PDF, JPG, PNG, WEBP)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (props.onDropFloorplanFile && /\.(pdf|png|jpe?g|webp|bmp)$/i.test(file.name)) {
        props.onDropFloorplanFile(file);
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

