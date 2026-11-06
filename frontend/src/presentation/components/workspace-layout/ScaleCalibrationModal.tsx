/**
 * Capa de Presentación - Layout: ScaleCalibrationModal
 * Responsabilidad Única (SRP): Presentar el diálogo modal flotante para ingresar
 * la equivalencia en metros de un segmento medido en píxeles y calibrar la escala real.
 */
import React from "react";
import { Button, Input } from "@/presentation/components/ui";

export interface ScaleCalibrationModalProps {
  pendingCalibPx: number | null;
  calibRealMetersInput: string;
  onRealMetersChange: (value: string) => void;
  onConfirm: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const ScaleCalibrationModal: React.FC<ScaleCalibrationModalProps> = ({
  pendingCalibPx,
  calibRealMetersInput,
  onRealMetersChange,
  onConfirm,
  onCancel,
}) => {
  if (pendingCalibPx === null) return null;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <form
        onSubmit={onConfirm}
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl text-slate-800"
      >
        <h3 className="text-sm font-bold text-slate-900">
          Calibración Visual de Escala Real
        </h3>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          Longitud medida sobre el plano:{" "}
          <strong className="text-slate-900 font-semibold">
            {pendingCalibPx.toFixed(1)} píxeles
          </strong>
          . Ingresa a cuántos metros reales equivale este segmento:
        </p>
        <div className="mt-4 flex items-center gap-2">
          <Input
            type="number"
            step="0.01"
            min="0.1"
            autoFocus
            value={calibRealMetersInput}
            onChange={(e) => onRealMetersChange(e.target.value)}
            className="font-mono text-sm"
          />
          <span className="text-xs font-semibold text-slate-500 shrink-0">metros</span>
        </div>
        <div className="mt-5 flex justify-end gap-2 text-xs">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Aplicar Escala
          </Button>
        </div>
      </form>
    </div>
  );
};

