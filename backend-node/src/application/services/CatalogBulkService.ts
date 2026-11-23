/**
 * Capa de Aplicación: Servicio de Ingesta Masiva del Catálogo (Excel .xlsx y Datasheets PDF).
 * Responsabilidad Única (SRP): Orquestar la generación/validación fila por fila de plantillas
 * Excel (.xlsx) con deduplicación inteligente y coordinar la extracción de Datasheets PDF
 * con el motor Python sin sobrecargar CctvSimulationFacade.
 */
import {
  CameraCatalogItem,
  CameraCategoryType,
  CameraLensType,
  getResolutionPixelsFromMp,
  inferLensTypeFromSpec,
  parseLensSpecification,
  sensorDimensionsFromLabel,
} from "../../domain/entities/CameraCatalogItem";
import { ExcelCatalogAdapter } from "../../infrastructure/adapters/ExcelCatalogAdapter";
import {
  PythonEngineAdapter,
  PythonParserStrategyType,
} from "../../infrastructure/adapters/PythonEngineAdapter";
import { CatalogAuditActor } from "../facades/CctvSimulationFacade";

const VALID_CATEGORIES = new Set<CameraCategoryType>([
  "dome",
  "bullet",
  "turret",
  "ptz",
  "fisheye",
  "multisensor",
  "box",
]);

const VALID_LENS_TYPES = new Set<CameraLensType>([
  "fixed",
  "varifocal_manual",
  "motorized_zoom",
  "fisheye",
]);

export interface ExcelRowError {
  rowNumber: number;
  modelLabel: string;
  reason: string;
}

export interface ExcelCatalogImportResult {
  createdCount: number;
  updatedCount: number;
  errorCount: number;
  errors: ExcelRowError[];
  items: CameraCatalogItem[];
}

export interface DatasheetCandidateItem {
  brand: string;
  model: string;
  partNumber: string | null;
  category: CameraCategoryType;
  megapixels: number;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  sensorFormatLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  lensType: CameraLensType;
  lensSpec: string;
  minFocalMm: number;
  maxFocalMm: number;
  defaultFocalMm: number;
  officialHfovDeg: number | null;
  officialVfovDeg: number | null;
  irRangeM: number;
  defaultReachM: number;
  wdrDb: number | null;
  ipRating: string | null;
  ikRating: string | null;
  powerSpec: string | null;
  detectedFields: string[];
  attentionFields: string[];
  notes: string[];
}

export interface DatasheetParseResult {
  vendorDetected: string;
  baseModelDetected: string;
  pageCount: number;
  variantMode: "fixed_variants" | "varifocal_single" | "single_fixed";
  isSupportedBrand: boolean;
  parserStrategy: PythonParserStrategyType;
  is_supported_brand: boolean;
  parser_strategy: PythonParserStrategyType;
  candidates: DatasheetCandidateItem[];
  warnings: string[];
}

export class CatalogBulkService {
  public generateExcelTemplate(): Buffer {
    return ExcelCatalogAdapter.generateCameraCatalogTemplateXlsx();
  }

