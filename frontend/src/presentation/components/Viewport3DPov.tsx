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
  SceneObjectCatalogItem,
} from "@/domain/types";
import {
  computeFloorplanCenter3D,
  computeWorldGroupOffset3D,
  normalizeGlobalOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import { resolvePlacedCameraSpecs } from "@/domain/optics/CameraMetadataResolver";
import { ResolutionDegradationDecorator } from "@/infrastructure/three/ResolutionDecorator";
import { useThreeScene } from "@/presentation/hooks/useThreeScene";
import { GlobalOffsetPanel } from "./workspace-layout/GlobalOffsetPanel";
import { SceneLighting } from "./3d-workspace/SceneLighting";
import { CameraManager3D } from "./3d-workspace/CameraManager3D";
import { EnvironmentMesh } from "./3d-workspace/EnvironmentMesh";
import { GLBObjects } from "./3d-workspace/GLBObjects";
import { PovSnapshotCapturer } from "./3d-workspace/PovSnapshotCapturer";
import {
  buildVisibleTargetsHud,
  computeViewportFrameStyle,
} from "./3d-workspace/Viewport3DFrameHelper";
import {
  Viewport3DControlsBar,
  Viewport3DOpticalStage,
  Viewport3DTargetsPanel,
  Viewport3DTelemetryBar,
  Viewport3DToolbar,
} from "./3d-workspace/Viewport3DHud";

export interface Viewport3DPovHandle {
  captureAllCameraPovs: () => Promise<Record<string, string>>;
}

interface Props {
  scene: ProjectSceneState;
  catalog?: CameraCatalogItem[];
  objectsCatalog?: SceneObjectCatalogItem[];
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
    objectsCatalog,
    activeCameraId,
    analyses,
    onSelectCamera,
    onUpdateGlobalOffset3D,
    onResetGlobalOffset3D,
  },
  ref
) {
  const [viewMode, setViewMode] = useState<"pov" | "orbit">("pov");
  const [targetsExpanded, setTargetsExpanded] = useState(false);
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

  const visibleTargetsHud = useMemo(
    () =>
      buildVisibleTargetsHud(
        activeCamera,
        scene.objects,
        scene.walls,
        catalog,
        objectsCatalog
      ),
    [activeCamera, scene.objects, scene.walls, catalog, objectsCatalog]
  );

  // 1. Reconstrucción del entorno (plano y muros) sin tocar cámaras ni modelos .glb
  useEffect(() => {
    let cancelled = false;
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    EnvironmentMesh.build({
      scene,
      worldGroup: ctx.worldGroup,
      targetGroup: ctx.environmentGroup,
      cancelledCheck: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.floorPlan, scene.walls, isReady]);

  // 2. Sincronización de carcasas low-poly de cámaras
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    GLBObjects.syncCameras({
      cameras: scene.cameras,
      catalog,
      camerasGroup: ctx.camerasGroup,
      cameraMeshesMap: ctx.cameraMeshesMap,
    });
  }, [scene.cameras, catalog, isReady, threeCtxRef]);

  // 3. Sincronización incremental de objetos 3D .glb (posiciones O(1), cargas en paralelo)
  useEffect(() => {
    let cancelled = false;
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    void GLBObjects.syncSceneObjects({
      objects: scene.objects,
      objectsGroup: ctx.objectsGroup,
      objectMeshesMap: ctx.objectMeshesMap,
      cancelledCheck: () => cancelled,
    });

    return () => {
      cancelled = true;
    };
  }, [scene.objects, isReady, threeCtxRef]);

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
  const frameStyle = computeViewportFrameStyle(viewMode, activeSpecs, pixelatedCss);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-950">
      <Viewport3DToolbar
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        cameras={scene.cameras}
        catalog={catalog}
        activeCameraId={activeCamera?.id ?? null}
        onSelectCamera={onSelectCamera}
      />

      {viewMode === "pov" && activeCamera && activeSpecs && (
        <Viewport3DTelemetryBar
          activeCamera={activeCamera}
          activeSpecs={activeSpecs}
          sensorBadge={sensorBadge}
        />
      )}

      {/* Escenario WebGL 100% despejado con encuadre óptico adaptable por categoría */}
      <Viewport3DOpticalStage
        mountRef={mountRef}
        isFisheyePov={isFisheyePov}
        isMultisensorPov={isMultisensorPov}
        nightIrMode={nightIrMode}
        frameStyle={frameStyle}
      />

      {viewMode === "pov" && activeCamera && (
        <Viewport3DTargetsPanel
          visibleTargetsHud={visibleTargetsHud}
          expanded={targetsExpanded}
          onToggleExpanded={() => setTargetsExpanded((prev) => !prev)}
        />
      )}

      {viewMode === "pov" && (
        <Viewport3DControlsBar
          simulateResolution={simulateResolution}
          onToggleSimulateResolution={setSimulateResolution}
          nightIrMode={nightIrMode}
          onToggleNightIrMode={setNightIrMode}
          digitalZoom={digitalZoom}
          onChangeDigitalZoom={setDigitalZoom}
        />
      )}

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
