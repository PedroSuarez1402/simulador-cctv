"use client";

/**
 * Capa de Presentación - Layout: CameraLprDiagnosticsCard
 * Responsabilidad Única (SRP): Renderizar los resultados de los 4 pilares LPR/ANPR
 * de la cámara (ventana efectiva, cuadros por velocidad, obturador / motion blur y
 * compatibilidad real del datasheet hardware día/noche).
 */
import React from "react";
import { AlertTriangle, CheckCircle2, Cpu, ShieldAlert } from "lucide-react";
import {
  CameraLprZone,
  LPR_MIN_CHAR_HEIGHT_PX_APTO,
  LPR_MIN_PX_APTO,
} from "@/domain/optics/LprAnalysisEngine";

export interface CameraLprDiagnosticsCardProps {
  zone: CameraLprZone;
  maxReachM: number;
}

export const CameraLprDiagnosticsCard: React.FC<CameraLprDiagnosticsCardProps> = ({
  zone,
  maxReachM,
}) => {
  const mh = zone.motionAndHardware;

  const framesBadgeClass =
    mh.framesStatus === "apto"
      ? "text-emerald-700"
      : mh.framesStatus === "marginal"
        ? "text-amber-700"
        : "text-rose-700";

  const hardwareBannerMeta =
    mh.hardwareStatus === "optimal"
      ? {
          container: "border-emerald-200 bg-emerald-50 text-emerald-800",
          label: "Hardware LPR Óptimo",
          icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />,
        }
      : mh.hardwareStatus === "warning"
        ? {
            container: "border-amber-200 bg-amber-50 text-amber-800",
            label: "Observaciones Datasheet",
            icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />,
          }
        : {
            container: "border-rose-200 bg-rose-50 text-rose-800",
            label: "Hardware Incompatible",
            icon: <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-600" />,
          };

  const allMessages = [...mh.blockers, ...mh.warnings];

  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-600">Ventana efectiva LPR:</span>
          {zone.hasValidWindow ? (
            <span className="inline-flex items-center gap-1 font-mono font-bold text-cyan-700">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              {zone.minDistM.toFixed(1)} m – {zone.maxDistM.toFixed(1)} m
            </span>
          ) : (
            <span className="font-mono font-bold text-rose-600">Sin ventana válida</span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-600">Resolución requerida:</span>
          <span className="font-mono font-semibold text-slate-900">
            ≥ {LPR_MIN_PX_APTO} px · ≥ {LPR_MIN_CHAR_HEIGHT_PX_APTO} px car.
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-600">Tránsito / Velocidad:</span>
          <span className={`font-mono font-bold ${framesBadgeClass}`}>
            {mh.capturedFrames} cuadros @ {mh.effectiveFps} FPS ({mh.transitTimeSec}s)
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-600">Obturador / Blur:</span>
          <span
            className={`font-mono font-semibold ${
              mh.hasMotionBlurRisk ? "text-rose-700" : "text-slate-800"
            }`}
          >
            {mh.requiredShutterLabel} · {mh.blurDisplacementMm} mm
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px] pt-0.5 border-t border-slate-100">
          <span className="text-slate-500">Marginal (≥ 90 px / ≥ 14 px car.):</span>
          <span className="font-mono text-slate-600">
            hasta {Math.min(zone.marginalMaxDistM, maxReachM).toFixed(1)} m
          </span>
        </div>
      </div>

      {/* Estado Datasheet Hardware y Analítica Edge vs VMS */}
      <div className={`rounded-lg border p-2 text-[10.5px] ${hardwareBannerMeta.container}`}>
        <div className="flex items-center justify-between gap-1.5 font-semibold">
          <span className="inline-flex items-center gap-1.5">
            {hardwareBannerMeta.icon}
            <span>{hardwareBannerMeta.label}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-current/25 bg-white/70 px-1.5 py-0.2 font-mono text-[9.5px]">
            <Cpu className="h-2.5 w-2.5" />
            {mh.lprProcessingLabel}
          </span>
        </div>

        {!zone.hasValidWindow && zone.warningMessage && (
          <p className="mt-1.5 font-medium">{zone.warningMessage}</p>
        )}

        {allMessages.length > 0 && (
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[10px]">
            {allMessages.map((msg, idx) => (
              <li key={idx}>{msg}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
