"use client";

/**
 * Capa de Presentación: Visor Interactivo 2D en Canvas HTML5.
 * Responsabilidad Única (SRP): Orquestar el lienzo 2D junto con sus controles flotantes
 * (CanvasFloatingToolbar, CanvasLayersPopover y CanvasStatusPill) y detección de hover.
 */
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  ProjectSceneState,
  WallShapeType,
  WallType,
} from "@/domain/types";
import {
  ActiveToolMode,
  CanvasLayerVisibility,
  DEFAULT_CANVAS_LAYERS,
  DraftWallState,
  SelectedEntityRef,
  useCanvasDraw,
} from "@/presentation/hooks/useCanvasDraw";
import { useDragAndDropHandler } from "./2d-workspace/DragAndDropHandler";
import { CanvasFloatingToolbar } from "./2d-workspace/CanvasFloatingToolbar";
import { CanvasLayersPopover } from "./2d-workspace/CanvasLayersPopover";
import { CanvasStatusPill } from "./2d-workspace/CanvasStatusPill";

export type { ActiveToolMode, SelectedEntityRef };

export interface Canvas2DViewportHandle {
  captureFullPlanDataUrl: () => string | null;
  fitToScreen: () => void;
}

interface Props {
  scene: ProjectSceneState;
  catalog?: CameraCatalogItem[];
  analyses: Record<string, CameraAnalysisResult>;
  toolMode: ActiveToolMode;
  setToolMode: (mode: ActiveToolMode) => void;
  wallDrawShape: WallShapeType;
  selected: SelectedEntityRef | null;
  onUndo: () => void;
  onRedo: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  isDetached3D?: boolean;
  onFocusDetachedWindow?: () => void;
  onReattach3D?: () => void;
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
  onOpenScaleModal?: () => void;
}

