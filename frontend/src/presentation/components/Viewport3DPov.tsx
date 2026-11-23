"use client";

/**
 * Capa de Presentación: Visor 3D en Tiempo Real (Three.js WebGL).
 * Responsabilidad Única (SRP): Orquestar el ciclo de vida del renderizador Three.js,
 * delegando la construcción de entorno, mallas GLB, iluminación, captura de snapshots POV
 * y HUD de telemetría a los subcomponentes especializados de 3d-workspace/.
 */
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  CameraAnalysisResult,
  GlobalOffset3D,
  PlacedCamera,
  ProjectSceneState,
} from "@/domain/types";
import {
  computeFloorplanCenter3D,
  computeWorldGroupOffset3D,
  normalizeGlobalOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import { evaluateTargetTelemetry } from "@/domain/optics/OpticalStrategy";
import { ResolutionDegradationDecorator } from "@/infrastructure/three/ResolutionDecorator";
import { useThreeScene } from "@/presentation/hooks/useThreeScene";
import { GlobalOffsetPanel } from "./workspace-layout/GlobalOffsetPanel";
import { SceneLighting } from "./3d-workspace/SceneLighting";
import { CameraManager3D } from "./3d-workspace/CameraManager3D";
import { EnvironmentMesh } from "./3d-workspace/EnvironmentMesh";
import { GLBObjects } from "./3d-workspace/GLBObjects";
import { PovSnapshotCapturer } from "./3d-workspace/PovSnapshotCapturer";
import { Viewport3DPovOverlay, Viewport3DToolbar } from "./3d-workspace/Viewport3DHud";

export interface Viewport3DPovHandle {
  captureAllCameraPovs: () => Promise<Record<string, string>>;
}

interface Props {
  scene: ProjectSceneState;
  activeCameraId: string | null;
  analyses: Record<string, CameraAnalysisResult>;
  onSelectCamera: (cameraId: string) => void;
  onUpdateGlobalOffset3D?: (patch: Partial<GlobalOffset3D>) => void;
  onResetGlobalOffset3D?: () => void;
}

export const Viewport3DPov = forwardRef<Viewport3DPovHandle, Props>(function Viewport3DPov(
  {
    scene,
    activeCameraId,
    analyses,
    onSelectCamera,
    onUpdateGlobalOffset3D,
    onResetGlobalOffset3D,
  },
  ref
) {
  const [viewMode, setViewMode] = useState<"pov" | "orbit">("pov");
  const [showPovHud, setShowPovHud] = useState(true);
  const [simulateResolution, setSimulateResolution] = useState(true);
  const [nightIrMode, setNightIrMode] = useState(false);
  const [digitalZoom, setDigitalZoom] = useState(1.0);
  const [sensorBadge, setSensorBadge] = useState("");
  const [pixelatedCss, setPixelatedCss] = useState<"auto" | "pixelated">("auto");

  const { mountRef, threeCtxRef, isReady, resetOrbitView } = useThreeScene({ viewMode });

  const planGeometryInfo = useMemo(
    () => computeFloorplanCenter3D(scene.floorPlan),
    [scene.floorPlan]
  );
  const manualGlobalOffset = useMemo(
    () => normalizeGlobalOffset3D(scene.globalOffset3D),
    [scene.globalOffset3D]
  );
  const worldOffset = useMemo(
    () => computeWorldGroupOffset3D(scene.floorPlan, manualGlobalOffset),
    [scene.floorPlan, manualGlobalOffset]
  );
  const worldOffsetRef = useRef<GlobalOffset3D>(worldOffset);
  worldOffsetRef.current = worldOffset;
  const lastCenteredFloorPlanKeyRef = useRef<string>("");

  const activeCamera: PlacedCamera | null = useMemo(() => {
    if (activeCameraId) {
      const found = scene.cameras.find((c) => c.id === activeCameraId);
      if (found) return found;
    }
    return scene.cameras[0] ?? null;
  }, [scene.cameras, activeCameraId]);

  const activeAnalysis = activeCamera ? analyses[activeCamera.id] ?? null : null;

  // Telemetría DORI / PPM en vivo para los obstáculos dentro del cono horizontal
  const visibleTargetsHud = useMemo(() => {
    if (!activeCamera) return [];
    return scene.objects
      .map((o) => ({
        id: o.id,
        label: o.label,
        ...evaluateTargetTelemetry(activeCamera, o.xMeters, o.yMeters, o.heightM),
      }))
      .filter((t) => t.inHorizontalCone && t.distanceM <= activeCamera.maxReachM * 1.15)
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 3);
  }, [activeCamera, scene.objects]);

  // Reconstrucción del Mundo 3D cuando cambie la escena
  useEffect(() => {
    let cancelled = false;
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    const { worldGroup, cameraMeshesMap } = ctx;
    worldGroup.clear();
    cameraMeshesMap.clear();

    EnvironmentMesh.build({
      scene,
      worldGroup,
      cancelledCheck: () => cancelled,
    });

    GLBObjects.instantiateAll({
      scene,
      worldGroup,
      cameraMeshesMap,
      cancelledCheck: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
    // Reconstruimos mallas solo ante cambios de plano, muros, objetos o cámaras
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.floorPlan, scene.walls, scene.objects, scene.cameras, isReady]);

  // Aplicación reactiva del centrado automático y desfase manual sin reconstruir GLBs
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    ctx.worldGroup.position.set(worldOffset.x, worldOffset.y, worldOffset.z);
  }, [worldOffset.x, worldOffset.y, worldOffset.z, isReady, threeCtxRef]);

  // Reencuadrar OrbitControls automáticamente al origen (0,0,0) al cargar o recalibrar el plano
  const floorPlanKey = `${scene.floorPlan.widthPx}x${scene.floorPlan.heightPx}@${scene.floorPlan.scalePxPerMeter}`;
  useEffect(() => {
    if (!isReady) return;
    if (lastCenteredFloorPlanKeyRef.current === floorPlanKey) return;
    lastCenteredFloorPlanKeyRef.current = floorPlanKey;
    resetOrbitView(planGeometryInfo.planWidthM, planGeometryInfo.planDepthM);
  }, [
    floorPlanKey,
    isReady,
    planGeometryInfo.planWidthM,
    planGeometryInfo.planDepthM,
    resetOrbitView,
  ]);

  // Loop de renderizado y sincronización de cámara / luces
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    SceneLighting.apply({
      scene: ctx.scene,
      ambientLight: ctx.ambientLight,
      dirLight: ctx.dirLight,
      nightIrMode,
      irRangeM: activeCamera?.irRangeM,
    });

    if (viewMode === "pov" && activeCamera) {
      const dec = ResolutionDegradationDecorator.applyToRenderer(
        ctx.renderer,
        activeCamera.megapixels,
        simulateResolution,
        digitalZoom
      );
      setSensorBadge(dec.sensorBadgeText);
      setPixelatedCss(dec.imageRenderingCss);
    } else {
      const dec = ResolutionDegradationDecorator.applyToRenderer(ctx.renderer, 8, false, 1.0);
      setSensorBadge("Vista Global 3D");
      setPixelatedCss(dec.imageRenderingCss);
    }

    ctx.controls.enabled = viewMode === "orbit";

    let rafId = 0;
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (!threeCtxRef.current) return;
      const { renderer, scene: tScene, povCam, orbitCam, controls, cameraMeshesMap } =
        threeCtxRef.current;

      for (const [cid, rig] of cameraMeshesMap.entries()) {
        rig.visible = !(viewMode === "pov" && activeCamera?.id === cid);
      }

      if (viewMode === "pov" && activeCamera) {
        const vfov = activeAnalysis?.vfovDeg ?? 52;
        CameraManager3D.syncPovCameraTransform({
          povCam,
          camera: activeCamera,
          vfovDeg: vfov,
          digitalZoomFactor: digitalZoom,
          worldOffset: worldOffsetRef.current,
        });
        renderer.render(tScene, povCam);
      } else {
        controls.update();
        renderer.render(tScene, orbitCam);
      }
    };
    tick();

    return () => cancelAnimationFrame(rafId);
  }, [
    viewMode,
    activeCamera,
    activeAnalysis,
    simulateResolution,
    nightIrMode,
    digitalZoom,
    isReady,
  ]);

  // Captura masiva de POV 3D para informes PDF y Word
  useImperativeHandle(
    ref,
    () => ({
      captureAllCameraPovs: async () => {
        const ctx = threeCtxRef.current;
        if (!ctx) return {};
        return PovSnapshotCapturer.captureAll({
          ctx,
          cameras: scene.cameras,
          analyses,
          worldOffset: worldOffsetRef.current,
        });
      },
    }),
    [scene.cameras, analyses, threeCtxRef]
  );

  return (
    <div className="relative flex h-full w-full flex-col bg-slate-950">
      <Viewport3DToolbar
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        cameras={scene.cameras}
        activeCameraId={activeCamera?.id ?? null}
        onSelectCamera={onSelectCamera}
        showPovHud={showPovHud}
        onTogglePovHud={() => setShowPovHud((prev) => !prev)}
      />

      {/* Montura WebGL Three.js */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={mountRef}
          style={{ imageRendering: pixelatedCss }}
          className={`h-full w-full ${nightIrMode ? " saturate-50 contrast-125" : ""}`}
        />

        {viewMode === "pov" && showPovHud && (
          <Viewport3DPovOverlay
            activeCamera={activeCamera}
            sensorBadge={sensorBadge}
            visibleTargetsHud={visibleTargetsHud}
            simulateResolution={simulateResolution}
            onToggleSimulateResolution={setSimulateResolution}
            nightIrMode={nightIrMode}
            onToggleNightIrMode={setNightIrMode}
            digitalZoom={digitalZoom}
            onChangeDigitalZoom={setDigitalZoom}
          />
        )}
      </div>

      {/* Controles manuales de desfase global (Entorno 3D Global) */}
      {viewMode === "orbit" && onUpdateGlobalOffset3D && onResetGlobalOffset3D && (
        <GlobalOffsetPanel
          variant="compact"
          offset={manualGlobalOffset}
          onChangeOffset={onUpdateGlobalOffset3D}
          onResetOffset={onResetGlobalOffset3D}
          onCenterOrbitView={() =>
            resetOrbitView(planGeometryInfo.planWidthM, planGeometryInfo.planDepthM)
          }
        />
      )}
    </div>
  );
});
