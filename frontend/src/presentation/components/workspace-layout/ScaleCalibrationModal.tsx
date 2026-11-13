/**
 * Capa de Presentación - Layout: ScaleCalibrationModal
 * Responsabilidad Única (SRP): Presentar el diálogo modal compacto para calibrar la escala
 * métrica real del plano arquitectónico (px/m), sincronizar/anclar las posiciones de muros
 * y cámaras para evitar desfases visuales, y recuperar alineación si hubo desfases previos.
 */
import React, { useEffect, useState } from "react";
import { Ruler, X, RotateCcw, ArrowRight } from "lucide-react";
import { Button, Input } from "@/presentation/components/ui";

export interface ScaleCalibrationModalProps {
  isOpen: boolean;
  pendingCalibPx: number | null;
  calibRealMetersInput: string;
  onRealMetersChange: (value: string) => void;
  currentScale: number;
  keepElementsPinned: boolean;
  onToggleKeepElementsPinned: (checked: boolean) => void;
  onConfirm: (e?: React.FormEvent, customNewScale?: number) => void;
  onCancel: () => void;
  onRealignShiftedElements?: (fromScale: number, toScale?: number) => void;
  onStartMeasuring?: () => void;
  hasElements?: boolean;
}

export const ScaleCalibrationModal: React.FC<ScaleCalibrationModalProps> = ({
  isOpen,
  pendingCalibPx,
  calibRealMetersInput,
  onRealMetersChange,
  currentScale,
  keepElementsPinned,
  onToggleKeepElementsPinned,
  onConfirm,
  onCancel,
  onRealignShiftedElements,
  onStartMeasuring,
  hasElements = true,
}) => {
  const [manualScaleInput, setManualScaleInput] = useState(String(currentScale));
  const [previousScaleForRealign, setPreviousScaleForRealign] = useState("25");

  useEffect(() => {
    if (isOpen) {
      setManualScaleInput(String(currentScale));
    }
  }, [isOpen, currentScale]);

  if (!isOpen) return null;

  const realMetersNum = parseFloat(calibRealMetersInput) || 0;
  const calculatedScaleFromMeasurement =
    pendingCalibPx && realMetersNum > 0.05
      ? Math.round(pendingCalibPx / realMetersNum)
      : null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingCalibPx !== null) {
      onConfirm(e);
    } else {
      const s = parseInt(manualScaleInput, 10);
      if (s && s >= 5 && s <= 200) {
        onConfirm(e, s);
      }
    }
  };

  const handleRealignClick = () => {
    const fromS = parseInt(previousScaleForRealign, 10);
    if (fromS && fromS > 0 && onRealignShiftedElements) {
      onRealignShiftedElements(fromS, currentScale);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <form
        onSubmit={handleManualSubmit}
        className="relative flex w-full max-w-md max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl text-slate-800"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Ruler className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 leading-tight">
                Calibración y Escala del Plano
              </h3>
              <p className="text-[11px] text-slate-500">
                Escala actual:{" "}
                <strong className="text-emerald-700 font-semibold">{currentScale} px/m</strong>
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onCancel}
            icon={<X className="h-4 w-4" />}
            title="Cerrar ventana"
          />
        </div>

        {/* Cuerpo desplazable para pantallas pequeñas */}
        <div className="flex-1 overflow-y-auto px-5 py-3.5 flex flex-col gap-3">
          {/* Caso A: Se trazó una línea con la regla */}
          {pendingCalibPx !== null ? (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sky-900">Medida con regla:</span>
                <span className="font-mono font-bold text-sky-800 bg-white px-2 py-0.5 rounded border border-sky-200">
                  {pendingCalibPx.toFixed(1)} px
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-sky-900 mb-1">
                  Equivalencia real en el plano:
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    step="0.01"
                    min="0.1"
                    autoFocus
                    value={calibRealMetersInput}
                    onChange={(e) => onRealMetersChange(e.target.value)}
                    className="font-mono text-sm bg-white"
                  />
                  <span className="text-xs font-semibold text-sky-800 shrink-0">metros</span>
                </div>
              </div>

              {calculatedScaleFromMeasurement && (
                <div className="flex items-center justify-between pt-1.5 border-t border-sky-200/60 text-[11px]">
                  <span className="text-sky-700">Nueva escala calculada:</span>
                  <span className="font-bold text-emerald-700 font-mono text-xs">
                    {calculatedScaleFromMeasurement} px/m
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Caso B: Apertura manual sin trazo de regla */
            <div className="flex flex-col gap-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs flex flex-col gap-1.5">
                <label className="font-semibold text-slate-800 text-xs">
                  Escala numérica (px/m):
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min="5"
                    max="200"
                    value={manualScaleInput}
                    onChange={(e) => setManualScaleInput(e.target.value)}
                    className="font-mono text-sm bg-white"
                  />
                  <span className="text-xs font-medium text-slate-500 shrink-0">px/m</span>
                </div>
              </div>

              {onStartMeasuring && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 px-3 py-2.5 bg-white">
                  <div className="text-xs">
                    <span className="font-semibold text-slate-800 block">
                      ¿Medir cota sobre el plano?
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Traza una línea sobre una medida conocida.
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onStartMeasuring}
                    icon={<Ruler className="h-3.5 w-3.5 text-emerald-600" />}
                    className="shrink-0"
                  >
                    Medir con Regla
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Opción crítica: Mantener elementos anclados al plano */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs hover:bg-slate-100 transition-colors">
            <input
              type="checkbox"
              checked={keepElementsPinned}
              onChange={(e) => onToggleKeepElementsPinned(e.target.checked)}
              className="mt-0.5 accent-emerald-600 rounded"
            />
            <div className="flex flex-col">
              <span className="font-semibold text-slate-800">
                Mantener muros y cámaras fijos sobre el plano
              </span>
              <span className="text-[11px] text-slate-500 mt-0.5">
                Recalcula los metros para que los trazos no se muevan de la imagen.
              </span>
            </div>
          </label>

          {/* ASISTENTE DE RECUPERACIÓN: Re-alinear muros desfasados */}
          {hasElements && onRealignShiftedElements && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 flex flex-col gap-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-950">
                <RotateCcw className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                <span>¿Muros corridos de una calibración previa?</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-snug">
                Compensa el desfase devolviendo los muros a su posición sobre el plano:
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-600">Origen:</span>
                <Input
                  type="number"
                  inputSize="sm"
                  fullWidth={false}
                  value={previousScaleForRealign}
                  onChange={(e) => setPreviousScaleForRealign(e.target.value)}
                  className="w-16 font-mono text-center border-amber-300"
                />
                <span className="text-[11px] text-slate-500">px/m</span>
                <ArrowRight className="h-3 w-3 text-amber-600" />
                <span className="text-[11px] text-slate-700 font-semibold">
                  {currentScale} px/m
                </span>
                <Button
                  type="button"
                  variant="primary"
                  size="xs"
                  onClick={handleRealignClick}
                  icon={<RotateCcw className="h-3 w-3" />}
                  className="ml-auto bg-amber-700 hover:bg-amber-800 text-white"
                >
                  Re-alinear Muros
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Pie fijo siempre visible */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="sm">
            {pendingCalibPx !== null ? "Aplicar Escala" : "Guardar Escala"}
          </Button>
        </div>
      </form>
    </div>
  );
};
