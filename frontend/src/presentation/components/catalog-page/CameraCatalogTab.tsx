"use client";

/**
 * Capa de Presentación - Catálogo: CameraCatalogTab
 * Responsabilidad Única (SRP): Orquestar la pestaña de Cámaras CCTV en /catalogo,
 * coordinando los canales de ingesta (CameraIngestionToolbar, CameraCatalogForm)
 * con CameraCatalogTable y los modales de revisión Excel/Datasheet PDF.
 */
import React, { useRef, useState } from "react";
import { Lock } from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import {
  CctvApiFacade,
  DatasheetCandidateDto,
  DatasheetParseSummary,
  ExcelCatalogImportSummary,
} from "@/infrastructure/api/CctvApiFacade";
import {
  CameraCatalogForm,
  CameraFormState,
  cameraItemToFormState,
  INITIAL_CAMERA_FORM_STATE,
} from "./CameraCatalogForm";
import { CameraCatalogTable } from "./CameraCatalogTable";
import { CameraIngestionToolbar } from "./CameraIngestionToolbar";
import { ExcelImportResultModal } from "./ExcelImportResultModal";
import { DatasheetPreviewModal } from "./DatasheetPreviewModal";

interface Props {
  catalog: CameraCatalogItem[];
  canManageCameras?: boolean;
  onCatalogChanged: (nextCatalog: CameraCatalogItem[], updatedItem?: CameraCatalogItem) => void;
  onNotify: (msg: string) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("No se pudo leer el archivo seleccionado."));
    reader.readAsDataURL(file);
  });
}