export const Canvas2DViewport = forwardRef<Canvas2DViewportHandle, Props>(
  function Canvas2DViewport(
    {
      scene,
      catalog,
      analyses,
      toolMode,
      setToolMode,
      wallDrawShape,
      selected,
      onUndo,
      onRedo,
      canUndo = false,
      canRedo = false,
      isDetached3D = false,
      onFocusDetachedWindow,
      onReattach3D,
      onSelect,
      onDropCatalogCamera,
      onDropGlbPreset,
      onDropWallPreset,
      onCreateWall,
      onCommitSceneDrag,
      onLiveScenePreview,
      onFinishCalibrationLine,
      onDropFloorplanFile,
      onOpenScaleModal,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const bgImageRef = useRef<HTMLImageElement | null>(null);
    const [bgLoadedTick, setBgLoadedTick] = useState(0);

    const [zoom, setZoom] = useState(0.72);
    const [panOffset, setPanOffset] = useState({ x: 28, y: 24 });
    const [cursorMeters, setCursorMeters] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [hoveredObjectId, setHoveredObjectId] = useState<string | null>(null);
    const [layers, setLayers] = useState<CanvasLayerVisibility>(DEFAULT_CANVAS_LAYERS);

    const [draftWall, setDraftWall] = useState<DraftWallState | null>(null);
    const [calibPtsPx, setCalibPtsPx] = useState<Array<{ x: number; y: number }>>([]);

    const { render: renderCompleteScene } = useCanvasDraw();

    const handleToggleLayer = useCallback((key: keyof CanvasLayerVisibility) => {
      setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
    }, []);

    const {
      handleMouseDown,
      handleMouseMove,
      handleMouseUp,
      handleWheel,
      handleDragOver,
      handleDrop,
    } = useDragAndDropHandler({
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
      onHoverObjectChange: setHoveredObjectId,
    });

    useEffect(() => {
      if (!scene.floorPlan.dataUrl) {
        bgImageRef.current = null;
        setBgLoadedTick((t) => t + 1);
        return;
      }
      const img = new Image();
      img.onload = () => {
        bgImageRef.current = img;
        setBgLoadedTick((t) => t + 1);
      };
      img.src = scene.floorPlan.dataUrl;
    }, [scene.floorPlan.dataUrl]);

    useEffect(() => {
      if (canvasRef.current) {
        canvasRef.current.style.cursor = "";
      }
      if (toolMode !== "calibrate_scale") {
        setCalibPtsPx([]);
      }
      if (toolMode !== "draw_wall_muro" && toolMode !== "draw_wall_vidrio") {
        setDraftWall(null);
      } else {
        setDraftWall((prev) => (prev ? { ...prev, shapeType: wallDrawShape } : null));
      }
    }, [toolMode, wallDrawShape]);

    const fitToScreen = useCallback(() => {
      const el = containerRef.current;
      if (!el) return;
      const cw = el.clientWidth || 800;
      const ch = el.clientHeight || 600;
      const pw = scene.floorPlan.widthPx || 1200;
      const ph = scene.floorPlan.heightPx || 750;
      const nextZoom = Math.max(0.2, Math.min(2.0, Math.min((cw - 56) / pw, (ch - 96) / ph)));
      setZoom(nextZoom);
      setPanOffset({
        x: Math.round((cw - pw * nextZoom) / 2),
        y: Math.round((ch - ph * nextZoom) / 2) + 12,
      });
    }, [scene.floorPlan.widthPx, scene.floorPlan.heightPx]);

    const adjustZoomCentered = useCallback((factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      const cx = el.clientWidth / 2;
      const cy = el.clientHeight / 2;
      setZoom((prevZoom) => {
        const nextZoom = Math.max(0.15, Math.min(4.0, Number((prevZoom * factor).toFixed(3))));
        const ratio = nextZoom / prevZoom;
        setPanOffset((prevPan) => ({
          x: Math.round(cx - (cx - prevPan.x) * ratio),
          y: Math.round(cy - (cy - prevPan.y) * ratio),
        }));
        return nextZoom;
      });
    }, []);

    useEffect(() => {
      fitToScreen();
    }, [fitToScreen]);

    useImperativeHandle(
      ref,
      () => ({
        fitToScreen,
        captureFullPlanDataUrl: () => {
          const pw = scene.floorPlan.widthPx || 1200;
          const ph = scene.floorPlan.heightPx || 750;
          const scale = scene.floorPlan.scalePxPerMeter || 25;

          // Calcular bounding box extendido incluyendo todas las cámaras y sus etiquetas flotantes
          let minX = 0;
          let minY = 0;
          let maxX = pw;
          let maxY = ph;

          for (const cam of scene.cameras) {
            const cx = cam.xMeters * scale;
            const cy = cam.yMeters * scale;
            const estHalfLabelW = Math.max(48, (cam.name.length * 7.5 + 18) * 0.5);
            minX = Math.min(minX, cx - estHalfLabelW - 14);
            maxX = Math.max(maxX, cx + estHalfLabelW + 14);
            minY = Math.min(minY, cy - 38);
            maxY = Math.max(maxY, cy + 22);
          }

          // Margen de seguridad (6% del lado mayor, mínimo 56 px) para evitar recortes en el PDF
          const pad = Math.max(56, Math.round(Math.max(pw, ph) * 0.06));
          const outW = Math.ceil(maxX - minX + pad * 2);
          const outH = Math.ceil(maxY - minY + pad * 2);

          const off = document.createElement("canvas");
          off.width = outW;
          off.height = outH;
          const ctx = off.getContext("2d");
          if (!ctx) return null;

          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(0, 0, outW, outH);

          renderCompleteScene(
            ctx,
            scene,
            analyses,
            bgImageRef.current,
            null,
            true,
            1.0,
            { x: Math.round(pad - minX), y: Math.round(pad - minY) },
            null,
            [],
            DEFAULT_CANVAS_LAYERS,
            null,
            catalog
          );
          return off.toDataURL("image/png");
        },
      }),
      [scene, catalog, analyses, fitToScreen, renderCompleteScene]
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const dpr = window.devicePixelRatio || 1;
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      canvas.width = Math.max(1, Math.floor(cw * dpr));
      canvas.height = Math.max(1, Math.floor(ch * dpr));
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#f1f5f9";
      ctx.fillRect(0, 0, cw, ch);

      renderCompleteScene(
        ctx,
        scene,
        analyses,
        bgImageRef.current,
        selected,
        layers.doriCones,
        zoom,
        panOffset,
        draftWall,
        calibPtsPx,
        layers,
        hoveredObjectId,
        catalog
      );
    }, [
      scene,
      catalog,
      analyses,
      selected,
      layers,
      hoveredObjectId,
      zoom,
      panOffset,
      draftWall,
      calibPtsPx,
      bgLoadedTick,
      renderCompleteScene,
    ]);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const ro = new ResizeObserver(() => setBgLoadedTick((t) => t + 1));
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    const cursorStyle =
      toolMode === "pan"
        ? "cursor-grab active:cursor-grabbing"
        : toolMode === "calibrate_scale" ||
            toolMode === "draw_wall_muro" ||
            toolMode === "draw_wall_vidrio"
          ? "cursor-crosshair"
          : "cursor-default";

    return (
      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`relative h-full w-full overflow-hidden bg-slate-100 select-none ${cursorStyle}`}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => setHoveredObjectId(null)}
          onWheel={handleWheel}
          className="absolute inset-0 block"
        />

        {/* Contenedor superior unificado: barra de herramientas + selector de capas (sin superposición) */}
        <div className="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-center gap-2">
          <CanvasFloatingToolbar
            toolMode={toolMode}
            setToolMode={setToolMode}
            onUndo={onUndo}
            onRedo={onRedo}
            canUndo={canUndo}
            canRedo={canRedo}
          />

          <CanvasLayersPopover
            layers={layers}
            onToggleLayer={handleToggleLayer}
            isDetached3D={isDetached3D}
            onFocusDetachedWindow={onFocusDetachedWindow}
            onReattach3D={onReattach3D}
          />
        </div>

        {/* Píldora inferior de coordenadas, zoom (- / + / Ajustar) y escala */}
        <CanvasStatusPill
          cursorX={cursorMeters.x}
          cursorY={cursorMeters.y}
          zoom={zoom}
          scalePxPerMeter={scene.floorPlan.scalePxPerMeter}
          onZoomOut={() => adjustZoomCentered(1 / 1.2)}
          onZoomIn={() => adjustZoomCentered(1.2)}
          onFitToScreen={fitToScreen}
          onOpenScaleModal={onOpenScaleModal}
        />
      </div>
    );
  }
);
