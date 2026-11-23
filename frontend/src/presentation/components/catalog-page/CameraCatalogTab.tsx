"use client";

/**
 * Capa de Presentación - Catálogo: CameraCatalogTab
 * Responsabilidad Única (SRP): Orquestar la pestaña de Cámaras CCTV en /catalogo,
 * coordinando los 3 canales de ingreso (Formulario Técnico, Plantilla Excel .xlsx y
 * Extractor Inteligente de Datasheets PDF) con CameraCatalogTable y los modales de revisión.
 */
import React, { useRef, useState } from "react";
import {
  Camera,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
} from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import {
  CctvApiFacade,
  DatasheetCandidateDto,
  DatasheetParseSummary,
  ExcelCatalogImportSummary,
} from "@/infrastructure/api/CctvApiFacade";
import { Button } from "@/presentation/components/ui";
import {
  CameraCatalogForm,
  CameraFormState,
  cameraItemToFormState,
  INITIAL_CAMERA_FORM_STATE,
} from "./CameraCatalogForm";
import { CameraCatalogTable } from "./CameraCatalogTable";
import { ExcelImportResultModal } from "./ExcelImportResultModal";
import { DatasheetPreviewModal } from "./DatasheetPreviewModal";

interface Props {
  catalog: CameraCatalogItem[];
  onCatalogChanged: (
    nextCatalog: CameraCatalogItem[],
    updatedItem?: CameraCatalogItem
  ) => void;
  onNotify: (msg: string) => void;
}

