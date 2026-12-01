"use client";

/**
 * Capa de Presentación - Layout: CameraSpecsDetailCards
 * Responsabilidad Única (SRP): Renderizar las tarjetas técnicas del cuerpo de la
 * ficha técnica (Identificación, IR y Protección, Óptica y Sensor, y Capacidades LPR).
 */
import React from "react";
import { Aperture, Camera, ScanLine, ShieldCheck } from "lucide-react";
import { LprProcessingMode } from "@/domain/types";
import { ResolvedCameraSpecs } from "@/domain/optics/CameraMetadataResolver";

const LPR_MODE_LABELS: Record<LprProcessingMode, string> = {
  edge_anpr: "ANPR Integrado (Edge)",
  vms_server: "Servidor VMS / NVR",
  none: "Sin analítica LPR",
};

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

export interface CameraSpecsDetailCardsProps {
  specs: ResolvedCameraSpecs;
  focalRangeText: string;
  officialFovText: string;
  protectionText: string;
}

export const CameraSpecsDetailCards: React.FC<CameraSpecsDetailCardsProps> = ({
  specs,
  focalRangeText,
  officialFovText,
  protectionText,
}) => (
  <>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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

    {/* Capacidades Video / LPR (Datasheet) */}
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
        <ScanLine className="h-3.5 w-3.5 text-cyan-700" />
        <span>Capacidades Video / LPR (Datasheet)</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
          <div className="text-[10px] text-slate-400">FPS Máx.</div>
          <div className="font-mono font-bold text-slate-900">{specs.maxFps} FPS</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
          <div className="text-[10px] text-slate-400">Obturador</div>
          <div className="font-mono font-bold text-slate-900">
            1/{specs.minShutterDenominator} s
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
          <div className="text-[10px] text-slate-400">HLC</div>
          <div className={`font-bold ${specs.supportsHlc ? "text-emerald-700" : "text-slate-500"}`}>
            {specs.supportsHlc ? "Sí" : "No"}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
          <div className="text-[10px] text-slate-400">Smart IR</div>
          <div className={`font-bold ${specs.supportsSmartIr ? "text-emerald-700" : "text-slate-500"}`}>
            {specs.supportsSmartIr ? "Sí" : "No"}
          </div>
        </div>
        <div className="col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:col-span-1">
          <div className="text-[10px] text-slate-400">Analítica LPR</div>
          <div
            className="truncate font-semibold text-[#005BAA]"
            title={LPR_MODE_LABELS[specs.lprProcessingMode]}
          >
            {specs.lprProcessingMode === "edge_anpr"
              ? "Edge ANPR"
              : specs.lprProcessingMode === "vms_server"
                ? "VMS / NVR"
                : "No"}
          </div>
        </div>
      </div>
    </div>
  </>
);
