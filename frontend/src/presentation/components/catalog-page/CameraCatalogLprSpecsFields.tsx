"use client";

/**
 * Capa de Presentación - Catálogo: CameraCatalogLprSpecsFields
 * Responsabilidad Única (SRP): Gestionar el estado extendido del formulario de cámaras
 * y renderizar el bloque de especificaciones LPR / ANPR del datasheet (FPS, Shutter,
 * HLC, Smart IR y analítica Edge vs VMS/NVR).
 */
import React from "react";
import { CarFront } from "lucide-react";
import {
  CameraCatalogItem,
  CameraCategoryType,
  CameraLensType,
  LprProcessingMode,
} from "@/domain/types";
import {
  getHorizontalPixelsFromMp,
  parseLensSpec,
  sensorDimensionsFromLabel,
} from "@/domain/optics/OpticalStrategy";
import { Input, Select } from "@/presentation/components/ui";

export function buildMegapixelsFormPatch(mpVal: number): Partial<CameraFormState> {
  const suggested = getHorizontalPixelsFromMp(mpVal);
  return {
    megapixels: mpVal,
    resolutionWidthPx: suggested.hPx,
    resolutionHeightPx: suggested.vPx,
  };
}

export function buildSensorFormatFormPatch(label: string): Partial<CameraFormState> {
  const dims = sensorDimensionsFromLabel(label);
  return {
    sensorFormatLabel: label,
    sensorWidthMm: dims.widthMm,
    sensorHeightMm: dims.heightMm,
  };
}

export function buildLensSpecFormPatch(
  spec: string,
  category: CameraCategoryType,
  currentLensType: CameraLensType
): Partial<CameraFormState> {
  const parsed = parseLensSpec(spec);
  return {
    lensSpec: spec,
    defaultFocalMm: parsed.minMm,
    lensType:
      parsed.kind === "varifocal"
        ? "motorized_zoom"
        : category === "fisheye"
          ? "fisheye"
          : currentLensType,
  };
}

export interface CameraFormState {
  id?: string;
  brand: string;
  model: string;
  partNumber: string;
  category: CameraCategoryType;
  megapixels: number;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  sensorFormatLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  lensType: CameraLensType;
  lensSpec: string;
  defaultFocalMm: number;
  officialHfovDeg: string;
  officialVfovDeg: string;
  irRangeM: number;
  defaultReachM: number;
  wdrDb: string;
  maxFps: string;
  minShutterDenominator: string;
  supportsHlc: boolean;
  supportsSmartIr: boolean;
  lprProcessingMode: LprProcessingMode;
  ipRating: string;
  ikRating: string;
  powerSpec: string;
}

export const INITIAL_CAMERA_FORM_STATE: CameraFormState = {
  brand: "",
  model: "",
  partNumber: "",
  category: "dome",
  megapixels: 6,
  resolutionWidthPx: 3288,
  resolutionHeightPx: 1850,
  sensorFormatLabel: '1/2.7"',
  sensorWidthMm: 5.37,
  sensorHeightMm: 3.02,
  lensType: "fixed",
  lensSpec: "2.8",
  defaultFocalMm: 2.8,
  officialHfovDeg: "",
  officialVfovDeg: "",
  irRangeM: 30,
  defaultReachM: 30,
  wdrDb: "120",
  maxFps: "30",
  minShutterDenominator: "1000",
  supportsHlc: false,
  supportsSmartIr: false,
  lprProcessingMode: "vms_server",
  ipRating: "IP67",
  ikRating: "IK10",
  powerSpec: "12VDC / PoE",
};

export function cameraItemToFormState(item: CameraCatalogItem): CameraFormState {
  const res = getHorizontalPixelsFromMp(
    item.megapixels,
    item.resolutionWidthPx,
    item.resolutionHeightPx
  );
  return {
    id: item.id,
    brand: item.brand,
    model: item.model,
    partNumber: item.partNumber ?? "",
    category: item.category,
    megapixels: item.megapixels,
    resolutionWidthPx: res.hPx,
    resolutionHeightPx: res.vPx,
    sensorFormatLabel: item.sensorFormatLabel || '1/2.8"',
    sensorWidthMm: item.sensorWidthMm,
    sensorHeightMm: item.sensorHeightMm,
    lensType: item.lensType ?? "fixed",
    lensSpec: item.lensSpec,
    defaultFocalMm: item.defaultFocalMm,
    officialHfovDeg:
      typeof item.officialHfovDeg === "number" ? String(item.officialHfovDeg) : "",
    officialVfovDeg:
      typeof item.officialVfovDeg === "number" ? String(item.officialVfovDeg) : "",
    irRangeM: item.irRangeM ?? item.defaultReachM ?? 30,
    defaultReachM: item.defaultReachM,
    wdrDb: typeof item.wdrDb === "number" ? String(item.wdrDb) : "",
    maxFps: typeof item.maxFps === "number" ? String(item.maxFps) : "30",
    minShutterDenominator:
      typeof item.minShutterDenominator === "number"
        ? String(item.minShutterDenominator)
        : "1000",
    supportsHlc: Boolean(item.supportsHlc),
    supportsSmartIr: Boolean(item.supportsSmartIr),
    lprProcessingMode: item.lprProcessingMode ?? "vms_server",
    ipRating: item.ipRating ?? "",
    ikRating: item.ikRating ?? "",
    powerSpec: item.powerSpec ?? "",
  };
}

interface Props {
  form: CameraFormState;
  onChange: (patch: Partial<CameraFormState>) => void;
}

export const CameraCatalogLprSpecsFields: React.FC<Props> = ({ form, onChange }) => {
  return (
    <div className="rounded-xl border border-cyan-200/80 bg-cyan-50/40 p-3 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-cyan-800">
        <CarFront className="h-3.5 w-3.5 text-cyan-700" />
        <span>Especificaciones LPR / ANPR de Datasheet</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-5 items-end">
        <Input
          label="FPS Máx. Nativo"
          type="number"
          min={1}
          max={240}
          placeholder="30 | 60"
          value={form.maxFps}
          onChange={(e) => onChange({ maxFps: e.target.value })}
        />
        <Input
          label="Obturador Mín. (1/X s)"
          type="number"
          min={30}
          max={100000}
          placeholder="1000 | 2000 | 10000"
          value={form.minShutterDenominator}
          onChange={(e) => onChange({ minShutterDenominator: e.target.value })}
        />
        <Select
          label="Procesamiento LPR"
          value={form.lprProcessingMode}
          onChange={(e) =>
            onChange({ lprProcessingMode: e.target.value as LprProcessingMode })
          }
          options={[
            { value: "edge_anpr", label: "ANPR Integrado (Edge)" },
            { value: "vms_server", label: "VMS / NVR Externo" },
            { value: "none", label: "Sin analítica LPR" },
          ]}
        />
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.supportsHlc}
            onChange={(e) => onChange({ supportsHlc: e.target.checked })}
            className="h-4 w-4 rounded accent-[#005BAA]"
          />
          <span>Soporta HLC</span>
        </label>
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.supportsSmartIr}
            onChange={(e) => onChange({ supportsSmartIr: e.target.checked })}
            className="h-4 w-4 rounded accent-[#005BAA]"
          />
          <span>Soporta Smart IR</span>
        </label>
      </div>
    </div>
  );
};
