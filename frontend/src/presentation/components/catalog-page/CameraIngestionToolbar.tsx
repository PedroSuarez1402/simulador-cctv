"use client";

/**
 * Capa de Presentación - Catálogo: CameraIngestionToolbar
 * Responsabilidad Única (SRP): Renderizar la barra de canales de ingesta del catálogo
 * de cámaras (Plantilla Excel, Extractor PDF Datasheet y panel desplegable CSV).
 */
import React from "react";
import { Camera, Download, FileSpreadsheet, FileText, Upload } from "lucide-react";
import { Button } from "@/presentation/components/ui";

export interface CameraIngestionToolbarProps {
  canManageCameras?: boolean;
  excelInputRef: React.RefObject<HTMLInputElement | null>;
  pdfInputRef: React.RefObject<HTMLInputElement | null>;
  isDownloadingExcel: boolean;
  isImportingExcel: boolean;
  isParsingPdf: boolean;
  isSavingCsv: boolean;
  showCsvPanel: boolean;
  csvText: string;
  onDownloadExcelTemplate: () => void;
  onExcelFileSelected: (file: File) => void;
  onPdfDatasheetSelected: (file: File) => void;
  onToggleCsvPanel: () => void;
  onChangeCsvText: (val: string) => void;
  onImportCsv: () => void;
}

export const CameraIngestionToolbar: React.FC<CameraIngestionToolbarProps> = ({
  canManageCameras = true,
  excelInputRef,
  pdfInputRef,
  isDownloadingExcel,
  isImportingExcel,
  isParsingPdf,
  isSavingCsv,
  showCsvPanel,
  csvText,
  onDownloadExcelTemplate,
  onExcelFileSelected,
  onPdfDatasheetSelected,
  onToggleCsvPanel,
  onChangeCsvText,
  onImportCsv,
}) => {
  if (!canManageCameras) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Camera className="h-4 w-4 text-[#005BAA]" />
          <span className="font-semibold text-slate-800">Canales de Ingesta Profesional:</span>
          <span>
            Formulario Técnico · Plantilla Excel (.xlsx) · Extractor Inteligente de Datasheets PDF
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onExcelFileSelected(file);
              e.target.value = "";
            }}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPdfDatasheetSelected(file);
              e.target.value = "";
            }}
          />

          <Button
            variant="outline"
            size="sm"
            isLoading={isDownloadingExcel}
            onClick={onDownloadExcelTemplate}
            icon={<Download className="h-3.5 w-3.5 text-emerald-700" />}
          >
            Descargar Plantilla Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            isLoading={isImportingExcel}
            onClick={() => excelInputRef.current?.click()}
            icon={<FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />}
          >
            Importar Excel (.xlsx)
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isParsingPdf}
            onClick={() => pdfInputRef.current?.click()}
            icon={<FileText className="h-3.5 w-3.5" />}
          >
            Extraer de Datasheet PDF
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleCsvPanel}
            icon={<Upload className="h-3.5 w-3.5 text-slate-600" />}
          >
            CSV
          </Button>
        </div>
      </div>

      {showCsvPanel && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-2xs">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800">
              Importación Masiva CSV (Formato: Marca, Modelo, Megapixeles, Lente_mm, Sensor, Alcance_m)
            </span>
            <Button variant="ghost" size="xs" onClick={onToggleCsvPanel}>
              Cerrar
            </Button>
          </div>
          <textarea
            rows={3}
            value={csvText}
            onChange={(e) => onChangeCsvText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-[#005BAA] focus:outline-none"
          />
          <div className="mt-2 flex justify-end">
            <Button
              variant="primary"
              size="sm"
              isLoading={isSavingCsv}
              onClick={onImportCsv}
            >
              Procesar y Guardar Lote CSV
            </Button>
          </div>
        </div>
      )}
    </>
  );
};
