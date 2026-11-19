/**
 * Capa de Presentación - Layout: CatalogEditorForm
 * Responsabilidad Única (SRP): Formulario de creación y edición de especificaciones técnicas
 * de un modelo de cámara en el catálogo (carcasa, megapíxeles, lente, presets de sensor).
 */
import React from "react";
import { Save } from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";
import { Button, Input, Select } from "@/presentation/components/ui";

export const SENSOR_PRESETS: Record<string, { w: number; h: number }> = {
  '1/3"': { w: 4.8, h: 3.6 },
  '1/2.8"': { w: 5.37, h: 3.04 },
  '1/2.7"': { w: 5.37, h: 3.02 },
  '1/1.8"': { w: 7.18, h: 4.04 },
  '1/1.2"': { w: 10.67, h: 6.0 },
  Personalizado: { w: 5.37, h: 3.04 },
};

export interface CatalogFormValues {
  brand: string;
  model: string;
  category: CameraCatalogItem["category"];
  megapixels: number;
  lensSpec: string;
  defaultFocalMm: number;
  sensorFormatLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  defaultReachM: number;
}

export interface CatalogEditorFormProps {
  editingId: string | null;
  values: CatalogFormValues;
  busy: boolean;
  statusMsg: string | null;
  onChange: (patch: Partial<CatalogFormValues>) => void;
  onSensorPresetChange: (label: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CatalogEditorForm: React.FC<CatalogEditorFormProps> = ({
  editingId,
  values,
  busy,
  statusMsg,
  onChange,
  onSensorPresetChange,
  onSubmit,
}) => {
  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-5 shadow-2xs md:col-span-5"
    >
      <h3 className="text-sm font-bold text-slate-900">
        {editingId ? "Editar Especificación Técnica" : "Crear Nuevo Modelo en Catálogo"}
      </h3>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <Input
          label="Fabricante / Línea"
          required
          value={values.brand}
          onChange={(e) => onChange({ brand: e.target.value })}
        />

        <Input
          label="Modelo"
          required
          value={values.model}
          onChange={(e) => onChange({ model: e.target.value })}
        />

        <Select
          label="Formato Carcasa"
          value={values.category}
          onChange={(e) =>
            onChange({ category: e.target.value as CameraCatalogItem["category"] })
          }
          options={[
            { value: "dome", label: "Domo" },
            { value: "turret", label: "Turret" },
            { value: "bullet", label: "Bullet" },
            { value: "ptz", label: "PTZ" },
            { value: "box", label: "Box" },
          ]}
        />

        <Input
          label="Resolución (Megapíxeles)"
          type="number"
          step="0.5"
          min={0.5}
          max={64}
          required
          value={values.megapixels}
          onChange={(e) => onChange({ megapixels: parseFloat(e.target.value) || 2 })}
        />

        <Input
          label="Lente mm (ej. 2.8 o 2.8-12)"
          required
          value={values.lensSpec}
          onChange={(e) => onChange({ lensSpec: e.target.value })}
        />

        <Input
          label="Focal Inicial (mm)"
          type="number"
          step="0.1"
          min={0.8}
          max={250}
          required
          value={values.defaultFocalMm}
          onChange={(e) => onChange({ defaultFocalMm: parseFloat(e.target.value) || 2.8 })}
        />

        <Select
          label="Formato Sensor"
          value={values.sensorFormatLabel}
          onChange={(e) => onSensorPresetChange(e.target.value)}
          options={Object.keys(SENSOR_PRESETS).map((k) => ({
            value: k,
            label: k,
          }))}
        />

        <Input
          label="Alcance Base (m)"
          type="number"
          step="1"
          min={4}
          max={250}
          required
          value={values.defaultReachM}
          onChange={(e) => onChange({ defaultReachM: parseFloat(e.target.value) || 25 })}
        />

        <Input
          label="Ancho Sensor (mm)"
          type="number"
          step="0.01"
          min={1.2}
          max={36}
          required
          value={values.sensorWidthMm}
          onChange={(e) => onChange({ sensorWidthMm: parseFloat(e.target.value) || 5.37 })}
        />

        <Input
          label="Alto Sensor (mm)"
          type="number"
          step="0.01"
          min={0.9}
          max={24}
          required
          value={values.sensorHeightMm}
          onChange={(e) => onChange({ sensorHeightMm: parseFloat(e.target.value) || 3.04 })}
        />
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800 font-medium">
          {statusMsg}
        </div>
      )}

      <Button
        type="submit"
        variant="success"
        size="md"
        isLoading={busy}
        icon={<Save className="h-4 w-4" />}
        className="mt-auto"
      >
        {editingId ? "Guardar y Sincronizar" : "Agregar al Catálogo"}
      </Button>
    </form>
  );
};
