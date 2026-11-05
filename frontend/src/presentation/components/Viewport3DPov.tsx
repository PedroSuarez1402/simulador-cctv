"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  CameraAnalysisResult,
  PlacedCamera,
  ProjectSceneState,
} from "@/domain/types";
import { evaluateTargetTelemetry } from "@/domain/optics/OpticalStrategy";
import { glbFlyweightCache } from "@/infrastructure/three/GlbFlyweightCache";
import { ResolutionDegradationDecorator } from "@/infrastructure/three/ResolutionDecorator";

export interface Viewport3DPovHandle {
  captureAllCameraPovs: () => Promise<Record<string, string>>;
}

interface Props {
  scene: ProjectSceneState;
  activeCameraId: string | null;
  analyses: Record<string, CameraAnalysisResult>;
  onSelectCamera: (cameraId: string) => void;
}

export const Viewport3DPov = forwardRef<Viewport3DPovHandle, Props>(function Viewport3DPov(
  { scene, activeCameraId, analyses, onSelectCamera },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<"pov" | "orbit">("pov");
  const [simulateResolution, setSimulateResolution] = useState(true);
  const [nightIrMode, setNightIrMode] = useState(false);
  const [digitalZoom, setDigitalZoom] = useState(1.0);
  const [sensorBadge, setSensorBadge] = useState("");
  const [pixelatedCss, setPixelatedCss] = useState<"auto" | "pixelated">("auto");

  const activeCamera: PlacedCamera | null = useMemo(() => {
    if (activeCameraId) {
      const found = scene.cameras.find((c) => c.id === activeCameraId);
      if (found) return found;
    }
    return scene.cameras[0] ?? null;
  }, [scene.cameras, activeCameraId]);

  const activeAnalysis = activeCamera ? analyses[activeCamera.id] ?? null : null;

  // Compute live DORI / PPM telemetry for objects inside active camera's horizontal cone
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

  const threeCtxRef = useRef<{
    renderer: THREE.WebGLRenderer;
    threeScene: THREE.Scene;
    povCam: THREE.PerspectiveCamera;
    orbitCam: THREE.PerspectiveCamera;
    controls: OrbitControls;
    ambientLight: THREE.AmbientLight;
    dirLight: THREE.DirectionalLight;
    worldGroup: THREE.Group;
    cameraMeshesMap: Map<string, THREE.Object3D>;
  } | null>(null);

  // Initialize Three.js WebGL Engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(0x0b1220);
    threeScene.fog = new THREE.FogExp2(0x0b1220, 0.008);

    const w = container.clientWidth || 480;
    const h = container.clientHeight || 300;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const povCam = new THREE.PerspectiveCamera(55, w / Math.max(1, h), 0.12, 300);
    const orbitCam = new THREE.PerspectiveCamera(50, w / Math.max(1, h), 0.2, 400);
    orbitCam.position.set(24, 22, 38);

    const controls = new OrbitControls(orbitCam, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(22, 0, 15);
    controls.update();

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    threeScene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xf8fafc, 1.15);
    dirLight.position.set(30, 42, 24);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    threeScene.add(dirLight);

    const worldGroup = new THREE.Group();
    threeScene.add(worldGroup);

    threeCtxRef.current = {
      renderer,
      threeScene,
      povCam,
      orbitCam,
      controls,
      ambientLight,
      dirLight,
      worldGroup,
      cameraMeshesMap: new Map(),
    };

    const ro = new ResizeObserver(() => {
      if (!threeCtxRef.current || !mountRef.current) return;
      const nw = Math.max(1, mountRef.current.clientWidth);
      const nh = Math.max(1, mountRef.current.clientHeight);
      threeCtxRef.current.renderer.setSize(nw, nh);
      threeCtxRef.current.povCam.aspect = nw / nh;
      threeCtxRef.current.povCam.updateProjectionMatrix();
      threeCtxRef.current.orbitCam.aspect = nw / nh;
      threeCtxRef.current.orbitCam.updateProjectionMatrix();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      threeCtxRef.current = null;
    };
  }, []);

  // Rebuild 3D World (Calibrated Floorplan Texture + Extruded Walls + .glb Objects + .glb Camera Units)
  useEffect(() => {
    let cancelled = false;
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    const { worldGroup, cameraMeshesMap } = ctx;
    worldGroup.clear();
    cameraMeshesMap.clear();

    const scale = scene.floorPlan.scalePxPerMeter || 25;
    const planW = (scene.floorPlan.widthPx || 1200) / scale;
    const planD = (scene.floorPlan.heightPx || 750) / scale;

    // 1. Calibrated Ground Plane
    const groundGeo = new THREE.PlaneGeometry(planW, planD);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.9,
      metalness: 0.05,
    });
    if (scene.floorPlan.dataUrl) {
      const texLoader = new THREE.TextureLoader();
      texLoader.load(scene.floorPlan.dataUrl, (tex) => {
        if (cancelled) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        groundMat.map = tex;
        groundMat.color.setHex(0xffffff);
        groundMat.needsUpdate = true;
      });
    }
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(planW / 2, 0, planD / 2);
    groundMesh.receiveShadow = true;
    worldGroup.add(groundMesh);

    // Subtle surrounding reference grid
    const grid = new THREE.GridHelper(Math.max(planW, planD) * 1.4, 28, 0x334155, 0x1e293b);
    grid.position.set(planW / 2, -0.01, planD / 2);
    worldGroup.add(grid);

    // 2. Architectural Walls ('muro' concrete vs 'vidrio' translucent glass)
    for (const w of scene.walls) {
      const dx = w.x2Meters - w.x1Meters;
      const dz = w.y2Meters - w.y1Meters;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) continue;

      const wallGeo = new THREE.BoxGeometry(length, w.heightM, w.thicknessM || 0.18);
      const wallMat =
        w.wallType === "vidrio"
          ? new THREE.MeshPhysicalMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.34,
              roughness: 0.12,
              metalness: 0.1,
            })
          : new THREE.MeshStandardMaterial({
              color: 0xcbd5e1,
              roughness: 0.78,
              metalness: 0.08,
            });

      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.position.set(
        (w.x1Meters + w.x2Meters) / 2,
        w.heightM / 2,
        (w.y1Meters + w.y2Meters) / 2
      );
      wallMesh.rotation.y = -Math.atan2(dz, dx);
      wallMesh.castShadow = w.wallType !== "vidrio";
      wallMesh.receiveShadow = true;
      worldGroup.add(wallMesh);
    }

    // 3. Optimized .glb 3D Scene Objects via Flyweight Cache
    (async () => {
      for (const obj of scene.objects) {
        const instance = await glbFlyweightCache.instantiateScaled(
          obj.glbUrl,
          obj.widthM,
          obj.heightM,
          obj.depthM
        );
        if (cancelled) return;
        instance.position.set(obj.xMeters, 0, obj.yMeters);
        // Align 2D canvas clockwise rotation with Three.js right-handed Y axis
        instance.rotation.y = -(obj.rotationDeg * Math.PI) / 180;
        worldGroup.add(instance);
      }

      // 4. .glb 3D Camera Housings & Support Poles (visible in Orbit mode and from other cameras)
      for (const cam of scene.cameras) {
        const camRig = new THREE.Group();
        const poleGeo = new THREE.CylinderGeometry(0.035, 0.045, cam.mountHeightM, 10);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(0, cam.mountHeightM / 2, 0);
        camRig.add(pole);

        const housing = await glbFlyweightCache.instantiateScaled(
          "/models/camera_unit.glb",
          0.22,
          0.18,
          0.32
        );
        if (cancelled) return;
        housing.position.set(0, cam.mountHeightM, 0);
        const panRad = (cam.panDeg * Math.PI) / 180;
        const tiltRad = (cam.tiltDeg * Math.PI) / 180;
        const targetPos = new THREE.Vector3(
          cam.xMeters + Math.cos(tiltRad) * Math.cos(panRad) * 5,
          cam.mountHeightM - Math.sin(tiltRad) * 5,
          cam.yMeters + Math.cos(tiltRad) * Math.sin(panRad) * 5
        );
        camRig.position.set(cam.xMeters, 0, cam.yMeters);
        worldGroup.add(camRig);
        housing.lookAt(targetPos);
        camRig.add(housing);
        cameraMeshesMap.set(cam.id, camRig);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [scene]);

  // Configure exact camera POV helper
  const syncPovCameraTransform = (
    povCam: THREE.PerspectiveCamera,
    cam: PlacedCamera,
    vfovDeg: number,
    zoomFactor: number
  ) => {
    const zoomedVfov = Math.max(4, Math.min(135, vfovDeg / Math.max(1, zoomFactor)));
    povCam.fov = zoomedVfov;
    povCam.updateProjectionMatrix();

    const panRad = (cam.panDeg * Math.PI) / 180;
    const tiltRad = (cam.tiltDeg * Math.PI) / 180;
    povCam.position.set(cam.xMeters, cam.mountHeightM, cam.yMeters);
    const lookDist = 12;
    povCam.lookAt(
      cam.xMeters + lookDist * Math.cos(tiltRad) * Math.cos(panRad),
      cam.mountHeightM - lookDist * Math.sin(tiltRad),
      cam.yMeters + lookDist * Math.cos(tiltRad) * Math.sin(panRad)
    );
  };

  // Animation loop + Sensor Resolution Decorator + Night/IR Decorator
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    // Night IR lighting decoration
    if (nightIrMode) {
      ctx.threeScene.background = new THREE.Color(0x05100a);
      ctx.ambientLight.color.setHex(0x86efac);
      ctx.ambientLight.intensity = 0.55;
      ctx.dirLight.color.setHex(0xbbf7d0);
      ctx.dirLight.intensity = 0.7;
    } else {
      ctx.threeScene.background = new THREE.Color(0x0b1220);
      ctx.ambientLight.color.setHex(0xffffff);
      ctx.ambientLight.intensity = 0.88;
      ctx.dirLight.color.setHex(0xf8fafc);
      ctx.dirLight.intensity = 1.15;
    }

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
      const { renderer, threeScene, povCam, orbitCam, controls, cameraMeshesMap } =
        threeCtxRef.current;

      // Hide active camera's own housing only when rendering from its internal lens
      for (const [cid, rig] of cameraMeshesMap.entries()) {
        rig.visible = !(viewMode === "pov" && activeCamera?.id === cid);
      }

      if (viewMode === "pov" && activeCamera) {
        const vfov = activeAnalysis?.vfovDeg ?? 52;
        syncPovCameraTransform(povCam, activeCamera, vfov, digitalZoom);
        renderer.render(threeScene, povCam);
      } else {
        controls.update();
        renderer.render(threeScene, orbitCam);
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
  ]);

  // Expose batch 3D POV snapshot generator for PDF & Word (.docx) Report Export!
  useImperativeHandle(
    ref,
    () => ({
      captureAllCameraPovs: async () => {
        const ctx = threeCtxRef.current;
        if (!ctx) return {};
        const { renderer, threeScene, povCam, cameraMeshesMap } = ctx;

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
          syncPovCameraTransform(povCam, cam, camAnalysis?.vfovDeg ?? 52, 1.0);
          renderer.render(threeScene, povCam);

          if (sctx) {
            sctx.imageSmoothingEnabled = cam.megapixels >= 4;
            sctx.clearRect(0, 0, outW, outH);
            sctx.drawImage(renderer.domElement, 0, 0, outW, outH);

            // Stamp professional engineering HUD bar onto 3D capture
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

        // Restore interactive viewport dimensions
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
      {/* Top 3D Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode("pov")}
            className={`rounded px-2.5 py-1 font-medium transition ${
              viewMode === "pov"
                ? "bg-sky-600 text-white"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            POV Exacto Cámara
          </button>
          <button
            type="button"
            onClick={() => setViewMode("orbit")}
            className={`rounded px-2.5 py-1 font-medium transition ${
              viewMode === "orbit"
                ? "bg-sky-600 text-white"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            Entorno 3D Global
          </button>
        </div>

        {/* Camera switcher dropdown */}
        <div className="flex items-center gap-1.5">
          <select
            value={activeCamera?.id ?? ""}
            onChange={(e) => onSelectCamera(e.target.value)}
            className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-100 outline-none focus:border-sky-500"
          >
            {scene.cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.megapixels}MP)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Three.js WebGL Mount */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={mountRef}
          style={{ imageRendering: pixelatedCss }}
          className={`h-full w-full ${nightIrMode ? " saturate-50 contrast-125" : ""}`}
        />

        {/* POV Telemetry Overlay */}
        {viewMode === "pov" && activeCamera && (
          <>
            <div className="pointer-events-none absolute left-2.5 top-2.5 rounded border border-slate-700/80 bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-200 backdrop-blur">
              <div className="font-semibold text-sky-400">
                {activeCamera.name} · {sensorBadge}
              </div>
              <div className="text-slate-400">
                H: {activeCamera.mountHeightM.toFixed(1)}m · Tilt: {activeCamera.tiltDeg}° · Pan:{" "}
                {activeCamera.panDeg}° · Lente: {activeCamera.focalLengthMm}mm
              </div>
            </div>

            {visibleTargetsHud.length > 0 && (
              <div className="pointer-events-none absolute bottom-10 left-2.5 flex flex-col gap-1">
                {visibleTargetsHud.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2 rounded border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[10.5px] text-slate-200"
                  >
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: t.doriColor }}
                    />
                    <span className="font-medium">{t.label}:</span>
                    <span>{t.distanceM}m</span>
                    <span className="font-bold text-white">{t.ppm} PPM</span>
                    <span className="text-slate-300">({t.doriLabel.split(" ")[0]})</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Bottom POV Sensor Controls (MP Degradation, Digital Zoom, Night IR) */}
        {viewMode === "pov" && (
          <div className="absolute bottom-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={simulateResolution}
                onChange={(e) => setSimulateResolution(e.target.checked)}
                className="accent-sky-500"
              />
              <span>Degradación real MP</span>
            </label>

            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={nightIrMode}
                onChange={(e) => setNightIrMode(e.target.checked)}
                className="accent-emerald-500"
              />
              <span>Modo IR Nocturno</span>
            </label>

            <div className="flex items-center gap-1.5">
              <span>Zoom Dig: {digitalZoom.toFixed(1)}x</span>
              <input
                type="range"
                min={1}
                max={4}
                step={0.5}
                value={digitalZoom}
                onChange={(e) => setDigitalZoom(parseFloat(e.target.value))}
                className="w-16 accent-sky-500"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
