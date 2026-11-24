"use client";

/**
 * Capa de Presentación - Catálogo: DatasheetPreviewModal
 * Responsabilidad Única (SRP): Orquestar la vista previa obligatoria tras el análisis
 * de un Datasheet PDF, mostrando la insignia del motor Strategy utilizado (Dahua, Hikvision,
 * Axis) o una advertencia no bloqueante para fabricantes genéricos antes de guardar en MySQL.
 */
import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Cpu,
  FileText,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import {
  DatasheetCandidateDto,
  DatasheetParserStrategyName,
  DatasheetParseSummary,
} from "@/infrastructure/api/CctvApiFacade";
import { Button } from "@/presentation/components/ui";
import { DatasheetCandidateCard } from "./DatasheetCandidateCard";

interface Props {
  isOpen: boolean;
  filename: string;
  parseResult: DatasheetParseSummary | null;
  isConfirming: boolean;
  onConfirmSave: (selectedCandidates: DatasheetCandidateDto[]) => void;
  onClose: () => void;
}

const STRATEGY_LABELS: Record<DatasheetParserStrategyName, string> = {
  dahua: "Dahua",
  hikvision: "Hikvision",
  axis: "Axis",
  hanwha: "Hanwha Vision",
  generic: "Genérico",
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
  const isSupportedBrand = parseResult.isSupportedBrand ?? parseResult.is_supported_brand;
  const strategyKey = parseResult.parserStrategy ?? parseResult.parser_strategy ?? "generic";
  const strategyDisplay = STRATEGY_LABELS[strategyKey] ?? "Genérico";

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
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-[#005BAA] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 shrink-0 text-sky-200" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold">
                  Revisión de Extracción Inteligente de Datasheet PDF
                </h3>
                {isSupportedBrand && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-300/40 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    <Cpu className="h-3 w-3 text-sky-200" />
                    Motor: {strategyDisplay}
                  </span>
                )}
              </div>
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
          {/* Banner ámbar no bloqueante para fabricantes fuera de Dahua / Hikvision / Axis */}
          {!isSupportedBrand && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 shadow-2xs"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="leading-relaxed">
                El motor de lectura automática de datasheets está diseñado y optimizado
                para <strong>Dahua, Hikvision, Axis y Hanwha Vision</strong>. Como este
                archivo pertenece a otro fabricante, algunos valores podrían presentar
                inconsistencias; te recomendamos revisar cada campo con atención o
                realizar la carga manualmente.
              </p>
            </div>
          )}

          {/* Aviso de Regla de Oro */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-slate-700">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#005BAA]" />
              <span>
                <strong>Vista Previa Obligatoria:</strong> Verifica o ajusta cualquier
                parámetro óptico antes de confirmar el guardado en MySQL.
              </span>
            </div>
            <span className="rounded-md border border-sky-200 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#005BAA]">
              {selectedList.length} de {draftCandidates.length} variante(s) marcada(s)
            </span>
          </div>

          {parseResult.warnings.length > 0 && (
            <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
              {parseResult.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Tarjetas editables por cada variante candidata */}
          <div className="space-y-4">
            {draftCandidates.map((cand, idx) => (
              <DatasheetCandidateCard
                key={idx}
                index={idx}
                candidate={cand}
                isChecked={Boolean(selectedIndices[idx])}
                onToggleChecked={(checked) =>
                  setSelectedIndices((prev) => ({ ...prev, [idx]: checked }))
                }
                onUpdate={(patch) => updateCandidate(idx, patch)}
              />
            ))}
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