export const CameraCatalogTab: React.FC<Props> = ({
  catalog,
  canManageCameras = true,
  onCatalogChanged,
  onNotify,
}) => {
  const [form, setForm] = useState<CameraFormState>(INITIAL_CAMERA_FORM_STATE);
  const [isSaving, setIsSaving] = useState(false);
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvText, setCsvText] = useState(
    'Dahua, DH-IPC-HDBW3649E-S-IL, 6, 2.8, 1/2.7", 30\nHikvision, DS-2CD2143G2-I, 4, 2.8, 1/3", 30'
  );

  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [isDownloadingExcel, setIsDownloadingExcel] = useState(false);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [excelImportSummary, setExcelImportSummary] = useState<ExcelCatalogImportSummary | null>(null);
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [isConfirmingPdf, setIsConfirmingPdf] = useState(false);
  const [datasheetFilename, setDatasheetFilename] = useState("");
  const [datasheetResult, setDatasheetResult] = useState<DatasheetParseSummary | null>(null);

  const handleSave = async () => {
    if (!form.brand.trim() || !form.model.trim()) return;
    setIsSaving(true);
    try {
      const parsedLens = parseLensSpec(form.lensSpec);
      const offH = form.officialHfovDeg.trim() ? parseFloat(form.officialHfovDeg) : null;
      const offV = form.officialVfovDeg.trim() ? parseFloat(form.officialVfovDeg) : null;
      const wdr = form.wdrDb.trim() ? parseInt(form.wdrDb, 10) : null;
      const maxFps = form.maxFps.trim() ? parseInt(form.maxFps, 10) : null;
      const shutterDenom = form.minShutterDenominator.trim()
        ? parseInt(form.minShutterDenominator, 10)
        : null;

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
        maxFps: typeof maxFps === "number" && Number.isFinite(maxFps) ? maxFps : null,
        minShutterDenominator:
          typeof shutterDenom === "number" && Number.isFinite(shutterDenom) ? shutterDenom : null,
        supportsHlc: form.supportsHlc,
        supportsSmartIr: form.supportsSmartIr,
        lprProcessingMode: form.lprProcessingMode,
        ipRating: form.ipRating.trim() || null,
        ikRating: form.ikRating.trim() || null,
        powerSpec: form.powerSpec.trim() || null,
      });

      const exists = catalog.some((c) => c.id === item.id);
      const next = exists ? catalog.map((c) => (c.id === item.id ? item : c)) : [...catalog, item];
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
      if (form.id === item.id) setForm(INITIAL_CAMERA_FORM_STATE);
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
      if (form.id && deletedIds.has(form.id)) setForm(INITIAL_CAMERA_FORM_STATE);
    }
    onNotify(
      failedCount === 0
        ? `${deletedIds.size} cámaras eliminadas del catálogo.`
        : `Se eliminaron ${deletedIds.size} cámaras; ${failedCount} no pudieron eliminarse.`
    );
  };

  const handleImportCsv = async () => {
    if (!csvText.trim()) return;
    setIsSaving(true);
    try {
      const imported = await CctvApiFacade.importCatalogCsv(csvText);
      onCatalogChanged(await CctvApiFacade.fetchCatalog());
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
      onNotify(err instanceof Error ? err.message : "No se pudo descargar la plantilla Excel");
    } finally {
      setIsDownloadingExcel(false);
    }
  };

  const handleExcelFileSelected = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      onNotify("Por favor selecciona un archivo Excel con extensión .xlsx");
      return;
    }
    setIsImportingExcel(true);
    try {
      const base64 = await readFileAsDataUrl(file);
      if (!base64) return;
      const summary = await CctvApiFacade.importCatalogExcel(base64);
      onCatalogChanged(await CctvApiFacade.fetchCatalog());
      setExcelImportSummary(summary);
      onNotify(
        `Excel procesado: ${summary.createdCount} creadas, ${summary.updatedCount} actualizadas, ${summary.errorCount} con error.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Error importando archivo Excel");
    } finally {
      setIsImportingExcel(false);
    }
  };

  const handlePdfDatasheetSelected = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      onNotify("Por favor selecciona una hoja de datos en formato .pdf");
      return;
    }
    setIsParsingPdf(true);
    setDatasheetFilename(file.name);
    try {
      const base64 = await readFileAsDataUrl(file);
      if (!base64) return;
      setDatasheetResult(await CctvApiFacade.parseCatalogDatasheetPdf(base64, file.name));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Error analizando Datasheet PDF en el motor Python");
    } finally {
      setIsParsingPdf(false);
    }
  };

  const handleConfirmDatasheetCandidates = async (selectedCandidates: DatasheetCandidateDto[]) => {
    if (selectedCandidates.length === 0) return;
    setIsConfirmingPdf(true);
    try {
      let lastSaved: CameraCatalogItem | undefined;
      for (const cand of selectedCandidates) {
        const existing = catalog.find((item) => {
          if (cand.partNumber && item.partNumber) {
            return item.partNumber.trim().toLowerCase() === cand.partNumber.trim().toLowerCase();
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
      onCatalogChanged(await CctvApiFacade.fetchCatalog(), lastSaved);
      setDatasheetResult(null);
      onNotify(`Se guardaron ${selectedCandidates.length} variante(s) desde el Datasheet PDF en el catálogo global.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Error guardando variantes del Datasheet PDF");
    } finally {
      setIsConfirmingPdf(false);
    }
  };

  return (
    <>
      <div className="space-y-5">
        {canManageCameras ? (
          <>
            <CameraIngestionToolbar
              canManageCameras={canManageCameras}
              excelInputRef={excelInputRef}
              pdfInputRef={pdfInputRef}
              isDownloadingExcel={isDownloadingExcel}
              isImportingExcel={isImportingExcel}
              isParsingPdf={isParsingPdf}
              isSavingCsv={isSaving}
              showCsvPanel={showCsvPanel}
              csvText={csvText}
              onDownloadExcelTemplate={handleDownloadExcelTemplate}
              onExcelFileSelected={(file) => void handleExcelFileSelected(file)}
              onPdfDatasheetSelected={(file) => void handlePdfDatasheetSelected(file)}
              onToggleCsvPanel={() => setShowCsvPanel((v) => !v)}
              onChangeCsvText={setCsvText}
              onImportCsv={() => void handleImportCsv()}
            />

            <CameraCatalogForm
              form={form}
              isSaving={isSaving}
              onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
              onSubmit={() => void handleSave()}
              onReset={() => setForm(INITIAL_CAMERA_FORM_STATE)}
            />
          </>
        ) : (
          <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 shadow-2xs">
            <Lock className="h-4 w-4 shrink-0 text-[#005BAA]" />
            <span>
              <strong>Modo solo lectura</strong> — Catálogo gestionado por administración.
            </span>
          </div>
        )}

        <CameraCatalogTable
          catalog={catalog}
          canManageCameras={canManageCameras}
          editingCameraId={canManageCameras ? form.id : undefined}
          onEditCamera={(item) => {
            if (!canManageCameras) return;
            setForm(cameraItemToFormState(item));
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onDeleteCamera={handleDelete}
          onDeleteManyCameras={handleDeleteMany}
        />
      </div>

      {canManageCameras && (
        <>
          <ExcelImportResultModal
            summary={excelImportSummary}
            onClose={() => setExcelImportSummary(null)}
          />
          <DatasheetPreviewModal
            isOpen={datasheetResult !== null}
            filename={datasheetFilename}
            parseResult={datasheetResult}
            isConfirming={isConfirmingPdf}
            onConfirmSave={handleConfirmDatasheetCandidates}
            onClose={() => setDatasheetResult(null)}
          />
        </>
      )}
    </>
  );
};
