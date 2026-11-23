"use client";

/**
 * Capa de Presentación - Catálogo: ExcelImportResultModal
 * Responsabilidad Única (SRP): Mostrar el resumen estructurado tras la carga masiva
 * de una plantilla Excel (.xlsx), detallando cámaras creadas, actualizadas y el
 * listado exacto de filas con error (número de fila + motivo).
 */
import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  X,
} from "lucide-react";
import { ExcelCatalogImportSummary } from "@/infrastructure/api/CctvApiFacade";
import { Button } from "@/presentation/components/ui";

interface Props {
  summary: ExcelCatalogImportSummary | null;
  onClose: () => void;
}

export const ExcelImportResultModal: React.FC<Props> = ({ summary, onClose }) => {
  if (!summary) return null;

  return (
    <div className="fixed inset-0 z-50 m-0 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="flex w-full max-w-2xl flex-col max-h-[90vh] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-xl">
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-[#005BAA] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-sky-200" />
            <div>
              <h3 className="text-sm font-bold">
                Resultado de Importación Masiva Excel (.xlsx)
              </h3>
              <p className="text-[11px] text-sky-100">
                Validación fila por fila y deduplicación automática en MySQL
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
          {/* Tarjetas de resumen */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-emerald-700 font-bold text-[11px] uppercase">
                <CheckCircle2 className="h-4 w-4" />
                <span>Creadas</span>
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-800">
                {summary.createdCount}
              </div>
              <span className="text-[10.5px] text-emerald-700">
                Nuevos modelos en catálogo
              </span>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-[#005BAA] font-bold text-[11px] uppercase">
                <RefreshCw className="h-4 w-4" />
                <span>Actualizadas</span>
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#005BAA]">
                {summary.updatedCount}
              </div>
              <span className="text-[10.5px] text-sky-800">
                Existentes sincronizadas
              </span>
            </div>

            <div
              className={`rounded-xl border p-3 text-center ${
                summary.errorCount > 0
                  ? "border-rose-200 bg-rose-50/70"
                  : "border-slate-200 bg-slate-50"
              }`}
            >
              <div
                className={`flex items-center justify-center gap-1.5 font-bold text-[11px] uppercase ${
                  summary.errorCount > 0 ? "text-rose-700" : "text-slate-500"
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
                <span>Filas con Error</span>
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-bold ${
                  summary.errorCount > 0 ? "text-rose-700" : "text-slate-700"
                }`}
              >
                {summary.errorCount}
              </div>
              <span className="text-[10.5px] text-slate-500">
                Omitidas por validación
              </span>
            </div>
          </div>

          {/* Detalle de errores por fila */}
          {summary.errors.length > 0 ? (
            <div className="rounded-xl border border-rose-200 bg-white overflow-hidden">
              <div className="border-b border-rose-200 bg-rose-50 px-3.5 py-2 font-bold text-rose-800 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-rose-600" />
                <span>
                  Detalle de Filas con Error ({summary.errors.length})
                </span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-3 py-2 w-24">Fila Excel</th>
                    <th className="px-3 py-2 w-44">Equipo / Modelo</th>
                    <th className="px-3 py-2">Motivo del Rechazo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {summary.errors.map((err, idx) => (
                    <tr key={`${err.rowNumber}-${idx}`} className="hover:bg-rose-50/30">
                      <td className="px-3 py-2 font-mono font-bold text-rose-700">
                        Fila #{err.rowNumber}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        {err.modelLabel}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{err.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Todas las filas del archivo Excel fueron validadas y procesadas sin errores.
              </span>
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 items-center justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
          <Button variant="primary" size="sm" onClick={onClose}>
            Entendido
          </Button>
        </div>
      </div>
    </div>
  );
};
