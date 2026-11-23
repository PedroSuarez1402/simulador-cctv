"use client";

/**
 * Capa de Presentación - Catálogo: DatasheetCandidateCard
 * Responsabilidad Única (SRP): Renderizar y editar una tarjeta de variante de cámara
 * candidata extraída desde un Datasheet PDF dentro de DatasheetPreviewModal.
 */
import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { CameraCategoryType, CameraLensType } from "@/domain/types";
import {
  SENSOR_FORMAT_PRESETS,
  sensorDimensionsFromLabel,
} from "@/domain/optics/OpticalStrategy";
import { DatasheetCandidateDto } from "@/infrastructure/api/CctvApiFacade";
import { Input, Select } from "@/presentation/components/ui";

const FIELD_LABELS_ES: Record<string, string> = {
  brand: "Marca",
  model: "Modelo",
  category: "Formato",
  megapixels: "Megapíxeles",
  resolution_width_px: "Ancho px",
  resolution_height_px: "Alto px",
  sensor_format_label: "Sensor CMOS",
  lens_type: "Tipo Lente",
  lens_spec: "Espec. Lente",
  default_focal_mm: "Focal mm",
  official_hfov_deg: "HFOV Oficial",
  official_vfov_deg: "VFOV Oficial",
  ir_range_m: "Alcance IR",
  wdr_db: "WDR",
  ip_rating: "Grado IP",
  ik_rating: "Grado IK",
  power_spec: "Alimentación",
};

interface Props {
  index: number;
  candidate: DatasheetCandidateDto;
  isChecked: boolean;
  onToggleChecked: (checked: boolean) => void;
  onUpdate: (patch: Partial<DatasheetCandidateDto>) => void;
}

