"use client";

/**
 * Capa de Presentación - Catálogo: Object3DPreviewCanvas
 * Responsabilidad Única (SRP): Renderizar una vista previa interactiva en Three.js WebGL
 * para cualquier archivo .glb del catálogo global, mostrando su malla 3D escalada a
 * (widthM, depthM, heightM) sobre una grilla métrica de referencia, con giro automático
 * o navegación libre mediante OrbitControls.
 */
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RotateCcw } from "lucide-react";
import {
  computeFittedMeshMetrics,
  FittedMeshMetrics,
  glbFlyweightCache,
} from "@/infrastructure/three/GlbFlyweightCache";
import { Button } from "@/presentation/components/ui";

interface Props {
  glbUrl: string;
  widthM: number;
  depthM: number;
  heightM: number;
  accentHex?: string;
  className?: string;
}

export const Object3DPreviewCanvas: React.FC<Props> = ({
  glbUrl,
  widthM,
  depthM,
  heightM,
  accentHex = "#005BAA",
  className = "min-h-[280px]",
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fittedMetrics, setFittedMetrics] = useState<FittedMeshMetrics | null>(null);
  const [freeCamera, setFreeCamera] = useState(false);

  const freeCameraRef = useRef(false);
  const controlsRef = useRef<OrbitControls | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    freeCameraRef.current = freeCamera;
    const controls = controlsRef.current;
    if (!controls) return;
    controls.enabled = freeCamera;
    if (!freeCamera) {
      resetViewRef.current?.();
    }
    controls.update();
  }, [freeCamera]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    const width = el.clientWidth || 320;
    const height = el.clientHeight || 280;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const maxExtent = Math.max(1.2, widthM, depthM, heightM);
    const camera = new THREE.PerspectiveCamera(
      42,
      width / Math.max(1, height),
      0.05,
      Math.max(100, maxExtent * 20)
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.minDistance = Math.max(0.25, maxExtent * 0.25);
    controls.maxDistance = Math.max(25, maxExtent * 8);
    controls.enabled = freeCameraRef.current;

    const applyDefaultCamera = () => {
      camera.position.set(maxExtent * 1.35, maxExtent * 1.05, maxExtent * 1.45);
      controls.target.set(0, heightM * 0.45, 0);
      controls.update();
    };
    applyDefaultCamera();

    const ambient = new THREE.AmbientLight(0xffffff, 0.95);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xf8fafc, 1.25);
    dirLight.position.set(4, 7, 5);
    scene.add(dirLight);

    const grid = new THREE.GridHelper(
      Math.max(4, Math.ceil(maxExtent * 2.5)),
      Math.max(4, Math.ceil(maxExtent * 2.5)),
      new THREE.Color(accentHex),
      0x334155
    );
    scene.add(grid);

    const holder = new THREE.Group();
    scene.add(holder);

    controlsRef.current = controls;
    resetViewRef.current = () => {
      holder.rotation.y = 0;
      applyDefaultCamera();
    };

    // Caja alámbrica de Bounding Box métrica real
    const boxGeom = new THREE.BoxGeometry(widthM, heightM, depthM);
    const edges = new THREE.EdgesGeometry(boxGeom);
    const wireMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.45,
    });
    const wire = new THREE.LineSegments(edges, wireMat);
    wire.position.y = heightM / 2;
    holder.add(wire);

    if (glbUrl) {
      Promise.all([
        glbFlyweightCache.loadPrototype(glbUrl),
        glbFlyweightCache.instantiateScaled(glbUrl, widthM, heightM, depthM),
      ])
        .then(([proto, instance]) => {
          if (cancelled) return;
          holder.add(instance);
          setFittedMetrics(
            computeFittedMeshMetrics(proto.rawSize, widthM, heightM, depthM)
          );
        })
        .catch(() => {
          if (!cancelled) setFittedMetrics(null);
        });
    } else {
      setFittedMetrics(null);
    }

    const resizeObserver = new ResizeObserver(() => {
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      if (nw <= 0 || nh <= 0) return;
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    });
    resizeObserver.observe(el);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (freeCameraRef.current) {
        controls.update();
      } else {
        holder.rotation.y += 0.008;
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      controlsRef.current = null;
      resetViewRef.current = null;
      boxGeom.dispose();
      edges.dispose();
      wireMat.dispose();
      renderer.dispose();
    };
  }, [glbUrl, widthM, depthM, heightM, accentHex]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-inner ${className}`}
    >
      <div
        ref={containerRef}
        className={`absolute inset-0 ${
          freeCamera ? "cursor-grab active:cursor-grabbing" : "cursor-default"
        }`}
      />

      {/* Controles superiores: alternar giro automático vs cámara libre (OrbitControls) */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-2">
        <label className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-xs backdrop-blur-xs">
          <input
            type="checkbox"
            checked={freeCamera}
            onChange={(e) => setFreeCamera(e.target.checked)}
            className="h-3.5 w-3.5 cursor-pointer rounded accent-[#005BAA]"
          />
          <span>Cámara libre (mover / zoom)</span>
        </label>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {freeCamera ? (
            <>
              <span className="hidden sm:inline-block rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] text-slate-200 backdrop-blur-xs">
                Arrastra: rotar · Rueda: zoom · Clic der.: mover
              </span>
              <Button
                variant="inverse"
                size="xs"
                onClick={() => resetViewRef.current?.()}
                icon={<RotateCcw className="h-3 w-3" />}
                title="Restablecer encuadre inicial"
              >
                Centrar
              </Button>
            </>
          ) : (
            <span className="rounded-md bg-slate-900/75 px-2 py-0.5 text-[10px] font-medium text-slate-300 backdrop-blur-xs">
              Giro automático
            </span>
          )}
        </div>
      </div>

      {/* Telemetría inferior: Bounding Box y ajuste 1:1 */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center justify-between gap-1.5">
        <div className="rounded-md bg-slate-900/80 px-2 py-0.5 font-mono text-[10.5px] text-slate-200 backdrop-blur-xs">
          BBox: {widthM.toFixed(2)}m (Ancho) × {depthM.toFixed(2)}m (Largo) ×{" "}
          {heightM.toFixed(2)}m (Alto)
        </div>
        {fittedMetrics && (
          <div className="rounded-md bg-emerald-600/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-white backdrop-blur-xs">
            Ajuste exacto: {fittedMetrics.renderedWidthM.toFixed(2)}m ×{" "}
            {fittedMetrics.renderedDepthM.toFixed(2)}m ×{" "}
            {fittedMetrics.renderedHeightM.toFixed(2)}m (Escala real 1:1)
          </div>
        )}
      </div>
    </div>
  );
};
