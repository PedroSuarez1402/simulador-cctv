"use client";

/**
 * Capa de Presentación: Visor 3D en Tiempo Real (Three.js WebGL).
 * Responsabilidad Única (SRP): Orquestar el ciclo de vida del renderizador Three.js,
 * aplicando el encuadre óptico POV según la categoría física (`fisheye` circular hemisférico,
 * `multisensor` panorámico 32:9 o proyección rectilínea W/H) y delegando entorno, mallas,
 * iluminación, capturas y HUD a los subcomponentes de 3d-workspace/.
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
  CameraCatalogItem,
  GlobalOffset3D,
  PlacedCamera,
  ProjectSceneState,
} from "@/domain/types";
import {
  computeFloorplanCenter3D,
  computeWorldGroupOffset3D,
  normalizeGlobalOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import { resolvePlacedCameraSpecs } from "@/domain/optics/CameraMetadataResolver";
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
  catalog?: CameraCatalogItem[];
  activeCameraId: string | null;
  analyses: Record<string, CameraAnalysisResult>;
  onSelectCamera: (cameraId: string) => void;
  onUpdateGlobalOffset3D?: (patch: Partial<GlobalOffset3D>) => void;
  onResetGlobalOffset3D?: () => void;
}

export const Viewport3DPov = forwardRef<Viewport3DPovHandle, Props>(function Viewport3DPov(
  {
    scene,
    catalog,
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

  const activeSpecs = useMemo(
    () => (activeCamera ? resolvePlacedCameraSpecs(activeCamera, catalog) : null),
    [activeCamera, catalog]
  );

  const activeAnalysis = activeCamera ? analyses[activeCamera.id] ?? null : null;

  const visibleTargetsHud = useMemo(() => {
    if (!activeCamera) return [];
    return scene.objects
      .map((o) => ({
        id: o.id,
        label: o.label,
        ...evaluateTargetTelemetry(activeCamera, o.xMeters, o.yMeters, o.heightM, catalog),
      }))
      .filter((t) => t.inHorizontalCone && t.distanceM <= activeCamera.maxReachM * 1.15)
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 3);
  }, [activeCamera, scene.objects, catalog]);

  // Reconstrucción del Mundo 3D cuando cambien plano, muros, objetos, cámaras o catálogo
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
      catalog,
      worldGroup,
      cameraMeshesMap,
      cancelledCheck: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.floorPlan, scene.walls, scene.objects, scene.cameras, catalog, isReady]);

  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    ctx.worldGroup.position.set(worldOffset.x, worldOffset.y, worldOffset.z);
  }, [worldOffset.x, worldOffset.y, worldOffset.z, isReady, threeCtxRef]);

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

  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    SceneLighting.apply({
      scene: ctx.scene,
      ambientLight: ctx.ambientLight,
      dirLight: ctx.dirLight,
      nightIrMode,
      irRangeM: activeSpecs?.irRangeM ?? activeCamera?.irRangeM,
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
          category: activeSpecs?.category,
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
    activeSpecs,
    activeAnalysis,
    simulateResolution,
    nightIrMode,
    digitalZoom,
    isReady,
    threeCtxRef,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      captureAllCameraPovs: async () => {
        const ctx = threeCtxRef.current;
        if (!ctx) return {};
        return PovSnapshotCapturer.captureAll({
          ctx,
          cameras: scene.cameras,
          catalog,
          analyses,
          worldOffset: worldOffsetRef.current,
        });
      },
    }),
    [scene.cameras, catalog, analyses, threeCtxRef]
  );

  const isFisheyePov = viewMode === "pov" && activeSpecs?.category === "fisheye";
  const isMultisensorPov = viewMode === "pov" && activeSpecs?.category === "multisensor";
  const rectilinearAr = Math.max(0.5, Math.min(3.0, activeSpecs?.aspectRatio ?? 16 / 9));

  const frameStyle: React.CSSProperties =
    viewMode === "orbit"
      ? { width: "100%", height: "100%", imageRendering: pixelatedCss }
      : isFisheyePov
        ? {
            width: "min(92cqw, 92cqh)",
            height: "min(92cqw, 92cqh)",
            imageRendering: pixelatedCss,
          }
        : isMultisensorPov
          ? {
              width: "min(98cqw, calc(98cqh * 3.5556))",
              height: "min(98cqh, calc(98cqw / 3.5556))",
              imageRendering: pixelatedCss,
            }
          : {
              width: `min(100cqw, calc(100cqh * ${rectilinearAr.toFixed(4)}))`,
              height: `min(100cqh, calc(100cqw / ${rectilinearAr.toFixed(4)}))`,
              imageRendering: pixelatedCss,
            };

  return (
    <div className="relative flex h-full w-full flex-col bg-slate-950">
      <Viewport3DToolbar
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        cameras={scene.cameras}
        catalog={catalog}
        activeCameraId={activeCamera?.id ?? null}
        onSelectCamera={onSelectCamera}
        showPovHud={showPovHud}
        onTogglePovHud={() => setShowPovHud((prev) => !prev)}
      />

      {/* Escenario WebGL con encuadre óptico adaptable por categoría */}
      <div
        style={{ containerType: "size" }}
        className="relative flex flex-1 items-center justify-center overflow-hidden bg-slate-950"
      >
        <div
          className={`relative flex items-center justify-center ${
            isFisheyePov
              ? "overflow-hidden rounded-full ring-2 ring-sky-400/50 shadow-[0_0_45px_rgba(0,0,0,0.9)]"
              : isMultisensorPov
                ? "overflow-hidden rounded-md border-y border-sky-400/40 shadow-2xl"
                : "overflow-hidden"
          }`}
          style={frameStyle}
        >
          <div
            ref={mountRef}
            className={`h-full w-full ${nightIrMode ? "saturate-50 contrast-125" : ""}`}
          />

          {/* Viñeta hemisférica ojo de pez */}
          {isFisheyePov && (
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(0,0,0,0) 56%, rgba(2,6,23,0.42) 82%, rgba(2,6,23,0.88) 100%)",
              }}
            />
          )}

          {/* Guías sutiles de cosido óptico para cámara panorámica Multisensor */}
          {isMultisensorPov && (
            <div className="pointer-events-none absolute inset-0 flex justify-evenly">
              <span className="h-full w-px bg-sky-300/18" />
              <span className="h-full w-px bg-sky-300/18" />
              <span className="h-full w-px bg-sky-300/18" />
            </div>
          )}
        </div>

        {viewMode === "pov" && showPovHud && (
          <Viewport3DPovOverlay
            activeCamera={activeCamera}
            activeSpecs={activeSpecs}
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
