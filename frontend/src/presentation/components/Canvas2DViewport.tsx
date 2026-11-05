"use client";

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
  GLB_OBJECT_PRESETS,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
  WallType,
} from "@/domain/types";

export type ActiveToolMode =
  | "select"
  | "pan"
  | "draw_wall_muro"
  | "draw_wall_vidrio"
  | "calibrate_scale";

export interface SelectedEntityRef {
  kind: "camera" | "wall" | "object";
  id: string;
}

export interface Canvas2DViewportHandle {
  captureFullPlanDataUrl: () => string | null;
  fitToScreen: () => void;
}

interface Props {
  scene: ProjectSceneState;
  analyses: Record<string, CameraAnalysisResult>;
  toolMode: ActiveToolMode;
  selected: SelectedEntityRef | null;
  showAllDoriCones: boolean;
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
}

function createDiagonalHatchPattern(
  ctx: CanvasRenderingContext2D,
  strokeHex: string,
  bgFill: string
): CanvasPattern | null {
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = 12;
  tile.height = 12;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;
  tctx.fillStyle = bgFill;
  tctx.fillRect(0, 0, 12, 12);
  tctx.strokeStyle = strokeHex;
  tctx.lineWidth = 1.5;
  tctx.beginPath();
  tctx.moveTo(-2, 14);
  tctx.lineTo(14, -2);
  tctx.stroke();
  return ctx.createPattern(tile, "repeat");
}

