"use client";

/**
 * Capa de Presentación - Catálogo: CameraCatalogForm
 * Responsabilidad Única (SRP): Formulario técnico profesional de alta y edición
 * de cámaras CCTV con parámetros ópticos reales IEC 62676-4 y previsualización en vivo.
 */
import React from "react";
import { Plus, RotateCcw, Save } from "lucide-react";
import { CameraCategoryType, CameraLensType } from "@/domain/types";
import { SENSOR_FORMAT_PRESETS } from "@/domain/optics/OpticalStrategy";
import { Button, Input, Select } from "@/presentation/components/ui";
import { CameraOpticsLivePreview } from "./CameraOpticsLivePreview";
import {
  CameraCatalogLprSpecsFields,
  CameraFormState,
  INITIAL_CAMERA_FORM_STATE,
  buildLensSpecFormPatch,
  buildMegapixelsFormPatch,
  buildSensorFormatFormPatch,
  cameraItemToFormState,
} from "./CameraCatalogLprSpecsFields";

export { INITIAL_CAMERA_FORM_STATE, cameraItemToFormState };
export type { CameraFormState };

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
              onChange(buildMegapixelsFormPatch(parseFloat(e.target.value) || 2))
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
            onChange={(e) => onChange(buildSensorFormatFormPatch(e.target.value))}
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
            onChange={(e) =>
              onChange(
                buildLensSpecFormPatch(e.target.value, form.category, form.lensType)
              )
            }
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

        {/* Bloque 5: Especificaciones LPR / ANPR de Datasheet */}
        <CameraCatalogLprSpecsFields form={form} onChange={onChange} />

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
