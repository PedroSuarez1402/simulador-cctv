"use client";

import React, { useEffect, useRef } from "react";
import {
  CameraAnalysisResult,
  PlacedCamera,
  PlacedSceneObject,
} from "@/domain/types";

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

    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, cw, ch);

    if (!camera || !analysis) {
      ctx.fillStyle = "#64748b";
      ctx.font = "12px sans-serif";
      ctx.fillText("Selecciona una cámara para inspeccionar su perfil vertical y punto ciego.", 16, ch / 2);
      return;
    }

    const padL = 36;
    const padR = 18;
    const groundY = ch - 26;
    const maxDist = Math.max(8, camera.maxReachM * 1.08);
    const maxElev = Math.max(4.5, camera.mountHeightM + 1.4);

    const mx = (distM: number) => padL + (distM / maxDist) * (cw - padL - padR);
    const my = (heightM: number) => groundY - (heightM / maxElev) * (groundY - 20);

    // Subtle elevation grid
    ctx.strokeStyle = "#1e293b";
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

    // Ground line
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL - 8, groundY);
    ctx.lineTo(cw - padR, groundY);
    ctx.stroke();

    // Vertical FOV Cone rays from (0, mountHeightM)
    const camX = mx(0);
    const camY = my(camera.mountHeightM);
    const tiltRad = (camera.tiltDeg * Math.PI) / 180;
    const vfovHalf = ((analysis.vfovDeg * Math.PI) / 180) * 0.5;
    const alphaLow = tiltRad + vfovHalf;
    const alphaHigh = tiltRad - vfovHalf;

    const farX = mx(camera.maxReachM);
    const yAtReachUpper = camera.mountHeightM - camera.maxReachM * Math.tan(alphaHigh);
    const yAtReachLower = camera.mountHeightM - camera.maxReachM * Math.tan(alphaLow);

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, 8, cw - padL - padR, groundY - 8);
    ctx.clip();

    // Fill vertical cone
    ctx.beginPath();
    ctx.moveTo(camX, camY);
    ctx.lineTo(farX, my(yAtReachUpper));
    ctx.lineTo(farX, my(yAtReachLower));
    ctx.closePath();
    ctx.fillStyle = "rgba(14, 165, 233, 0.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Optical center axis
    const yAxisFar = camera.mountHeightM - camera.maxReachM * Math.tan(tiltRad);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(camX, camY);
    ctx.lineTo(farX, my(yAxisFar));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Highlight Basal Blind Spot (Punto Ciego) on ground
    if (analysis.deadZoneM > 0.05) {
      const dzX = mx(analysis.deadZoneM);
      ctx.fillStyle = "rgba(239, 68, 68, 0.30)";
      ctx.fillRect(camX, groundY - 7, Math.max(2, dzX - camX), 7);
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(camX, groundY);
      ctx.lineTo(dzX, groundY);
      ctx.stroke();

      ctx.fillStyle = "#fca5a5";
      ctx.font = "bold 10px sans-serif";
      ctx.fillText(`Ciego: ${analysis.deadZoneM.toFixed(2)} m`, camX + 6, groundY - 10);
    }

    // Draw DORI tick marks along ground
    for (const band of analysis.doriBands) {
      if (band.endM <= analysis.deadZoneM) continue;
      const bx = mx(band.endM);
      ctx.strokeStyle = band.colorHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, groundY - 5);
      ctx.lineTo(bx, groundY + 4);
      ctx.stroke();
    }

    // Draw silhouettes of objects inside horizontal cone
    const panRad = (camera.panDeg * Math.PI) / 180;
    const hfovHalf = ((analysis.hfovDeg * Math.PI) / 180) * 0.5;
    for (const o of objects) {
      const dx = o.xMeters - camera.xMeters;
      const dy = o.yMeters - camera.yMeters;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist || dist < 0.2) continue;
      const ang = Math.atan2(dy, dx);
      const dAng = Math.abs(Math.atan2(Math.sin(ang - panRad), Math.cos(ang - panRad)));
      if (dAng > hfovHalf) continue;

      const ox = mx(dist);
      const oyTop = my(o.heightM);
      const ow = Math.max(5, ((o.depthM * 0.7) / maxDist) * (cw - padL - padR));
      ctx.fillStyle = o.type === "person" ? "#38bdf8" : "#94a3b8";
      ctx.fillRect(ox - ow / 2, oyTop, ow, groundY - oyTop);
    }

    // Camera pole & icon
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(camX, groundY);
    ctx.lineTo(camX, camY);
    ctx.stroke();

    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath();
    ctx.arc(camX, camY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Header overlay text
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText(
      `Perfil de Elevación Lateral — H: ${camera.mountHeightM.toFixed(1)}m | Tilt: ${camera.tiltDeg}° | VFOV: ${analysis.vfovDeg.toFixed(1)}°`,
      padL + 6,
      16
    );
  }, [camera, analysis, objects]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
