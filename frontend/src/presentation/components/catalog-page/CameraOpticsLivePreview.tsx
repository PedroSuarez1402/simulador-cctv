"use client";

/**
 * Capa de Presentación - Catálogo: CameraOpticsLivePreview
 * Responsabilidad Única (SRP): Evaluar y mostrar en tiempo real (60 fps) el impacto óptico
 * de los parámetros ingresados en el formulario de cámara (FOV teórico vs oficial,
 * punto ciego basal, bandas DORI IEC 62676-4 y cobertura nocturna IR).
 */
import React, { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Eye, Moon, Sparkles } from "lucide-react";
import {
  getHorizontalPixelsFromMp,
  Iec62676OpticalStrategy,
} from "@/domain/optics/OpticalStrategy";
import { PlacedCamera } from "@/domain/types";

export interface CameraOpticsPreviewDraft {
  brand: string;
  model: string;
  megapixels: number;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  lensSpec: string;
  defaultFocalMm: number;
  officialHfovDeg: number | null;
  officialVfovDeg: number | null;
  irRangeM: number;
  defaultReachM: number;
}

interface Props {
  draft: CameraOpticsPreviewDraft;
}

const strategy = new Iec62676OpticalStrategy();

export const CameraOpticsLivePreview: React.FC<Props> = ({ draft }) => {
  const analysis = useMemo(() => {
    const virtualCam: PlacedCamera = {
      id: "preview-cam",
      catalogId: null,
      name: `${draft.brand || "Cámara"} ${draft.model || ""}`.trim(),
      brand: draft.brand || "Genérica",
      model: draft.model || "Preview",
      xMeters: 0,
      yMeters: 0,
      mountHeightM: 3.0,
      panDeg: 0,
      tiltDeg: 16,
      focalLengthMm: Math.max(0.5, draft.defaultFocalMm || 2.8),
      lensSpec: draft.lensSpec || "2.8",
      sensorWidthMm: Math.max(1.0, draft.sensorWidthMm || 5.37),
      sensorHeightMm: Math.max(0.75, draft.sensorHeightMm || 3.04),
      megapixels: Math.max(0.3, draft.megapixels || 4),
      resolutionWidthPx: draft.resolutionWidthPx,
      resolutionHeightPx: draft.resolutionHeightPx,
      officialHfovDeg: draft.officialHfovDeg,
      officialVfovDeg: draft.officialVfovDeg,
      irRangeM: draft.irRangeM,
      maxReachM: Math.max(4, draft.defaultReachM || 25),
      colorHex: "#005BAA",
    };
    return strategy.analyzeCamera(virtualCam, [], []);
  }, [draft]);

  const { hPx, vPx } = getHorizontalPixelsFromMp(
    draft.megapixels,
    draft.resolutionWidthPx,
    draft.resolutionHeightPx
  );

  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(hPx, vPx);
  const aspectW = Math.round(hPx / divisor);
  const aspectH = Math.round(vPx / divisor);
  const aspectLabel =
    Math.abs(hPx / vPx - 16 / 9) < 0.03
      ? "16:9"
      : Math.abs(hPx / vPx - 4 / 3) < 0.03
        ? "4:3"
        : `${aspectW}:${aspectH}`;

  const hasOfficialFov =
    typeof draft.officialHfovDeg === "number" && draft.officialHfovDeg > 0;
  const fovDelta =
    hasOfficialFov && analysis.theoreticalHfovDeg
      ? Number(Math.abs(analysis.hfovDeg - analysis.theoreticalHfovDeg).toFixed(1))
      : 0;

  return (
    <div className="rounded-xl border border-[#004482] bg-[#005BAA] p-3.5 text-xs text-white shadow-sm">
      <div className="flex items-center justify-between border-b border-white/20 pb-2">
        <div className="flex items-center gap-1.5 font-bold text-white">
          <Eye className="h-4 w-4 text-sky-200" />
          <span>Simulación Óptica en Vivo (Ref. H=3.0m, Tilt=16°)</span>
        </div>
        <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-white border border-white/25">
          {hPx}×{vPx} px ({aspectLabel})
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-white/80 bg-white p-2 text-slate-800 shadow-xs">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">
            HFOV / VFOV Activo
          </span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900">
            {analysis.hfovDeg}° / {analysis.vfovDeg}°
          </span>
          {hasOfficialFov ? (
            <span className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-emerald-700">
              <Sparkles className="h-3 w-3" />
              Datasheet (Teór: {analysis.theoreticalHfovDeg}° · Δ{fovDelta}°)
            </span>
          ) : (
            <span className="mt-0.5 block text-[10px] text-slate-500">
              Cálculo Pinhole IEC
            </span>
          )}
        </div>

        <div className="rounded-lg border border-white/80 bg-white p-2 text-slate-800 shadow-xs">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">
            Punto Ciego Basal
          </span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-rose-600">
            {analysis.deadZoneM} m
          </span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            Ancho inicial: {analysis.deadZoneWidthM} m
          </span>
        </div>

        <div className="rounded-lg border border-white/80 bg-white p-2 text-slate-800 shadow-xs">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">
            Apertura a {analysis.effectiveReachM}m
          </span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-slate-900">
            {analysis.fovWidthAtReachM} m
          </span>
          <span className="mt-0.5 block text-[10px] text-slate-500">
            Lente {draft.defaultFocalMm} mm
          </span>
        </div>

        <div className="rounded-lg border border-white/80 bg-white p-2 text-slate-800 shadow-xs">
          <span className="block text-[10px] font-semibold uppercase text-slate-400">
            Cobertura IR Nocturna
          </span>
          <span className="mt-0.5 flex items-center gap-1 font-mono text-sm font-bold text-slate-900">
            <Moon className="h-3.5 w-3.5 text-emerald-600" />
            {draft.irRangeM} m
          </span>
          {analysis.irExceeded ? (
            <span className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-amber-600">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              Cono ({analysis.effectiveReachM}m) supera IR
            </span>
          ) : (
            <span className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-emerald-600">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              IR cubre alcance nominal
            </span>
          )}
        </div>
      </div>

      {/* Bandas DORI IEC 62676-4 */}
      <div className="mt-2.5 rounded-lg border border-white/80 bg-white p-2.5 text-slate-800 shadow-xs">
        <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold text-slate-600">
          <span>Distancias DORI (IEC/EN 62676-4)</span>
          <span className="font-mono text-slate-500">Umbrales: 250 / 125 / 62 / 25 PPM</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {analysis.doriBands.map((b) => (
            <div
              key={b.level}
              className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50/80 px-2 py-1"
            >
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: b.colorHex }}
                />
                {b.labelEs}
              </span>
              <span className="font-mono font-bold text-slate-900">{b.endM}m</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