function renderSceneToContext(
  ctx: CanvasRenderingContext2D,
  scene: ProjectSceneState,
  analyses: Record<string, CameraAnalysisResult>,
  bgImage: HTMLImageElement | null,
  selected: SelectedEntityRef | null,
  showAllDoriCones: boolean,
  zoom: number,
  panOffset: { x: number; y: number },
  draftWall: { x1M: number; y1M: number; x2M: number; y2M: number; wallType: WallType } | null,
  calibPtsPx: Array<{ x: number; y: number }>
) {
  const scale = scene.floorPlan.scalePxPerMeter;
  const m2px = (m: number) => m * scale;

  ctx.save();
  ctx.translate(panOffset.x, panOffset.y);
  ctx.scale(zoom, zoom);

  // Base floorplan image or metric blueprint grid
  const planW = scene.floorPlan.widthPx || 1200;
  const planH = scene.floorPlan.heightPx || 750;

  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, planW, planH);

  if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
    ctx.drawImage(bgImage, 0, 0, planW, planH);
  } else {
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1 / zoom;
    for (let x = 0; x <= planW; x += scale) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, planH);
      ctx.stroke();
    }
    for (let y = 0; y <= planH; y += scale) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(planW, y);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2 / zoom;
  ctx.strokeRect(0, 0, planW, planH);

  const shadowHatch = createDiagonalHatchPattern(
    ctx,
    "rgba(15, 23, 42, 0.55)",
    "rgba(15, 23, 42, 0.22)"
  );
  const deadZoneHatch = createDiagonalHatchPattern(
    ctx,
    "rgba(185, 28, 28, 0.7)",
    "rgba(239, 68, 68, 0.24)"
  );

  // 1. Render Camera FOV, Obstacle Blind-Spot Shadows, Clipped DORI Zones & Basal Dead Zone
  for (const cam of scene.cameras) {
    const isCamSelected = selected?.kind === "camera" && selected.id === cam.id;
    if (!showAllDoriCones && !isCamSelected) continue;

    const analysis = analyses[cam.id];
    if (!analysis) continue;

    const cx = m2px(cam.xMeters);
    const cy = m2px(cam.yMeters);
    const panRad = (cam.panDeg * Math.PI) / 180;
    const halfFov = ((analysis.hfovDeg * Math.PI) / 180) * 0.5;
    const startAng = panRad - halfFov;
    const endAng = panRad + halfFov;
    const alphaMul = isCamSelected ? 1.0 : 0.65;

    // 1a. Draw Obstacle-Generated Blind-Spot Shadow Zone (Unoccluded Cone minus Visibility Polygon)
    if (analysis.occludedAreaRatio > 0.005 && analysis.unoccludedConeM.length >= 3) {
      ctx.save();
      ctx.beginPath();
      analysis.unoccludedConeM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.fillStyle = shadowHatch ?? "rgba(15, 23, 42, 0.28)";
      ctx.fill();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
      ctx.setLineDash([5 / zoom, 4 / zoom]);
      ctx.lineWidth = 1.2 / zoom;
      ctx.stroke();
      ctx.restore();
    }

    // 1b. Clip strictly to Raycast Visibility Polygon & render concentric IEC 62676-4 DORI Sectors
    if (analysis.visibilityPolygonM.length >= 3) {
      ctx.save();
      ctx.beginPath();
      analysis.visibilityPolygonM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.clip();

      // Clear shadow inside visible region before painting DORI bands
      if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
        ctx.drawImage(bgImage, 0, 0, planW, planH);
      } else {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(0, 0, planW, planH);
      }

      const doriRgba: Record<string, string> = {
        detection: `rgba(59, 130, 246, ${0.22 * alphaMul})`,
        observation: `rgba(16, 185, 129, ${0.28 * alphaMul})`,
        recognition: `rgba(245, 158, 11, ${0.34 * alphaMul})`,
        identification: `rgba(239, 68, 68, ${0.40 * alphaMul})`,
      };

      // Paint from farthest (Detection) inward to closest (Identification) for crisp ring boundaries
      const ordered = [...analysis.doriBands].reverse();
      for (const band of ordered) {
        if (band.endM <= band.startM + 0.01) continue;
        const rInner = m2px(band.startM);
        const rOuter = m2px(band.endM);
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, startAng, endAng, false);
        ctx.arc(cx, cy, rInner, endAng, startAng, true);
        ctx.closePath();
        ctx.fillStyle = doriRgba[band.level] ?? "rgba(59,130,246,0.2)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, rOuter, startAng, endAng, false);
        ctx.strokeStyle = band.colorHex;
        ctx.lineWidth = (isCamSelected ? 1.6 : 1.0) / zoom;
        ctx.stroke();
      }

      // 1c. Basal Dead Zone (0 .. deadZoneM directly beneath camera tilt)
      if (analysis.deadZoneM > 0.05) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, m2px(analysis.deadZoneM), startAng, endAng, false);
        ctx.closePath();
        ctx.fillStyle = deadZoneHatch ?? "rgba(185, 28, 28, 0.35)";
        ctx.fill();
        ctx.strokeStyle = "#b91c1c";
        ctx.lineWidth = 1.4 / zoom;
        ctx.stroke();
      }

      ctx.restore();

      // Crisp visibility polygon perimeter stroke
      ctx.save();
      ctx.beginPath();
      analysis.visibilityPolygonM.forEach(([mx, my], idx) => {
        if (idx === 0) ctx.moveTo(m2px(mx), m2px(my));
        else ctx.lineTo(m2px(mx), m2px(my));
      });
      ctx.closePath();
      ctx.strokeStyle = isCamSelected ? "#0284c7" : "rgba(15, 23, 42, 0.45)";
      ctx.lineWidth = (isCamSelected ? 2.0 : 1.1) / zoom;
      ctx.stroke();
      ctx.restore();
    }

    // Interactive Pan/Reach Handle at tip of optical axis when selected
    if (isCamSelected) {
      const hx = cx + m2px(cam.maxReachM) * Math.cos(panRad);
      const hy = cy + m2px(cam.maxReachM) * Math.sin(panRad);
      ctx.save();
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.strokeStyle = "#0284c7";
      ctx.lineWidth = 1.4 / zoom;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2 / zoom;
      ctx.beginPath();
      ctx.arc(hx, hy, 7 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Render Architectural Walls ('muro' opaque vs 'vidrio' translucent cyan)
  for (const w of scene.walls) {
    const isWallSelected = selected?.kind === "wall" && selected.id === w.id;
    const x1 = m2px(w.x1Meters);
    const y1 = m2px(w.y1Meters);
    const x2 = m2px(w.x2Meters);
    const y2 = m2px(w.y2Meters);

    ctx.save();
    ctx.lineCap = "round";
    if (w.wallType === "vidrio") {
      ctx.strokeStyle = isWallSelected ? "#06b6d4" : "rgba(14, 165, 233, 0.85)";
      ctx.lineWidth = Math.max(4 / zoom, m2px(w.thicknessM || 0.12));
      ctx.setLineDash([8 / zoom, 4 / zoom]);
    } else {
      ctx.strokeStyle = isWallSelected ? "#f59e0b" : "#1e293b";
      ctx.lineWidth = Math.max(5 / zoom, m2px(w.thicknessM || 0.2));
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isWallSelected) {
      for (const [vx, vy] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = "#f59e0b";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.5 / zoom;
        ctx.beginPath();
        ctx.arc(vx, vy, 5.5 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Draft wall preview during interactive drawing
  if (draftWall) {
    const x1 = m2px(draftWall.x1M);
    const y1 = m2px(draftWall.y1M);
    const x2 = m2px(draftWall.x2M);
    const y2 = m2px(draftWall.y2M);
    const lenM = Math.hypot(draftWall.x2M - draftWall.x1M, draftWall.y2M - draftWall.y1M);
    ctx.save();
    ctx.strokeStyle = draftWall.wallType === "vidrio" ? "#06b6d4" : "#f97316";
    ctx.lineWidth = 5 / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
    ctx.fillText(
      `${draftWall.wallType === "vidrio" ? "Vidrio" : "Muro"}: ${lenM.toFixed(2)} m`,
      (x1 + x2) / 2 + 8 / zoom,
      (y1 + y2) / 2 - 8 / zoom
    );
    ctx.restore();
  }

  // 3. Render 3D .glb Scene Objects (2D top-down bounding footprints + orientation arrow)
  for (const obj of scene.objects) {
    const isObjSelected = selected?.kind === "object" && selected.id === obj.id;
    const preset = GLB_OBJECT_PRESETS.find((p) => p.type === obj.type);
    const accent = preset?.accentHex ?? "#38bdf8";

    const ox = m2px(obj.xMeters);
    const oy = m2px(obj.yMeters);
    const ow = Math.max(12 / zoom, m2px(obj.widthM));
    const od = Math.max(12 / zoom, m2px(obj.depthM));

    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate((obj.rotationDeg * Math.PI) / 180);

    ctx.fillStyle = obj.blocksVision ? "rgba(15, 23, 42, 0.82)" : "rgba(30, 41, 59, 0.72)";
    ctx.strokeStyle = isObjSelected ? "#f59e0b" : accent;
    ctx.lineWidth = (isObjSelected ? 2.6 : 1.8) / zoom;
    ctx.beginPath();
    ctx.roundRect(-ow / 2, -od / 2, ow, od, 3 / zoom);
    ctx.fill();
    ctx.stroke();

    // Forward orientation indicator
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6 / zoom;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, od / 2 + 5 / zoom);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = `600 ${Math.max(9, Math.round(10.5 / zoom))}px sans-serif`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(obj.label, ox - ow / 2, oy - od / 2 - 5 / zoom);
    ctx.restore();
  }

  // 4. Render Camera Icons & Labels on Top
  for (const cam of scene.cameras) {
    const isCamSelected = selected?.kind === "camera" && selected.id === cam.id;
    const cx = m2px(cam.xMeters);
    const cy = m2px(cam.yMeters);
    const panRad = (cam.panDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(panRad);

    // Outer selection halo
    if (isCamSelected) {
      ctx.fillStyle = "rgba(14, 165, 233, 0.25)";
      ctx.beginPath();
      ctx.arc(0, 0, 15 / zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    // Camera body housing icon
    ctx.fillStyle = isCamSelected ? "#0284c7" : "#0f172a";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.roundRect(-9 / zoom, -6.5 / zoom, 15 / zoom, 13 / zoom, 3 / zoom);
    ctx.fill();
    ctx.stroke();

    // Lens barrel pointing right (+X before pan rotation)
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(6 / zoom, -4 / zoom, 5 / zoom, 8 / zoom);
    ctx.restore();

    // Crisp camera callout pill
    ctx.save();
    const label = `${cam.name} (${cam.megapixels}MP · ${cam.focalLengthMm}mm)`;
    ctx.font = `bold ${Math.round(11 / zoom)}px sans-serif`;
    const tw = ctx.measureText(label).width;
    const px = cx - tw / 2 - 5 / zoom;
    const py = cy - 26 / zoom;
    ctx.fillStyle = isCamSelected ? "#0284c7" : "rgba(15, 23, 42, 0.88)";
    ctx.beginPath();
    ctx.roundRect(px, py, tw + 10 / zoom, 17 / zoom, 4 / zoom);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cx - tw / 2, py + 12.5 / zoom);
    ctx.restore();
  }

  // 5. Visual Scale Calibration Ruler Overlay
  if (calibPtsPx.length > 0) {
    ctx.save();
    ctx.strokeStyle = "#d97706";
    ctx.fillStyle = "#f59e0b";
    ctx.lineWidth = 2.5 / zoom;
    for (const pt of calibPtsPx) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (calibPtsPx.length === 2) {
      const [p1, p2] = calibPtsPx;
      const distPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      ctx.setLineDash([7 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      ctx.fillStyle = "#0f172a";
      ctx.font = `bold ${Math.round(12 / zoom)}px sans-serif`;
      ctx.fillText(`${distPx.toFixed(1)} px medidos`, midX + 8 / zoom, midY - 8 / zoom);
    }
    ctx.restore();
  }

  ctx.restore();
}

export const Canvas2DViewport = forwardRef<Canvas2DViewportHandle, Props>(
  function Canvas2DViewport(
    {
      scene,
      analyses,
      toolMode,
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

    const [draftWall, setDraftWall] = useState<{
      x1M: number;
      y1M: number;
      x2M: number;
      y2M: number;
      wallType: WallType;
    } | null>(null);
    const [calibPtsPx, setCalibPtsPx] = useState<Array<{ x: number; y: number }>>([]);

    const dragStateRef = useRef<{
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

    // Load floorplan image whenever dataUrl changes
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

    // Reset calibration points when exiting calibration mode
    useEffect(() => {
      if (toolMode !== "calibrate_scale") {
        setCalibPtsPx([]);
      }
      if (toolMode !== "draw_wall_muro" && toolMode !== "draw_wall_vidrio") {
        setDraftWall(null);
      }
    }, [toolMode]);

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
          renderSceneToContext(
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
      [scene, analyses, fitToScreen]
    );

    // Main 2D Canvas Render Effect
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
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, cw, ch);

      renderSceneToContext(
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
    ]);

    // Resize observer
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const ro = new ResizeObserver(() => setBgLoadedTick((t) => t + 1));
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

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

      // Middle click or Pan Mode -> Pan Canvas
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

      // Visual Scale Calibration Mode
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

      // Draw Wall Mode ('muro' | 'vidrio')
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

      // Select & Manipulate Mode:
      // 1) Check selected camera FOV aim/reach handle first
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
              beforeScene: structuredClone(scene),
              latestScene: scene,
              moved: false,
            };
            return;
          }
        }
      }

      // 2) Hit-test cameras
      for (let i = scene.cameras.length - 1; i >= 0; i--) {
        const cam = scene.cameras[i];
        const distPx = Math.hypot(planPxX - cam.xMeters * scale, planPxY - cam.yMeters * scale);
        if (distPx <= 15 / zoom) {
          onSelect({ kind: "camera", id: cam.id });
          dragStateRef.current = {
            kind: "move_camera",
            entityId: cam.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPanOffset: { ...panOffset },
            beforeScene: structuredClone(scene),
            latestScene: scene,
            moved: false,
          };
          return;
        }
      }

      // 3) Hit-test .glb scene objects
      for (let i = scene.objects.length - 1; i >= 0; i--) {
        const obj = scene.objects[i];
        const rad = Math.max(12 / zoom, (Math.max(obj.widthM, obj.depthM) * scale) / 2);
        const distPx = Math.hypot(planPxX - obj.xMeters * scale, planPxY - obj.yMeters * scale);
        if (distPx <= rad) {
          onSelect({ kind: "object", id: obj.id });
          dragStateRef.current = {
            kind: "move_object",
            entityId: obj.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPanOffset: { ...panOffset },
            beforeScene: structuredClone(scene),
            latestScene: scene,
            moved: false,
          };
          return;
        }
      }

      // 4) Hit-test walls & wall endpoints
      for (let i = scene.walls.length - 1; i >= 0; i--) {
        const w = scene.walls[i];
        const x1 = w.x1Meters * scale;
        const y1 = w.y1Meters * scale;
        const x2 = w.x2Meters * scale;
        const y2 = w.y2Meters * scale;

        if (Math.hypot(planPxX - x1, planPxY - y1) <= 10 / zoom) {
          onSelect({ kind: "wall", id: w.id });
          dragStateRef.current = {
            kind: "move_wall_v1",
            entityId: w.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPanOffset: { ...panOffset },
            beforeScene: structuredClone(scene),
            latestScene: scene,
            moved: false,
          };
          return;
        }
        if (Math.hypot(planPxX - x2, planPxY - y2) <= 10 / zoom) {
          onSelect({ kind: "wall", id: w.id });
          dragStateRef.current = {
            kind: "move_wall_v2",
            entityId: w.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialPanOffset: { ...panOffset },
            beforeScene: structuredClone(scene),
            latestScene: scene,
            moved: false,
          };
          return;
        }

        // Point-to-segment distance
        const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
        const t =
          l2 === 0 ? 0 : Math.max(0, Math.min(1, ((planPxX - x1) * (x2 - x1) + (planPxY - y1) * (y2 - y1)) / l2));
        const projX = x1 + t * (x2 - x1);
        const projY = y1 + t * (y2 - y1);
        if (Math.hypot(planPxX - projX, planPxY - projY) <= 9 / zoom) {
          onSelect({ kind: "wall", id: w.id });
          return;
        }
      }

      // Empty background click -> deselect & allow drag-panning
      onSelect(null);
      dragStateRef.current = {
        kind: "pan_canvas",
        startClientX: e.clientX,
        startClientY: e.clientY,
        initialPanOffset: { ...panOffset },
        beforeScene: scene,
        latestScene: scene,
        moved: false,
      };
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const { planPxX, planPxY, xMeters, yMeters } = clientToPlanCoords(e.clientX, e.clientY);
      setCursorMeters({ x: xMeters, y: yMeters });

      if (draftWall) {
        const snapped = snapWallVertex(xMeters, yMeters);
        setDraftWall({ ...draftWall, x2M: snapped.xM, y2M: snapped.yM });
      }
      if (toolMode === "calibrate_scale" && calibPtsPx.length === 1) {
        // Keep rubberband smooth by leaving point 1 anchored
        void planPxX;
        void planPxY;
      }

      const st = dragStateRef.current;
      if (!st) return;

      if (st.kind === "pan_canvas") {
        const dx = e.clientX - st.startClientX;
        const dy = e.clientY - st.startClientY;
        setPanOffset({ x: st.initialPanOffset.x + dx, y: st.initialPanOffset.y + dy });
        return;
      }

      st.moved = true;
      const next = structuredClone(st.beforeScene);

      if (st.kind === "move_camera") {
        const c = next.cameras.find((x) => x.id === st.entityId);
        if (c) {
          c.xMeters = xMeters;
          c.yMeters = yMeters;
        }
      } else if (st.kind === "aim_camera") {
        const c = next.cameras.find((x) => x.id === st.entityId);
        if (c) {
          const dx = xMeters - c.xMeters;
          const dy = yMeters - c.yMeters;
          c.panDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
          c.maxReachM = Number(Math.max(4, Math.min(150, Math.hypot(dx, dy))).toFixed(1));
        }
      } else if (st.kind === "move_object") {
        const o = next.objects.find((x) => x.id === st.entityId);
        if (o) {
          o.xMeters = xMeters;
          o.yMeters = yMeters;
        }
      } else if (st.kind === "move_wall_v1") {
        const w = next.walls.find((x) => x.id === st.entityId);
        if (w) {
          const snapped = snapWallVertex(xMeters, yMeters);
          w.x1Meters = snapped.xM;
          w.y1Meters = snapped.yM;
        }
      } else if (st.kind === "move_wall_v2") {
        const w = next.walls.find((x) => x.id === st.entityId);
        if (w) {
          const snapped = snapWallVertex(xMeters, yMeters);
          w.x2Meters = snapped.xM;
          w.y2Meters = snapped.yM;
        }
      }

      st.latestScene = next;
      onLiveScenePreview(next);
    };

    const handleMouseUp = () => {
      const st = dragStateRef.current;
      dragStateRef.current = null;
      if (!st || st.kind === "pan_canvas" || !st.moved) return;
      onCommitSceneDrag(st.beforeScene, st.latestScene, "Mover / orientar elemento en lienzo 2D");
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      const mx = e.clientX - (rect?.left ?? 0);
      const my = e.clientY - (rect?.top ?? 0);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.max(0.18, Math.min(4.0, zoom * factor));
      const nextPanX = mx - ((mx - panOffset.x) / zoom) * nextZoom;
      const nextPanY = my - ((my - panOffset.y) / zoom) * nextZoom;
      setZoom(nextZoom);
      setPanOffset({ x: nextPanX, y: nextPanY });
    };

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData("application/simulador-cctv-item");
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as {
          dropType: "catalog_camera" | "glb_object" | "wall_segment";
          idOrType: string;
        };
        const { xMeters, yMeters } = clientToPlanCoords(e.clientX, e.clientY);
        if (parsed.dropType === "catalog_camera") {
          onDropCatalogCamera(parsed.idOrType, xMeters, yMeters);
        } else if (parsed.dropType === "glb_object") {
          onDropGlbPreset(parsed.idOrType, xMeters, yMeters);
        } else if (parsed.dropType === "wall_segment") {
          onDropWallPreset(parsed.idOrType === "vidrio" ? "vidrio" : "muro", xMeters, yMeters);
        }
      } catch {
        // Ignore foreign drag payloads
      }
    };

    return (
      <div
        ref={containerRef}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDrop={handleDrop}
        className="relative h-full w-full overflow-hidden bg-slate-950 select-none"
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          className={`block h-full w-full ${
            toolMode === "pan"
              ? "cursor-grab"
              : toolMode === "calibrate_scale" ||
                toolMode === "draw_wall_muro" ||
                toolMode === "draw_wall_vidrio"
              ? "cursor-crosshair"
              : "cursor-default"
          }`}
        />

        {/* Top-left DORI & Blind-Spot Legend Pill */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-200 shadow-lg backdrop-blur">
          <span className="font-semibold text-sky-400">DORI IEC 62676-4:</span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-500" /> Identificación (250 PPM)
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" /> Reconocimiento (125)
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Observación (62)
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-blue-500" /> Detección (25)
          </span>
          <span className="flex items-center gap-1 text-slate-300">
            <span className="inline-block h-2.5 w-2.5 rounded-sm border border-red-400 bg-red-900/80" /> Ciego / Sombra
          </span>
        </div>

        {/* Mode Banner when calibrating scale or drawing walls */}
        {toolMode !== "select" && toolMode !== "pan" && (
          <div className="pointer-events-none absolute left-1/2 top-12 -translate-x-1/2 rounded-full border border-amber-500/60 bg-amber-950/90 px-4 py-1 text-xs font-medium text-amber-200 shadow-lg">
            {toolMode === "calibrate_scale"
              ? "Modo Calibración Visual: Haz clic en el punto inicial y luego en el punto final de una referencia conocida en el plano."
              : toolMode === "draw_wall_muro"
              ? "Dibujar Muro Opaco: Clic en inicio y clic en fin (genera sombra de ángulo ciego)."
              : "Dibujar División de Vidrio: Clic en inicio y clic en fin (deja pasar el campo visual)."}
          </div>
        )}

        {/* Bottom HUD Bar: Coordinates, Scale, Zoom */}
        <div className=" absolute bottom-3 left-3 flex items-center gap-3 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs text-slate-300 shadow">
          <span>
            Pos: <strong className="text-white">{cursorMeters.x.toFixed(2)} m</strong>,{" "}
            <strong className="text-white">{cursorMeters.y.toFixed(2)} m</strong>
          </span>
          <span className="text-slate-600">|</span>
          <span>
            Escala:{" "}
            <strong className="text-sky-400">
              {scene.floorPlan.scalePxPerMeter.toFixed(2)} px/m
            </strong>
          </span>
          <span className="text-slate-600">|</span>
          <span>Zoom: {Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={fitToScreen}
            className="ml-1 rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-sky-300 hover:bg-slate-700"
          >
            Encuadrar
          </button>
        </div>
      </div>
    );
  }
);
