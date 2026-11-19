"use client";

/**
 * Capa de Presentación: Visor Interactivo 2D en Canvas HTML5.
 * Orquesta los subcomponentes modulares de 2d-workspace y los hooks de dibujo y eventos.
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
  ProjectSceneState,
  WallShapeType,
  WallType,
} from "@/domain/types";
import {
  ActiveToolMode,
  DraftWallState,
  SelectedEntityRef,
  useCanvasDraw,
} from "@/presentation/hooks/useCanvasDraw";
import { useDragAndDropHandler } from "./2d-workspace/DragAndDropHandler";
import { Button } from "@/presentation/components/ui";

export type { ActiveToolMode, SelectedEntityRef };

export interface Canvas2DViewportHandle {
  captureFullPlanDataUrl: () => string | null;
  fitToScreen: () => void;
}

interface Props {
  scene: ProjectSceneState;
  analyses: Record<string, CameraAnalysisResult>;
  toolMode: ActiveToolMode;
  wallDrawShape: WallShapeType;
  selected: SelectedEntityRef | null;
  showAllDoriCones: boolean;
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
      analyses,
      toolMode,
      wallDrawShape,
      selected,
      showAllDoriCones,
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

    const [draftWall, setDraftWall] = useState<DraftWallState | null>(null);
    const [calibPtsPx, setCalibPtsPx] = useState<Array<{ x: number; y: number }>>([]);

    const { render: renderCompleteScene } = useCanvasDraw();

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
    });

    // Cargar imagen de fondo cuando cambie dataUrl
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

    // Limpiar estados de calibración o muro y cursor inline si cambia el modo o forma de trazo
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
      const nextZoom = Math.max(0.2, Math.min(2.0, Math.min((cw - 48) / pw, (ch - 48) / ph)));
      setZoom(nextZoom);
      setPanOffset({
        x: Math.round((cw - pw * nextZoom) / 2),
        y: Math.round((ch - ph * nextZoom) / 2),
      });
    }, [scene.floorPlan.widthPx, scene.floorPlan.heightPx]);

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
          const off = document.createElement("canvas");
          off.width = pw;
          off.height = ph;
          const ctx = off.getContext("2d");
          if (!ctx) return null;
          renderCompleteScene(
            ctx,
            scene,
            analyses,
            bgImageRef.current,
            null,
            true,
            1.0,
            { x: 0, y: 0 },
            null,
            []
          );
          return off.toDataURL("image/png");
        },
      }),
      [scene, analyses, fitToScreen, renderCompleteScene]
    );

    // Efecto de renderizado en Canvas 2D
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
        showAllDoriCones,
        zoom,
        panOffset,
        draftWall,
        calibPtsPx
      );
    }, [
      scene,
      analyses,
      selected,
      showAllDoriCones,
      zoom,
      panOffset,
      draftWall,
      calibPtsPx,
      bgLoadedTick,
      renderCompleteScene,
    ]);

    // Resize observer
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
        : toolMode === "calibrate_scale"
        ? "cursor-crosshair"
        : toolMode === "draw_wall_muro" || toolMode === "draw_wall_vidrio"
        ? "cursor-crosshair"
        : "cursor-default";

    return (
      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`relative w-full h-full bg-slate-100 overflow-hidden select-none ${cursorStyle}`}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
          className="absolute inset-0 block"
        />

        {/* HUD Inferior de Coordenadas y Escala */}
        <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-xs border border-slate-200/90 rounded-xl px-3.5 py-1.5 text-xs text-slate-700 font-mono shadow-md flex items-center gap-3">
          <span>
            X: <strong className="text-sky-700 font-semibold">{cursorMeters.x.toFixed(2)}m</strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            Y: <strong className="text-sky-700 font-semibold">{cursorMeters.y.toFixed(2)}m</strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            Zoom: <strong className="text-slate-900 font-semibold">{Math.round(zoom * 100)}%</strong>
          </span>
          <span className="text-slate-300">|</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onOpenScaleModal}
            className="gap-1.5 hover:bg-slate-100 rounded px-1.5 py-0.5 text-slate-700 font-mono"
            title="Haz clic para calibrar o ajustar la escala del plano"
          >
            <span>Escala:</span>
            <strong className="text-emerald-700 font-semibold underline decoration-dotted">
              {scene.floorPlan.scalePxPerMeter} px/m
            </strong>
          </Button>
        </div>
      </div>
    );
  }
);
