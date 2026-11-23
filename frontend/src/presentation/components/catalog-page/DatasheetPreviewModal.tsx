"use client";

/**
 * Capa de Presentación - Catálogo: DatasheetPreviewModal
 * Responsabilidad Única (SRP): Regla de Oro de Revisión Humana Obligatoria antes de guardar.
 * Presenta las variantes de cámara extraídas por Python desde un Datasheet PDF (Dahua, Hikvision, etc.),
 * destaca los campos detectados automáticamente frente a los que requieren atención,
 * y permite al ingeniero editar cualquier parámetro y elegir con checkboxes qué variantes persistir en MySQL.
 */
import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import {
  CameraCategoryType,
  CameraLensType,
} from "@/domain/types";
import {
  SENSOR_FORMAT_PRESETS,
  sensorDimensionsFromLabel,
} from "@/domain/optics/OpticalStrategy";
import {
  DatasheetCandidateDto,
  DatasheetParseSummary,
} from "@/infrastructure/api/CctvApiFacade";
import { Button, Input, Select } from "@/presentation/components/ui";

interface Props {
  isOpen: boolean;
  filename: string;
  parseResult: DatasheetParseSummary | null;
  isConfirming: boolean;
  onConfirmSave: (selectedCandidates: DatasheetCandidateDto[]) => void;
  onClose: () => void;
}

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

