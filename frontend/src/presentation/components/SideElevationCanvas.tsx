"use client";

/**
 * Capa de Presentación: Vista de Elevación Lateral del Frustum de Cámara.
 * Orquesta los subcomponentes CameraFrustum y BlindSpotIndicator para el perfil vertical y punto ciego.
 */
import React, { useEffect, useRef } from "react";
import {
  CameraAnalysisResult,
  PlacedCamera,
  PlacedSceneObject,
} from "@/domain/types";
import { CameraFrustum } from "./side-elevation/CameraFrustum";
import { BlindSpotIndicator } from "./side-elevation/BlindSpotIndicator";

interface Props {
  camera: PlacedCamera | null;
  analysis: CameraAnalysisResult | null;
  objects: PlacedSceneObject[];
}

export function SideElevationCanvas({ camera, analysis, objects }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio || 1;
    const cw = parent.clientWidth || 420;
    const ch = parent.clientHeight || 170;
    canvas.width = Math.floor(cw * dpr);
    canvas.height = Math.floor(ch * dpr);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, cw, ch);

    if (!camera || !analysis) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "12px sans-serif";
      ctx.fillText(
        "Selecciona una cámara para inspeccionar su perfil vertical y punto ciego.",
        16,
        ch / 2
      );
      return;
    }

    const padL = 36;
    const padR = 18;
    const groundY = ch - 26;
    const maxDist = Math.max(8, camera.maxReachM * 1.08);
    const maxElev = Math.max(4.5, camera.mountHeightM + 1.4);

    const mx = (distM: number) => padL + (distM / maxDist) * (cw - padL - padR);
    const my = (heightM: number) => groundY - (heightM / maxElev) * (groundY - 20);

    // Cuadrícula sutil de elevación y distancia métrica
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    const stepM = maxDist > 35 ? 10 : 5;
    for (let d = 0; d <= maxDist; d += stepM) {
      const x = mx(d);
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x, groundY);
      ctx.stroke();
      ctx.fillStyle = "#64748b";
      ctx.font = "10px sans-serif";
      ctx.fillText(`${d}m`, x - 7, groundY + 14);
    }

    // Línea de suelo
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL - 8, groundY);
    ctx.lineTo(cw - padR, groundY);
    ctx.stroke();

    const camX = mx(0);
    const camY = my(camera.mountHeightM);
    const farX = mx(camera.maxReachM);

    // 1. Renderizado del cono de visión y poste
    CameraFrustum.draw({
      ctx,
      camera,
      analysis,
      camX,
      camY,
      farX,
      groundY,
      cw,
      padL,
      padR,
      my,
    });

    // 2. Renderizado del punto ciego basal y siluetas
    BlindSpotIndicator.draw({
      ctx,
      camera,
      analysis,
      objects,
      camX,
      groundY,
      cw,
      padL,
      padR,
      maxDist,
      mx,
      my,
    });

    // Texto de encabezado informativo
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(
      `Perfil de Elevación Lateral — H: ${camera.mountHeightM.toFixed(1)}m | Tilt: ${camera.tiltDeg}° | VFOV: ${analysis.vfovDeg.toFixed(1)}°`,
      padL + 6,
      16
    );
  }, [camera, analysis, objects]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-50 border-t border-slate-200">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