export const DatasheetCandidateCard: React.FC<Props> = ({
  index,
  candidate,
  isChecked,
  onToggleChecked,
  onUpdate,
}) => {
  return (
    <div
      className={`rounded-2xl border p-4 transition ${
        isChecked
          ? "border-[#005BAA] bg-white shadow-xs"
          : "border-slate-200 bg-slate-50/70 opacity-75"
      }`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <label className="flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={isChecked}
            onChange={(e) => onToggleChecked(e.target.checked)}
            className="h-4 w-4 rounded accent-[#005BAA]"
          />
          <span className="text-sm font-bold text-slate-900">
            Variante #{index + 1}: {candidate.brand} {candidate.model}
          </span>
          <span className="rounded-md bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#005BAA]">
            Lente {candidate.lensSpec} mm
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            {candidate.detectedFields.length} campos auto-detectados
          </span>
          {candidate.attentionFields.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
              <AlertTriangle className="h-3 w-3" />
              Revisar:{" "}
              {candidate.attentionFields
                .map((f) => FIELD_LABELS_ES[f] || f)
                .join(", ")}
            </span>
          )}
        </div>
      </div>

      {/* Fila 1: Identificación */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Input
          inputSize="sm"
          label="Marca"
          value={candidate.brand}
          onChange={(e) => onUpdate({ brand: e.target.value })}
        />
        <Input
          inputSize="sm"
          label="Modelo (Variante)"
          value={candidate.model}
          onChange={(e) => onUpdate({ model: e.target.value })}
        />
        <Input
          inputSize="sm"
          label="Part Number / SKU"
          value={candidate.partNumber ?? ""}
          onChange={(e) => onUpdate({ partNumber: e.target.value || null })}
        />
        <Select
          selectSize="sm"
          label="Categoría"
          value={candidate.category}
          onChange={(e) =>
            onUpdate({ category: e.target.value as CameraCategoryType })
          }
          options={[
            { value: "dome", label: "Domo" },
            { value: "turret", label: "Turret" },
            { value: "bullet", label: "Bullet" },
            { value: "ptz", label: "PTZ" },
            { value: "fisheye", label: "Fisheye" },
            { value: "multisensor", label: "Multisensor" },
            { value: "box", label: "Box / LPR" },
          ]}
        />
      </div>

      {/* Fila 2: Sensor y Resolución */}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-6">
        <Input
          inputSize="sm"
          label="Megapíxeles"
          type="number"
          step="0.5"
          value={candidate.megapixels}
          onChange={(e) =>
            onUpdate({ megapixels: parseFloat(e.target.value) || 4 })
          }
        />
        <Input
          inputSize="sm"
          label="Ancho (px)"
          type="number"
          value={candidate.resolutionWidthPx}
          onChange={(e) =>
            onUpdate({
              resolutionWidthPx: parseInt(e.target.value, 10) || 1920,
            })
          }
        />
        <Input
          inputSize="sm"
          label="Alto (px)"
          type="number"
          value={candidate.resolutionHeightPx}
          onChange={(e) =>
            onUpdate({
              resolutionHeightPx: parseInt(e.target.value, 10) || 1080,
            })
          }
        />
        <Select
          selectSize="sm"
          label="Sensor CMOS"
          value={candidate.sensorFormatLabel}
          onChange={(e) => {
            const dims = sensorDimensionsFromLabel(e.target.value);
            onUpdate({
              sensorFormatLabel: e.target.value,
              sensorWidthMm: dims.widthMm,
              sensorHeightMm: dims.heightMm,
            });
          }}
          options={SENSOR_FORMAT_PRESETS.map((p) => ({
            value: p.label,
            label: `${p.label} (${p.widthMm}×${p.heightMm}mm)`,
          }))}
        />
        <Input
          inputSize="sm"
          label="Sensor W (mm)"
          type="number"
          step="0.01"
          value={candidate.sensorWidthMm}
          onChange={(e) =>
            onUpdate({ sensorWidthMm: parseFloat(e.target.value) || 5.37 })
          }
        />
        <Input
          inputSize="sm"
          label="Sensor H (mm)"
          type="number"
          step="0.01"
          value={candidate.sensorHeightMm}
          onChange={(e) =>
            onUpdate({ sensorHeightMm: parseFloat(e.target.value) || 3.02 })
          }
        />
      </div>

      {/* Fila 3: Lente, FOV Oficial, IR y Protección */}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-7">
        <Select
          selectSize="sm"
          label="Tipo Lente"
          value={candidate.lensType}
          onChange={(e) =>
            onUpdate({ lensType: e.target.value as CameraLensType })
          }
          options={[
            { value: "fixed", label: "Fijo" },
            { value: "motorized_zoom", label: "Varifocal Mot." },
            { value: "varifocal_manual", label: "Varifocal Man." },
            { value: "fisheye", label: "Fisheye" },
          ]}
        />
        <Input
          inputSize="sm"
          label="Lente (mm)"
          value={candidate.lensSpec}
          onChange={(e) => onUpdate({ lensSpec: e.target.value })}
        />
        <Input
          inputSize="sm"
          label="Focal Base"
          type="number"
          step="0.1"
          value={candidate.defaultFocalMm}
          onChange={(e) =>
            onUpdate({ defaultFocalMm: parseFloat(e.target.value) || 2.8 })
          }
        />
        <Input
          inputSize="sm"
          label="HFOV Oficial (°)"
          type="number"
          step="0.5"
          value={candidate.officialHfovDeg ?? ""}
          onChange={(e) =>
            onUpdate({
              officialHfovDeg: e.target.value
                ? parseFloat(e.target.value)
                : null,
            })
          }
        />
        <Input
          inputSize="sm"
          label="VFOV Oficial (°)"
          type="number"
          step="0.5"
          value={candidate.officialVfovDeg ?? ""}
          onChange={(e) =>
            onUpdate({
              officialVfovDeg: e.target.value
                ? parseFloat(e.target.value)
                : null,
            })
          }
        />
        <Input
          inputSize="sm"
          label="Alcance IR (m)"
          type="number"
          value={candidate.irRangeM}
          onChange={(e) => {
            const ir = parseFloat(e.target.value) || 30;
            onUpdate({ irRangeM: ir, defaultReachM: ir });
          }}
        />
        <Input
          inputSize="sm"
          label="IP / IK"
          value={[candidate.ipRating, candidate.ikRating]
            .filter(Boolean)
            .join(" / ")}
          onChange={(e) => {
            const parts = e.target.value.split("/").map((s) => s.trim());
            onUpdate({
              ipRating: parts[0] || null,
              ikRating: parts[1] || null,
            });
          }}
        />
      </div>

      {candidate.notes.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10.5px] text-slate-600">
          {candidate.notes.map((note, nIdx) => (
            <span
              key={nIdx}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono"
            >
              {note}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
