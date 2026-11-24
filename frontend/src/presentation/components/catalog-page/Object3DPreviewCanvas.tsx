"use client";

/**
 * Capa de Presentación - Catálogo: Object3DPreviewCanvas
 * Responsabilidad Única (SRP): Renderizar una vista previa interactiva en Three.js WebGL
 * para cualquier archivo .glb del catálogo global, mostrando su malla 3D escalada a
 * (widthM, depthM, heightM) sobre una grilla métrica de referencia.
 */
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  computeFittedMeshMetrics,
  FittedMeshMetrics,
  glbFlyweightCache,
} from "@/infrastructure/three/GlbFlyweightCache";

interface Props {
  glbUrl: string;
  widthM: number;
  depthM: number;
  heightM: number;
  accentHex?: string;
}

export const Object3DPreviewCanvas: React.FC<Props> = ({
  glbUrl,
  widthM,
  depthM,
  heightM,
  accentHex = "#005BAA",
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fittedMetrics, setFittedMetrics] = useState<FittedMeshMetrics | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    const width = el.clientWidth || 320;
    const height = el.clientHeight || 200;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const maxExtent = Math.max(1.2, widthM, depthM, heightM);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 100);
    camera.position.set(maxExtent * 1.35, maxExtent * 1.05, maxExtent * 1.45);
    camera.lookAt(0, heightM * 0.42, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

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

    // Caja alámbrica de Bounding Box métrica real
    const boxGeom = new THREE.BoxGeometry(widthM, heightM, depthM);
    const edges = new THREE.EdgesGeometry(boxGeom);
    const wire = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({
        color: new THREE.Color(accentHex),
        transparent: true,
        opacity: 0.45,
      })
    );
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
    }

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      holder.rotation.y += 0.008;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      boxGeom.dispose();
      edges.dispose();
      renderer.dispose();
    };
  }, [glbUrl, widthM, depthM, heightM, accentHex]);

  return (
    <div className="relative h-48 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-inner">
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="rounded-md bg-slate-900/80 px-2 py-0.5 font-mono text-[10.5px] text-slate-200 backdrop-blur-xs">
          BBox: {widthM.toFixed(2)}m (Ancho) × {depthM.toFixed(2)}m (Largo) ×{" "}
          {heightM.toFixed(2)}m (Alto)
        </div>
        {fittedMetrics?.limitingAxis && (
          <div className="rounded-md bg-amber-500/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-950 backdrop-blur-xs">
            Malla: {fittedMetrics.renderedWidthM}×{fittedMetrics.renderedDepthM}×
            {fittedMetrics.renderedHeightM}m (Limitado por{" "}
            {fittedMetrics.limitingAxis === "width"
              ? "Ancho X"
              : fittedMetrics.limitingAxis === "depth"
                ? "Largo Z"
                : "Altura Y"}
            )
          </div>
        )}
      </div>
    </div>
  );
};
