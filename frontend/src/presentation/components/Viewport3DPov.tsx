"use client";

/**
 * Capa de Presentación: Visor 3D en Tiempo Real (Three.js WebGL).
 * Orquesta los subcomponentes modulares de 3d-workspace y la degradación óptica por sensor.
 */
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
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
import { Button, Select } from "@/presentation/components/ui";
import { GlobalOffsetPanel } from "./workspace-layout/GlobalOffsetPanel";
import { SceneLighting } from "./3d-workspace/SceneLighting";
import { CameraManager3D } from "./3d-workspace/CameraManager3D";
import { EnvironmentMesh } from "./3d-workspace/EnvironmentMesh";
import { GLBObjects } from "./3d-workspace/GLBObjects";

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

    // 1. Entorno 3D (suelo calibrado y muros extruidos)
    EnvironmentMesh.build({
      scene,
      worldGroup,
      cancelledCheck: () => cancelled,
    });

    // 2. Instanciación de modelos .glb (objetos de escena y cámaras)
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

    // Aplicar iluminación según modo nocturno IR
    SceneLighting.apply({
      scene: ctx.scene,
      ambientLight: ctx.ambientLight,
      dirLight: ctx.dirLight,
      nightIrMode,
    });

    // Aplicar degradación según megapíxeles del sensor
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

      // Ocultar carcasa de la cámara activa cuando se visualiza desde su propio lente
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
        const { renderer, scene: tScene, povCam, cameraMeshesMap } = ctx;

        const prevSize = new THREE.Vector2();
        renderer.getSize(prevSize);
        const prevAspect = povCam.aspect;

        const outMap: Record<string, string> = {};
        const outW = 960;
        const outH = 540;

        const stampCanvas = document.createElement("canvas");
        stampCanvas.width = outW;
        stampCanvas.height = outH;
        const sctx = stampCanvas.getContext("2d");

        povCam.aspect = outW / outH;
        renderer.setSize(outW, outH, false);

        for (const cam of scene.cameras) {
          for (const [cid, rig] of cameraMeshesMap.entries()) {
            rig.visible = cid !== cam.id;
          }
          const camAnalysis = analyses[cam.id];
          ResolutionDegradationDecorator.applyToRenderer(
            renderer,
            cam.megapixels,
            true,
            1.0
          );
          CameraManager3D.syncPovCameraTransform({
            povCam,
            camera: cam,
            vfovDeg: camAnalysis?.vfovDeg ?? 52,
            digitalZoomFactor: 1.0,
            worldOffset: worldOffsetRef.current,
          });
          renderer.render(tScene, povCam);

          if (sctx) {
            sctx.imageSmoothingEnabled = cam.megapixels >= 4;
            sctx.clearRect(0, 0, outW, outH);
            sctx.drawImage(renderer.domElement, 0, 0, outW, outH);

            // Estampa del membrete de ingeniería
            sctx.fillStyle = "rgba(15, 23, 42, 0.82)";
            sctx.fillRect(0, 0, outW, 36);
            sctx.fillStyle = "#38bdf8";
            sctx.font = "bold 14px sans-serif";
            sctx.fillText(
              `${cam.name} — ${cam.brand} ${cam.model} (${cam.megapixels} MP | ${cam.focalLengthMm} mm)`,
              14,
              23
            );
            sctx.fillStyle = "#e2e8f0";
            sctx.font = "12px sans-serif";
            sctx.fillText(
              `Altura: ${cam.mountHeightM.toFixed(1)}m | Tilt: ${cam.tiltDeg}° | HFOV: ${(camAnalysis?.hfovDeg ?? 0).toFixed(1)}° | Ciego: ${(camAnalysis?.deadZoneM ?? 0).toFixed(2)}m`,
              outW - 430,
              23
            );

            outMap[cam.id] = stampCanvas.toDataURL("image/png");
          } else {
            outMap[cam.id] = renderer.domElement.toDataURL("image/png");
          }
        }

        // Restaurar dimensiones previas
        povCam.aspect = prevAspect;
        povCam.updateProjectionMatrix();
        renderer.setSize(prevSize.x, prevSize.y, false);
        return outMap;
      },
    }),
    [scene.cameras, analyses]
  );

  return (
    <div className="relative flex h-full w-full flex-col bg-slate-950">
      {/* Barra superior de control 3D */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-2xs">
        <div className="flex items-center gap-1.5">
          <Button
            variant={viewMode === "pov" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setViewMode("pov")}
          >
            POV Exacto Cámara
          </Button>
          <Button
            variant={viewMode === "orbit" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setViewMode("orbit")}
          >
            Entorno 3D Global
          </Button>
        </div>

        {/* Selector de cámara activa */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500">Cámara POV:</span>
          <Select
            value={activeCamera?.id ?? ""}
            onChange={(e) => onSelectCamera(e.target.value)}
            selectSize="sm"
            fullWidth={false}
            className="font-semibold"
            options={scene.cameras.map((c) => ({
              value: c.id,
              label: `${c.name} (${c.megapixels}MP)`,
            }))}
          />
        </div>
      </div>

      {/* Montura WebGL Three.js */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={mountRef}
          style={{ imageRendering: pixelatedCss }}
          className={`h-full w-full ${nightIrMode ? " saturate-50 contrast-125" : ""}`}
        />

        {/* Superposición de telemetría POV */}
        {viewMode === "pov" && activeCamera && (
          <>
            <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-slate-200/90 bg-white/90 backdrop-blur-xs px-3 py-1.5 text-[11px] text-slate-700 shadow-md">
              <div className="font-bold text-[#005BAA]">
                {activeCamera.name} · {sensorBadge}
              </div>
              <div className="text-slate-500 mt-0.5 text-[10.5px]">
                H: {activeCamera.mountHeightM.toFixed(1)}m · Tilt: {activeCamera.tiltDeg}° · Pan:{" "}
                {activeCamera.panDeg}° · Lente: {activeCamera.focalLengthMm}mm
              </div>
            </div>

            {visibleTargetsHud.length > 0 && (
              <div className="pointer-events-none absolute bottom-12 left-3 flex flex-col gap-1">
                {visibleTargetsHud.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white/95 backdrop-blur-xs px-2.5 py-1 text-[10.5px] text-slate-700 shadow-sm"
                  >
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: t.doriColor }}
                    />
                    <span className="font-semibold text-slate-800">{t.label}:</span>
                    <span>{t.distanceM}m</span>
                    <span className="font-bold text-slate-900">{t.ppm} PPM</span>
                    <span className="text-slate-500 font-medium">({t.doriLabel.split(" ")[0]})</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Controles de sensor y zoom inferior */}
        {viewMode === "pov" && (
          <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-xs px-3 py-1.5 text-[11px] text-slate-700 shadow-md">
            <label className="flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={simulateResolution}
                onChange={(e) => setSimulateResolution(e.target.checked)}
                className="accent-[#005BAA] rounded"
              />
              <span>Degradación real MP</span>
            </label>

            <label className="flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={nightIrMode}
                onChange={(e) => setNightIrMode(e.target.checked)}
                className="accent-emerald-600 rounded"
              />
              <span>Modo IR Nocturno</span>
            </label>

            <div className="flex items-center gap-1.5 font-medium">
              <span>Zoom Dig: {digitalZoom.toFixed(1)}x</span>
              <input
                type="range"
                min={1}
                max={4}
                step={0.5}
                value={digitalZoom}
                onChange={(e) => setDigitalZoom(parseFloat(e.target.value))}
                className="w-16 accent-[#005BAA]"
              />
            </div>
          </div>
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