export const DatasheetPreviewModal: React.FC<Props> = ({
  isOpen,
  filename,
  parseResult,
  isConfirming,
  onConfirmSave,
  onClose,
}) => {
  const [draftCandidates, setDraftCandidates] = useState<DatasheetCandidateDto[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!parseResult) return;
    setDraftCandidates(structuredClone(parseResult.candidates));
    const initSel: Record<number, boolean> = {};
    parseResult.candidates.forEach((_, idx) => {
      initSel[idx] = true;
    });
    setSelectedIndices(initSel);
  }, [parseResult]);

  if (!isOpen || !parseResult) return null;

  const updateCandidate = (idx: number, patch: Partial<DatasheetCandidateDto>) => {
    setDraftCandidates((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const selectedList = draftCandidates.filter((_, idx) => selectedIndices[idx]);

  const variantModeLabel =
    parseResult.variantMode === "fixed_variants"
      ? `Lente Fijo con ${draftCandidates.length} Variantes Independientes`
      : parseResult.variantMode === "varifocal_single"
        ? "Lente Varifocal / Motorizado (Registro Único)"
        : "Lente Fijo (Variante Única)";

  return (
    <div className="fixed inset-0 z-50 m-0 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="flex w-full max-w-5xl flex-col max-h-[90vh] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-xl">
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-[#005BAA] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-sky-200" />
            <div>
              <h3 className="text-sm font-bold">
                Revisión de Extracción Inteligente de Datasheet PDF
              </h3>
              <p className="text-[11px] text-sky-100">
                Archivo: <strong>{filename}</strong> ({parseResult.pageCount} pág.) ·
                Fabricante detectado: <strong>{parseResult.vendorDetected}</strong> ·{" "}
                {variantModeLabel}
              </p>
            </div>
          </div>
          <Button
            variant="inverse"
            size="icon-sm"
            onClick={onClose}
            icon={<X className="h-4 w-4" />}
          />
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Aviso de Regla de Oro y advertencias */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#005BAA] shrink-0" />
              <span>
                <strong>Vista Previa Obligatoria:</strong> Verifica o ajusta cualquier
                parámetro óptico antes de confirmar el guardado en MySQL.
              </span>
            </div>
            <span className="rounded-md bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#005BAA] border border-sky-200">
              {selectedList.length} de {draftCandidates.length} variante(s) marcada(s)
            </span>
          </div>

          {parseResult.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 space-y-1">
              {parseResult.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Tarjetas editables por cada variante candidata */}
          <div className="space-y-4">
            {draftCandidates.map((cand, idx) => {
              const isChecked = Boolean(selectedIndices[idx]);
              return (
                <div
                  key={idx}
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
                        onChange={(e) =>
                          setSelectedIndices((prev) => ({
                            ...prev,
                            [idx]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-[#005BAA]"
                      />
                      <span className="text-sm font-bold text-slate-900">
                        Variante #{idx + 1}: {cand.brand} {cand.model}
                      </span>
                      <span className="rounded-md bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#005BAA]">
                        Lente {cand.lensSpec} mm
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        {cand.detectedFields.length} campos auto-detectados
                      </span>
                      {cand.attentionFields.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-700">
                          <AlertTriangle className="h-3 w-3" />
                          Revisar:{" "}
                          {cand.attentionFields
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
                      value={cand.brand}
                      onChange={(e) =>
                        updateCandidate(idx, { brand: e.target.value })
                      }
                    />
                    <Input
                      inputSize="sm"
                      label="Modelo (Variante)"
                      value={cand.model}
                      onChange={(e) =>
                        updateCandidate(idx, { model: e.target.value })
                      }
                    />
                    <Input
                      inputSize="sm"
                      label="Part Number / SKU"
                      value={cand.partNumber ?? ""}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          partNumber: e.target.value || null,
                        })
                      }
                    />
                    <Select
                      selectSize="sm"
                      label="Categoría"
                      value={cand.category}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          category: e.target.value as CameraCategoryType,
                        })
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
                      value={cand.megapixels}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          megapixels: parseFloat(e.target.value) || 4,
                        })
                      }
                    />
                    <Input
                      inputSize="sm"
                      label="Ancho (px)"
                      type="number"
                      value={cand.resolutionWidthPx}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          resolutionWidthPx: parseInt(e.target.value, 10) || 1920,
                        })
                      }
                    />
                    <Input
                      inputSize="sm"
                      label="Alto (px)"
                      type="number"
                      value={cand.resolutionHeightPx}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          resolutionHeightPx: parseInt(e.target.value, 10) || 1080,
                        })
                      }
                    />
                    <Select
                      selectSize="sm"
                      label="Sensor CMOS"
                      value={cand.sensorFormatLabel}
                      onChange={(e) => {
                        const dims = sensorDimensionsFromLabel(e.target.value);
                        updateCandidate(idx, {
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
                      value={cand.sensorWidthMm}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          sensorWidthMm: parseFloat(e.target.value) || 5.37,
                        })
                      }
                    />
                    <Input
                      inputSize="sm"
                      label="Sensor H (mm)"
                      type="number"
                      step="0.01"
                      value={cand.sensorHeightMm}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          sensorHeightMm: parseFloat(e.target.value) || 3.02,
                        })
                      }
                    />
                  </div>

                  {/* Fila 3: Lente, FOV Oficial, IR y Protección */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-7">
                    <Select
                      selectSize="sm"
                      label="Tipo Lente"
                      value={cand.lensType}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          lensType: e.target.value as CameraLensType,
                        })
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
                      value={cand.lensSpec}
                      onChange={(e) =>
                        updateCandidate(idx, { lensSpec: e.target.value })
                      }
                    />
                    <Input
                      inputSize="sm"
                      label="Focal Base"
                      type="number"
                      step="0.1"
                      value={cand.defaultFocalMm}
                      onChange={(e) =>
                        updateCandidate(idx, {
                          defaultFocalMm: parseFloat(e.target.value) || 2.8,
                        })
                      }
                    />
                    <Input
                      inputSize="sm"
                      label="HFOV Oficial (°)"
                      type="number"
                      step="0.5"
                      value={cand.officialHfovDeg ?? ""}
                      onChange={(e) =>
                        updateCandidate(idx, {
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
                      value={cand.officialVfovDeg ?? ""}
                      onChange={(e) =>
                        updateCandidate(idx, {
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
                      value={cand.irRangeM}
                      onChange={(e) => {
                        const ir = parseFloat(e.target.value) || 30;
                        updateCandidate(idx, {
                          irRangeM: ir,
                          defaultReachM: ir,
                        });
                      }}
                    />
                    <Input
                      inputSize="sm"
                      label="IP / IK"
                      value={[cand.ipRating, cand.ikRating].filter(Boolean).join(" / ")}
                      onChange={(e) => {
                        const parts = e.target.value.split("/").map((s) => s.trim());
                        updateCandidate(idx, {
                          ipRating: parts[0] || null,
                          ikRating: parts[1] || null,
                        });
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-xs text-slate-500">
            Ningún dato se guarda en MySQL hasta que presiones el botón de confirmación.
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isConfirming}
              disabled={selectedList.length === 0}
              onClick={() => onConfirmSave(selectedList)}
              icon={<Save className="h-4 w-4" />}
            >
              Guardar {selectedList.length} Variante(s) en Catálogo Global
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