  public async importExcelCatalog(params: {
    xlsxBase64: string;
    existingCatalog: CameraCatalogItem[];
    saveCatalogItem: (
      payload: Partial<Omit<CameraCatalogItem, "id" | "updatedAt">> & {
        id?: string;
        brand: string;
        model: string;
        megapixels: number;
        lensSpec: string;
      },
      actor?: CatalogAuditActor
    ) => Promise<{ item: CameraCatalogItem; syncedCameras: number }>;
    actor?: CatalogAuditActor;
  }): Promise<ExcelCatalogImportResult> {
    const parsedRows = ExcelCatalogAdapter.parseCameraCatalogXlsxBase64(params.xlsxBase64);
    const workingCatalog = [...params.existingCatalog];
    const errors: ExcelRowError[] = [];
    const savedItems: CameraCatalogItem[] = [];
    let createdCount = 0;
    let updatedCount = 0;

    for (const row of parsedRows) {
      const v = row.values;
      const brand = (v.brand || "").trim();
      const model = (v.model || "").trim();
      const partNumber = (v.part_number || "").trim() || null;
      const modelLabel = [brand, model].filter(Boolean).join(" ") || `Fila #${row.rowNumber}`;

      if (!brand) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: "El campo obligatorio 'brand' (Marca) está vacío.",
        });
        continue;
      }
      if (!model) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: "El campo obligatorio 'model' (Modelo) está vacío.",
        });
        continue;
      }

      const rawCategory = ((v.category || "dome").trim().toLowerCase() ||
        "dome") as CameraCategoryType;
      if (!VALID_CATEGORIES.has(rawCategory)) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: `Categoría '${v.category}' inválida. Valores permitidos: dome, bullet, turret, ptz, fisheye, multisensor, box.`,
        });
        continue;
      }

      const mp = parseFloat(v.megapixels || "");
      if (!Number.isFinite(mp) || mp < 0.3 || mp > 128) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: `Valor de 'megapixels' (${v.megapixels || "vacío"}) inválido. Debe estar entre 0.3 y 128 MP.`,
        });
        continue;
      }

      const lensSpec = (v.lens_spec || v.default_focal_mm || "").trim();
      if (!lensSpec) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: "El campo obligatorio 'lens_spec' (Especificación de lente) está vacío.",
        });
        continue;
      }

      const parsedLens = parseLensSpecification(lensSpec);
      const rawLensType = (v.lens_type || "").trim().toLowerCase();
      if (rawLensType && !VALID_LENS_TYPES.has(rawLensType as CameraLensType)) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: `Tipo de lente '${v.lens_type}' inválido. Valores permitidos: fixed, varifocal_manual, motorized_zoom, fisheye.`,
        });
        continue;
      }
      const lensType = rawLensType
        ? (rawLensType as CameraLensType)
        : inferLensTypeFromSpec(lensSpec, rawCategory);

      const defaultFocalMm = v.default_focal_mm
        ? parseFloat(v.default_focal_mm)
        : parsedLens.defaultFocalMm;
      if (!Number.isFinite(defaultFocalMm) || defaultFocalMm < 0.5 || defaultFocalMm > 300) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: `Distancia focal base 'default_focal_mm' (${v.default_focal_mm}) fuera de rango (0.5 - 300 mm).`,
        });
        continue;
      }

      const sensorFormatLabel = (v.sensor_format_label || '1/2.8"').trim();
      const sensorDims = sensorDimensionsFromLabel(sensorFormatLabel);
      const sensorWidthMm = v.sensor_width_mm ? parseFloat(v.sensor_width_mm) : sensorDims.widthMm;
      const sensorHeightMm = v.sensor_height_mm
        ? parseFloat(v.sensor_height_mm)
        : sensorDims.heightMm;

      const explicitW = v.resolution_width_px ? parseInt(v.resolution_width_px, 10) : null;
      const explicitH = v.resolution_height_px ? parseInt(v.resolution_height_px, 10) : null;
      const resPx = getResolutionPixelsFromMp(mp, explicitW, explicitH);

      const minFocalMm = v.min_focal_mm ? parseFloat(v.min_focal_mm) : parsedLens.minFocalMm;
      const maxFocalMm = v.max_focal_mm ? parseFloat(v.max_focal_mm) : parsedLens.maxFocalMm;
      const officialHfovDeg = v.official_hfov_deg ? parseFloat(v.official_hfov_deg) : null;
      const officialVfovDeg = v.official_vfov_deg ? parseFloat(v.official_vfov_deg) : null;
      const irRangeM = v.ir_range_m ? parseFloat(v.ir_range_m) : 30;
      const defaultReachM = v.default_reach_m ? parseFloat(v.default_reach_m) : irRangeM || 25;
      const wdrDb = v.wdr_db ? parseInt(v.wdr_db, 10) : null;

      // Deduplicación inteligente: buscar por part_number o por (brand + model + default_focal_mm)
      const existingMatch = workingCatalog.find((item) => {
        if (
          partNumber &&
          item.partNumber &&
          item.partNumber.trim().toLowerCase() === partNumber.toLowerCase()
        ) {
          return true;
        }
        return (
          item.brand.trim().toLowerCase() === brand.toLowerCase() &&
          item.model.trim().toLowerCase() === model.toLowerCase() &&
          Math.abs(item.defaultFocalMm - defaultFocalMm) < 0.08
        );
      });

      try {
        const { item } = await params.saveCatalogItem(
          {
            id: existingMatch?.id,
            brand,
            model,
            partNumber,
            category: rawCategory,
            megapixels: mp,
            resolutionWidthPx: resPx.horizontalPixels,
            resolutionHeightPx: resPx.verticalPixels,
            sensorFormatLabel,
            sensorWidthMm: Number.isFinite(sensorWidthMm) ? sensorWidthMm : sensorDims.widthMm,
            sensorHeightMm: Number.isFinite(sensorHeightMm) ? sensorHeightMm : sensorDims.heightMm,
            lensType,
            lensSpec,
            minFocalMm: Number.isFinite(minFocalMm) ? minFocalMm : parsedLens.minFocalMm,
            maxFocalMm: Number.isFinite(maxFocalMm) ? maxFocalMm : parsedLens.maxFocalMm,
            defaultFocalMm,
            officialHfovDeg: Number.isFinite(officialHfovDeg) ? officialHfovDeg : null,
            officialVfovDeg: Number.isFinite(officialVfovDeg) ? officialVfovDeg : null,
            irRangeM: Number.isFinite(irRangeM) ? irRangeM : 30,
            defaultReachM: Number.isFinite(defaultReachM) ? defaultReachM : 25,
            wdrDb: Number.isFinite(wdrDb) ? wdrDb : null,
            ipRating: (v.ip_rating || "").trim() || null,
            ikRating: (v.ik_rating || "").trim() || null,
            powerSpec: (v.power_spec || "").trim() || null,
          },
          params.actor
        );

        savedItems.push(item);
        if (existingMatch) {
          updatedCount++;
          const idx = workingCatalog.findIndex((c) => c.id === existingMatch.id);
          if (idx >= 0) workingCatalog[idx] = item;
        } else {
          createdCount++;
          workingCatalog.push(item);
        }
      } catch (err) {
        errors.push({
          rowNumber: row.rowNumber,
          modelLabel,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return {
      createdCount,
      updatedCount,
      errorCount: errors.length,
      errors,
      items: savedItems,
    };
  }

  public async parseDatasheetViaPython(
    params: { pdfBase64?: string; rawText?: string; filename?: string },
    pythonAdapter: PythonEngineAdapter
  ): Promise<DatasheetParseResult> {
    const dto = await pythonAdapter.parseDatasheetPdf(params);
    const parserStrategy: PythonParserStrategyType = dto.parser_strategy ?? "generic";
    const isSupportedBrand =
      typeof dto.is_supported_brand === "boolean"
        ? dto.is_supported_brand
        : parserStrategy !== "generic";
    return {
      vendorDetected: dto.vendor_detected,
      baseModelDetected: dto.base_model_detected,
      pageCount: dto.page_count,
      variantMode: dto.variant_mode,
      isSupportedBrand,
      parserStrategy,
      is_supported_brand: isSupportedBrand,
      parser_strategy: parserStrategy,
      warnings: dto.warnings || [],
      candidates: (dto.candidates || []).map((c) => ({
        brand: c.brand,
        model: c.model,
        partNumber: c.part_number ?? null,
        category: c.category,
        megapixels: c.megapixels,
        resolutionWidthPx: c.resolution_width_px,
        resolutionHeightPx: c.resolution_height_px,
        sensorFormatLabel: c.sensor_format_label,
        sensorWidthMm: c.sensor_width_mm,
        sensorHeightMm: c.sensor_height_mm,
        lensType: c.lens_type,
        lensSpec: c.lens_spec,
        minFocalMm: c.min_focal_mm,
        maxFocalMm: c.max_focal_mm,
        defaultFocalMm: c.default_focal_mm,
        officialHfovDeg: c.official_hfov_deg ?? null,
        officialVfovDeg: c.official_vfov_deg ?? null,
        irRangeM: c.ir_range_m,
        defaultReachM: c.default_reach_m,
        wdrDb: c.wdr_db ?? null,
        ipRating: c.ip_rating ?? null,
        ikRating: c.ik_rating ?? null,
        powerSpec: c.power_spec ?? null,
        detectedFields: c.detected_fields || [],
        attentionFields: c.attention_fields || [],
        notes: c.notes || [],
      })),
    };
  }
}
