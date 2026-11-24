"use client";

/**
 * Capa de Presentación - Layout: CameraSpecsModal
 * Responsabilidad Única (SRP): Mostrar en un modal corporativo la ficha técnica completa
 * vinculada a una cámara seleccionada en el plano (Identificación, Óptica y Sensor,
 * Noche y Protección, y Estado Actual en el Plano con bandas DORI calculadas).
 */
import React from "react";
import {
  Aperture,
  Camera,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import { CameraAnalysisResult, PlacedCamera } from "@/domain/types";
import { ResolvedCameraSpecs } from "@/domain/optics/CameraMetadataResolver";
import { Button } from "@/presentation/components/ui";

export interface CameraSpecsModalProps {
  isOpen: boolean;
  camera: PlacedCamera;
  specs: ResolvedCameraSpecs;
  analysis: CameraAnalysisResult | null;
  onClose: () => void;
}

const SpecRow: React.FC<{ label: string; value: React.ReactNode; mono?: boolean }> = ({
  label,
  value,
  mono = false,
}) => (
  <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-1.5 last:border-b-0">
    <span className="text-slate-500">{label}</span>
    <span className={`text-right font-semibold text-slate-900 ${mono ? "font-mono" : ""}`}>
      {value}
    </span>
  </div>
);

export const CameraSpecsModal: React.FC<CameraSpecsModalProps> = ({
  isOpen,
  camera,
  specs,
  analysis,
  onClose,
}) => {
  if (!isOpen) return null;

  const focalRangeText =
    Math.abs(specs.maxFocalMm - specs.minFocalMm) > 0.05
      ? `${specs.minFocalMm} – ${specs.maxFocalMm} mm`
      : `${specs.minFocalMm} mm (Fijo)`;

  const officialFovText =
    specs.officialHfovDeg !== null
      ? `H: ${specs.officialHfovDeg}°${
          specs.officialVfovDeg !== null ? ` × V: ${specs.officialVfovDeg}°` : ""
        }`
      : analysis
        ? `H: ${analysis.hfovDeg}° × V: ${analysis.vfovDeg}° (Calculado)`
        : "Según distancia focal";

  const protectionText =
    [specs.ipRating, specs.ikRating].filter(Boolean).join(" · ") || "Estándar interior";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="flex w-full max-w-2xl flex-col max-h-[90vh] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-xl">
        {/* Cabecera fija corporativa (#005BAA) */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#004482] bg-[#005BAA] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25">
              <Camera className="h-4 w-4 text-sky-100" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-white px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#005BAA]">
                  {specs.brand}
                </span>
                <span className="rounded-md border border-sky-300/40 bg-sky-400/20 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  {specs.categoryLabel}
                </span>
                <span className="font-mono text-xs text-sky-200">{camera.name}</span>
              </div>
              <h3 className="mt-0.5 truncate text-sm font-bold text-white">
                {specs.model}
              </h3>
            </div>
          </div>

          <Button
            type="button"
            variant="inverse"
            size="icon-sm"
            onClick={onClose}
            icon={<X className="h-4 w-4" />}
            aria-label="Cerrar ficha técnica"
          />
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* 1. Identificación */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
                <Camera className="h-3.5 w-3.5 text-[#005BAA]" />
                <span>Identificación del Equipo</span>
              </div>
              <SpecRow label="Marca" value={specs.brand} />
              <SpecRow label="Modelo Comercial" value={specs.model} mono />
              <SpecRow
                label="Part Number / SKU"
                value={specs.partNumber || "No especificado"}
                mono
              />
              <SpecRow label="Categoría Física" value={specs.categoryLabel} />
            </div>

            {/* 2. Noche y Protección */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Iluminación IR y Protección</span>
              </div>
              <SpecRow
                label="Alcance IR Nocturno"
                value={specs.irRangeM ? `Hasta ${specs.irRangeM} m` : "Sin IR dedicado"}
                mono
              />
              <SpecRow
                label="Rango Dinámico (WDR)"
                value={specs.wdrDb ? `${specs.wdrDb} dB` : "DWDR / Estándar"}
                mono
              />
              <SpecRow label="Grado Protección (IP / IK)" value={protectionText} mono />
              <SpecRow
                label="Alimentación Eléctrica"
                value={specs.powerSpec || "12 VDC / PoE (802.3af)"}
              />
            </div>
          </div>

          {/* 3. Óptica y Sensor */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
              <Aperture className="h-3.5 w-3.5 text-[#005BAA]" />
              <span>Óptica y Sensor de Imagen</span>
            </div>
            <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
              <div>
                <SpecRow
                  label="Resolución Nativa"
                  value={`${specs.resolutionWidthPx} × ${specs.resolutionHeightPx} px (${specs.megapixels} MP)`}
                  mono
                />
                <SpecRow
                  label="Formato Sensor CMOS"
                  value={`${specs.sensorFormatLabel} (${specs.sensorWidthMm} × ${specs.sensorHeightMm} mm)`}
                  mono
                />
                <SpecRow label="Tipo de Lente" value={specs.lensTypeLabel} />
              </div>
              <div>
                <SpecRow label="Rango Focal Soportado" value={focalRangeText} mono />
                <SpecRow label="Especificación Lente" value={`${specs.lensSpec} mm`} mono />
                <SpecRow label="FOV Oficial (H × V)" value={officialFovText} mono />
              </div>
            </div>
          </div>

          {/* 4. Estado Actual en el Plano y DORI */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <MapPin className="h-3.5 w-3.5 text-[#005BAA]" />
                <span>Estado Actual en el Plano ({camera.name})</span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-[#005BAA]">
                X: {camera.xMeters.toFixed(2)}m · Y: {camera.yMeters.toFixed(2)}m
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Altura Montaje</div>
                <div className="font-mono font-bold text-slate-900">
                  {camera.mountHeightM.toFixed(1)} m
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Orientación Pan</div>
                <div className="font-mono font-bold text-slate-900">{camera.panDeg}°</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Inclinación Tilt</div>
                <div className="font-mono font-bold text-slate-900">{camera.tiltDeg}°</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">Focal Activa</div>
                <div className="font-mono font-bold text-[#005BAA]">
                  {camera.focalLengthMm.toFixed(2).replace(/\.?0+$/, "")} mm
                </div>
              </div>
            </div>

            {analysis && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-sky-200/70 pt-2.5 sm:grid-cols-5">
                <div className="rounded-lg bg-white px-2.5 py-1.5 border border-rose-100">
                  <div className="text-[10px] text-slate-500">Punto Ciego</div>
                  <div className="font-mono font-bold text-rose-600">{analysis.deadZoneM}m</div>
                </div>
                {analysis.doriBands.map((band) => (
                  <div
                    key={band.level}
                    className="rounded-lg bg-white px-2.5 py-1.5 border border-slate-200"
                  >
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: band.colorHex }}
                      />
                      <span className="truncate">{band.labelEs}</span>
                    </div>
                    <div className="font-mono font-bold text-slate-900">
                      {band.startM}–{band.endM}m
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs">
          <span className="text-slate-500">Norma de referencia: IEC/EN 62676-4 (DORI)</span>
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            Cerrar Ficha Técnica
          </Button>
        </div>
      </div>
    </div>
  );
};