export const CameraCatalogTab: React.FC<Props> = ({
  catalog,
  onCatalogChanged,
  onNotify,
}) => {
  const [form, setForm] = useState<CameraFormState>(INITIAL_CAMERA_FORM_STATE);
  const [isSaving, setIsSaving] = useState(false);
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState(
    'Dahua, DH-IPC-HDBW3649E-S-IL, 6, 2.8, 1/2.7", 30\nHikvision, DS-2CD2143G2-I, 4, 2.8, 1/3", 30'
  );

  // Estados Canal 2 (Excel .xlsx) y Canal 3 (Datasheet PDF)
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [isDownloadingExcel, setIsDownloadingExcel] = useState(false);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [excelImportSummary, setExcelImportSummary] =
    useState<ExcelCatalogImportSummary | null>(null);

  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [isConfirmingPdf, setIsConfirmingPdf] = useState(false);
  const [datasheetFilename, setDatasheetFilename] = useState("");
  const [datasheetResult, setDatasheetResult] =
    useState<DatasheetParseSummary | null>(null);

  const handleSave = async () => {
    if (!form.brand.trim() || !form.model.trim()) return;
    setIsSaving(true);
    try {
      const parsedLens = parseLensSpec(form.lensSpec);
      const offH = form.officialHfovDeg.trim()
        ? parseFloat(form.officialHfovDeg)
        : null;
      const offV = form.officialVfovDeg.trim()
        ? parseFloat(form.officialVfovDeg)
        : null;
      const wdr = form.wdrDb.trim() ? parseInt(form.wdrDb, 10) : null;

      const { item, syncedCameras } = await CctvApiFacade.saveCatalogItem({
        id: form.id,
        brand: form.brand.trim(),
        model: form.model.trim(),
        partNumber: form.partNumber.trim() || null,
        category: form.category,
        megapixels: form.megapixels,
        resolutionWidthPx: form.resolutionWidthPx,
        resolutionHeightPx: form.resolutionHeightPx,
        sensorFormatLabel: form.sensorFormatLabel,
        sensorWidthMm: form.sensorWidthMm,
        sensorHeightMm: form.sensorHeightMm,
        lensType: form.lensType,
        lensSpec: form.lensSpec.trim(),
        minFocalMm: parsedLens.minMm,
        maxFocalMm: parsedLens.maxMm,
        defaultFocalMm: form.defaultFocalMm,
        officialHfovDeg: Number.isFinite(offH) ? offH : null,
        officialVfovDeg: Number.isFinite(offV) ? offV : null,
        irRangeM: form.irRangeM,
        defaultReachM: form.defaultReachM,
        wdrDb: Number.isFinite(wdr) ? wdr : null,
        ipRating: form.ipRating.trim() || null,
        ikRating: form.ikRating.trim() || null,
        powerSpec: form.powerSpec.trim() || null,
      });

      const exists = catalog.some((c) => c.id === item.id);
      const next = exists
        ? catalog.map((c) => (c.id === item.id ? item : c))
        : [...catalog, item];

      onCatalogChanged(next, item);
      setForm(INITIAL_CAMERA_FORM_STATE);
      onNotify(
        exists
          ? `Modelo ${item.brand} ${item.model} actualizado (${syncedCameras} cámara(s) sincronizadas en proyectos).`
          : `Modelo ${item.brand} ${item.model} registrado en el catálogo global.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Error guardando cámara");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: CameraCatalogItem) => {
    try {
      await CctvApiFacade.deleteCatalogItem(item.id);
      onCatalogChanged(catalog.filter((c) => c.id !== item.id));
      if (form.id === item.id) {
        setForm(INITIAL_CAMERA_FORM_STATE);
      }
      onNotify(`Cámara ${item.brand} ${item.model} eliminada del catálogo.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "No se pudo eliminar el modelo");
    }
  };

  const handleDeleteMany = async (items: CameraCatalogItem[]) => {
    if (items.length === 0) return;
    if (items.length === 1) {
      await handleDelete(items[0]);
      return;
    }

    const deletedIds = new Set<string>();
    let failedCount = 0;

    for (const item of items) {
      try {
        await CctvApiFacade.deleteCatalogItem(item.id);
        deletedIds.add(item.id);
      } catch {
        failedCount++;
      }
    }

    if (deletedIds.size > 0) {
      onCatalogChanged(catalog.filter((c) => !deletedIds.has(c.id)));
      if (form.id && deletedIds.has(form.id)) {
        setForm(INITIAL_CAMERA_FORM_STATE);
      }
    }

    if (failedCount === 0) {
      onNotify(`${deletedIds.size} cámaras eliminadas del catálogo.`);
    } else {
      onNotify(
        `Se eliminaron ${deletedIds.size} cámaras; ${failedCount} no pudieron eliminarse.`
      );
    }
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setIsSaving(true);
    try {
      const imported = await CctvApiFacade.importCatalogCsv(csvText);
      const refreshed = await CctvApiFacade.fetchCatalog();
      onCatalogChanged(refreshed);
      setShowCsvPanel(false);
      onNotify(`Se importaron ${imported.length} modelos de cámaras al catálogo global.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Error importando CSV");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadExcelTemplate = async () => {
    setIsDownloadingExcel(true);
    try {
      await CctvApiFacade.downloadCatalogExcelTemplate();
      onNotify("Plantilla Excel (.xlsx) descargada con éxito.");
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : "No se pudo descargar la plantilla Excel"
      );
    } finally {
      setIsDownloadingExcel(false);
    }
  };

  const handleExcelFileSelected = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      onNotify("Por favor selecciona un archivo Excel con extensión .xlsx");
      return;
    }
    setIsImportingExcel(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = typeof reader.result === "string" ? reader.result : "";
      if (!base64) {
        setIsImportingExcel(false);
        return;
      }
      try {
        const summary = await CctvApiFacade.importCatalogExcel(base64);
        const refreshed = await CctvApiFacade.fetchCatalog();
        onCatalogChanged(refreshed);
        setExcelImportSummary(summary);
        onNotify(
          `Excel procesado: ${summary.createdCount} creadas, ${summary.updatedCount} actualizadas, ${summary.errorCount} con error.`
        );
      } catch (err) {
        onNotify(
          err instanceof Error ? err.message : "Error importando archivo Excel"
        );
      } finally {
        setIsImportingExcel(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePdfDatasheetSelected = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      onNotify("Por favor selecciona una hoja de datos en formato .pdf");
      return;
    }
    setIsParsingPdf(true);
    setDatasheetFilename(file.name);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = typeof reader.result === "string" ? reader.result : "";
      if (!base64) {
        setIsParsingPdf(false);
        return;
      }
      try {
        const parsed = await CctvApiFacade.parseCatalogDatasheetPdf(
          base64,
          file.name
        );
        setDatasheetResult(parsed);
      } catch (err) {
        onNotify(
          err instanceof Error
            ? err.message
            : "Error analizando Datasheet PDF en el motor Python"
        );
      } finally {
        setIsParsingPdf(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmDatasheetCandidates = async (
    selectedCandidates: DatasheetCandidateDto[]
  ) => {
    if (selectedCandidates.length === 0) return;
    setIsConfirmingPdf(true);
    try {
      let lastSaved: CameraCatalogItem | undefined;
      for (const cand of selectedCandidates) {
        const existing = catalog.find((item) => {
          if (
            cand.partNumber &&
            item.partNumber &&
            item.partNumber.trim().toLowerCase() ===
              cand.partNumber.trim().toLowerCase()
          ) {
            return true;
          }
          return (
            item.brand.trim().toLowerCase() === cand.brand.trim().toLowerCase() &&
            item.model.trim().toLowerCase() === cand.model.trim().toLowerCase() &&
            Math.abs(item.defaultFocalMm - cand.defaultFocalMm) < 0.08
          );
        });

        const { item } = await CctvApiFacade.saveCatalogItem({
          id: existing?.id,
          brand: cand.brand,
          model: cand.model,
          partNumber: cand.partNumber,
          category: cand.category,
          megapixels: cand.megapixels,
          resolutionWidthPx: cand.resolutionWidthPx,
          resolutionHeightPx: cand.resolutionHeightPx,
          sensorFormatLabel: cand.sensorFormatLabel,
          sensorWidthMm: cand.sensorWidthMm,
          sensorHeightMm: cand.sensorHeightMm,
          lensType: cand.lensType,
          lensSpec: cand.lensSpec,
          minFocalMm: cand.minFocalMm,
          maxFocalMm: cand.maxFocalMm,
          defaultFocalMm: cand.defaultFocalMm,
          officialHfovDeg: cand.officialHfovDeg,
          officialVfovDeg: cand.officialVfovDeg,
          irRangeM: cand.irRangeM,
          defaultReachM: cand.defaultReachM,
          wdrDb: cand.wdrDb,
          ipRating: cand.ipRating,
          ikRating: cand.ikRating,
          powerSpec: cand.powerSpec,
        });
        lastSaved = item;
      }

      const refreshed = await CctvApiFacade.fetchCatalog();
      onCatalogChanged(refreshed, lastSaved);
      setDatasheetResult(null);
      onNotify(
        `Se guardaron ${selectedCandidates.length} variante(s) desde el Datasheet PDF en el catálogo global.`
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : "Error guardando variantes del Datasheet PDF"
      );
    } finally {
      setIsConfirmingPdf(false);
    }
  };

  return (
    <>
      <div className="space-y-5">
      {/* Barra de Acciones de Ingesta (3 Canales Activos: Manual/CSV, Plantilla Excel .xlsx y Datasheet PDF) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Camera className="h-4 w-4 text-[#005BAA]" />
          <span className="font-semibold text-slate-800">
            Canales de Ingesta Profesional:
          </span>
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
              if (file) handleExcelFileSelected(file);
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
              if (file) handlePdfDatasheetSelected(file);
              e.target.value = "";
            }}
          />

          <Button
            variant="outline"
            size="sm"
            isLoading={isDownloadingExcel}
            onClick={handleDownloadExcelTemplate}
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
            onClick={() => setShowCsvPanel((v) => !v)}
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
            <Button variant="ghost" size="xs" onClick={() => setShowCsvPanel(false)}>
              Cerrar
            </Button>
          </div>
          <textarea
            rows={3}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-800 focus:border-[#005BAA] focus:outline-none"
          />
          <div className="mt-2 flex justify-end">
            <Button
              variant="primary"
              size="sm"
              isLoading={isSaving}
              onClick={handleImportCsv}
            >
              Procesar y Guardar Lote CSV
            </Button>
          </div>
        </div>
      )}

      {/* Formulario Técnico con Simulación Óptica en Vivo */}
      <CameraCatalogForm
        form={form}
        isSaving={isSaving}
        onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
        onSubmit={handleSave}
        onReset={() => setForm(INITIAL_CAMERA_FORM_STATE)}
      />

      {/* Tabla Filtrable de Cámaras (Subcomponente SRP) */}
      <CameraCatalogTable
        catalog={catalog}
        editingCameraId={form.id}
        onEditCamera={(item) => {
          setForm(cameraItemToFormState(item));
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onDeleteCamera={handleDelete}
        onDeleteManyCameras={handleDeleteMany}
      />
      </div>

      {/* Modal de Resultados de Importación Excel (.xlsx) */}
      <ExcelImportResultModal
        summary={excelImportSummary}
        onClose={() => setExcelImportSummary(null)}
      />

      {/* Modal de Revisión Obligatoria de Variantes extraídas de Datasheet PDF */}
      <DatasheetPreviewModal
        isOpen={datasheetResult !== null}
        filename={datasheetFilename}
        parseResult={datasheetResult}
        isConfirming={isConfirmingPdf}
        onConfirmSave={handleConfirmDatasheetCandidates}
        onClose={() => setDatasheetResult(null)}
      />
    </>
  );
};
