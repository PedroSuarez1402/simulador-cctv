"use client";

/**
 * Capa de Presentación - Catálogo: CameraCatalogForm
 * Responsabilidad Única (SRP): Formulario técnico profesional de alta y edición
 * de cámaras CCTV con parámetros ópticos reales IEC 62676-4 y previsualización en vivo.
 */
import React from "react";
import { Plus, RotateCcw, Save } from "lucide-react";
import {
  CameraCatalogItem,
  CameraCategoryType,
  CameraLensType,
} from "@/domain/types";
import {
  getHorizontalPixelsFromMp,
  parseLensSpec,
  SENSOR_FORMAT_PRESETS,
  sensorDimensionsFromLabel,
} from "@/domain/optics/OpticalStrategy";
import { Button, Input, Select } from "@/presentation/components/ui";
import { CameraOpticsLivePreview } from "./CameraOpticsLivePreview";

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
    ipRating: item.ipRating ?? "",
    ikRating: item.ikRating ?? "",
    powerSpec: item.powerSpec ?? "",
  };
}

interface Props {
  form: CameraFormState;
  isSaving: boolean;
  onChange: (patch: Partial<CameraFormState>) => void;
  onSubmit: () => void;
  onReset: () => void;
}

export const CameraCatalogForm: React.FC<Props> = ({
  form,
  isSaving,
  onChange,
  onSubmit,
  onReset,
}) => {
  const handleMegapixelsChange = (mpVal: number) => {
    const suggested = getHorizontalPixelsFromMp(mpVal);
    onChange({
      megapixels: mpVal,
      resolutionWidthPx: suggested.hPx,
      resolutionHeightPx: suggested.vPx,
    });
  };

  const handleSensorFormatChange = (label: string) => {
    const dims = sensorDimensionsFromLabel(label);
    onChange({
      sensorFormatLabel: label,
      sensorWidthMm: dims.widthMm,
      sensorHeightMm: dims.heightMm,
    });
  };

  const handleLensSpecChange = (spec: string) => {
    const parsed = parseLensSpec(spec);
    onChange({
      lensSpec: spec,
      defaultFocalMm: parsed.minMm,
      lensType:
        parsed.kind === "varifocal"
          ? "motorized_zoom"
          : form.category === "fisheye"
            ? "fisheye"
            : form.lensType,
    });
  };

  const parsedOffHfov = form.officialHfovDeg.trim()
    ? parseFloat(form.officialHfovDeg)
    : null;
  const parsedOffVfov = form.officialVfovDeg.trim()
    ? parseFloat(form.officialVfovDeg)
    : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#005BAA]">
            {form.id ? "Modo Edición Técnica" : "Registro de Nuevo Equipo"}
          </span>
          <h3 className="text-base font-bold text-slate-900">
            {form.id
              ? `Editando: ${form.brand} ${form.model}`
              : "Ficha Técnica y Óptica de Cámara CCTV"}
          </h3>
        </div>
        {form.id && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onReset}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Nuevo Modelo
          </Button>
        )}
      </div>

      <div className="space-y-4">
        {/* Bloque 1: Identificación */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input
            label="Marca *"
            placeholder="Ej: Dahua, Hikvision, Axis"
            value={form.brand}
            onChange={(e) => onChange({ brand: e.target.value })}
          />
          <Input
            label="Modelo Comercial *"
            placeholder="Ej: DH-IPC-HDBW3649E-S-IL"
            value={form.model}
            onChange={(e) => onChange({ model: e.target.value })}
          />
          <Input
            label="Part Number / SKU"
            placeholder="Ej: DH-IPC-HDBW3649E-0280B"
            value={form.partNumber}
            onChange={(e) => onChange({ partNumber: e.target.value })}
          />
          <Select
            label="Formato / Categoría"
            value={form.category}
            onChange={(e) =>
              onChange({ category: e.target.value as CameraCategoryType })
            }
            options={[
              { value: "dome", label: "Domo (Dome)" },
              { value: "turret", label: "Turret / Eyeball" },
              { value: "bullet", label: "Bullet Exterior" },
              { value: "ptz", label: "Domo PTZ Motorizado" },
              { value: "fisheye", label: "Fisheye 360°" },
              { value: "multisensor", label: "Multisensor Panorámica" },
              { value: "box", label: "Box / LPR Especializada" },
            ]}
          />
        </div>

        {/* Bloque 2: Resolución y Sensor */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          <Input
            label="Megapíxeles (MP)"
            type="number"
            step="0.5"
            min={0.5}
            max={64}
            value={form.megapixels}
            onChange={(e) =>
              handleMegapixelsChange(parseFloat(e.target.value) || 2)
            }
          />
          <Input
            label="Píxeles Ancho (W)"
            type="number"
            min={320}
            max={16384}
            value={form.resolutionWidthPx}
            onChange={(e) =>
              onChange({
                resolutionWidthPx: parseInt(e.target.value, 10) || 1920,
              })
            }
          />
          <Input
            label="Píxeles Alto (H)"
            type="number"
            min={240}
            max={16384}
            value={form.resolutionHeightPx}
            onChange={(e) =>
              onChange({
                resolutionHeightPx: parseInt(e.target.value, 10) || 1080,
              })
            }
          />
          <Select
            label="Formato Sensor CMOS"
            value={form.sensorFormatLabel}
            onChange={(e) => handleSensorFormatChange(e.target.value)}
            options={SENSOR_FORMAT_PRESETS.map((p) => ({
              value: p.label,
              label: `${p.label} (${p.widthMm}×${p.heightMm}mm)`,
            }))}
          />
          <Input
            label="Sensor Ancho (mm)"
            type="number"
            step="0.01"
            value={form.sensorWidthMm}
            onChange={(e) =>
              onChange({ sensorWidthMm: parseFloat(e.target.value) || 5.37 })
            }
          />
          <Input
            label="Sensor Alto (mm)"
            type="number"
            step="0.01"
            value={form.sensorHeightMm}
            onChange={(e) =>
              onChange({ sensorHeightMm: parseFloat(e.target.value) || 3.04 })
            }
          />
        </div>

        {/* Bloque 3: Lente, FOV Oficial e Iluminación IR */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          <Select
            label="Tipo de Lente"
            value={form.lensType}
            onChange={(e) =>
              onChange({ lensType: e.target.value as CameraLensType })
            }
            options={[
              { value: "fixed", label: "Fijo (Fixed)" },
              { value: "motorized_zoom", label: "Varifocal Motorizado" },
              { value: "varifocal_manual", label: "Varifocal Manual" },
              { value: "fisheye", label: "Ojo de Pez (Fisheye)" },
            ]}
          />
          <Input
            label="Espec. Lente (mm)"
            placeholder="2.8 | 2.8 3.6 | 2.8-12"
            value={form.lensSpec}
            onChange={(e) => handleLensSpecChange(e.target.value)}
          />
          <Input
            label="Focal Base (mm)"
            type="number"
            step="0.1"
            value={form.defaultFocalMm}
            onChange={(e) =>
              onChange({ defaultFocalMm: parseFloat(e.target.value) || 2.8 })
            }
          />
          <Input
            label="HFOV Datasheet (°)"
            type="number"
            step="0.5"
            placeholder="Opcional (ej. 104)"
            value={form.officialHfovDeg}
            onChange={(e) => onChange({ officialHfovDeg: e.target.value })}
          />
          <Input
            label="VFOV Datasheet (°)"
            type="number"
            step="0.5"
            placeholder="Opcional (ej. 55)"
            value={form.officialVfovDeg}
            onChange={(e) => onChange({ officialVfovDeg: e.target.value })}
          />
          <Input
            label="Alcance IR (m)"
            type="number"
            min={0}
            max={500}
            value={form.irRangeM}
            onChange={(e) =>
              onChange({ irRangeM: parseFloat(e.target.value) || 30 })
            }
          />
        </div>

        {/* Bloque 4: Alcance Cono y Protección Ambiental */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Input
            label="Alcance Cono 2D (m)"
            type="number"
            min={5}
            max={250}
            value={form.defaultReachM}
            onChange={(e) =>
              onChange({ defaultReachM: parseFloat(e.target.value) || 25 })
            }
          />
          <Input
            label="WDR (dB)"
            type="number"
            placeholder="120"
            value={form.wdrDb}
            onChange={(e) => onChange({ wdrDb: e.target.value })}
          />
          <Input
            label="Grado IP"
            placeholder="IP67"
            value={form.ipRating}
            onChange={(e) => onChange({ ipRating: e.target.value })}
          />
          <Input
            label="Grado Antivandálico"
            placeholder="IK10"
            value={form.ikRating}
            onChange={(e) => onChange({ ikRating: e.target.value })}
          />
          <Input
            label="Alimentación / PoE"
            placeholder="12VDC / PoE (802.3af)"
            value={form.powerSpec}
            onChange={(e) => onChange({ powerSpec: e.target.value })}
          />
        </div>

        {/* Previsualización Óptica IEC 62676-4 en Vivo */}
        <CameraOpticsLivePreview
          draft={{
            brand: form.brand,
            model: form.model,
            megapixels: form.megapixels,
            resolutionWidthPx: form.resolutionWidthPx,
            resolutionHeightPx: form.resolutionHeightPx,
            sensorWidthMm: form.sensorWidthMm,
            sensorHeightMm: form.sensorHeightMm,
            lensSpec: form.lensSpec,
            defaultFocalMm: form.defaultFocalMm,
            officialHfovDeg: Number.isFinite(parsedOffHfov) ? parsedOffHfov : null,
            officialVfovDeg: Number.isFinite(parsedOffVfov) ? parsedOffVfov : null,
            irRangeM: form.irRangeM,
            defaultReachM: form.defaultReachM,
          }}
        />

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            variant="primary"
            size="md"
            onClick={onSubmit}
            isLoading={isSaving}
            disabled={!form.brand.trim() || !form.model.trim()}
            icon={
              form.id ? (
                <Save className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )
            }
          >
            {form.id
              ? "Guardar y Sincronizar Proyectos"
              : "Registrar Cámara en Catálogo Global"}
          </Button>
        </div>
      </div>
    </div>
  );
};
