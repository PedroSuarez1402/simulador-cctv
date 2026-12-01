/**
 * Capa de Dominio - Óptica: CameraModelSwapper
 * Responsabilidad Única (SRP): Resolver la lista seleccionable de modelos del catálogo,
 * identificar el modelo actual de una cámara instalada y construir el parche puro de
 * reemplazo de hardware/datasheet preservando su ubicación, montaje, puntería y ajustes LPR.
 */
import {
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  PlacedCamera,
} from "../types";
import { parseLensSpec } from "./OpticalStrategy";

/**
 * Devuelve el catálogo efectivo deduplicado por `id` respetando el orden original.
 */
export function resolveSelectableCameraCatalog(
  catalog?: CameraCatalogItem[]
): CameraCatalogItem[] {
  const source = catalog && catalog.length > 0 ? catalog : DEFAULT_LOCAL_CATALOG;
  const seen = new Set<string>();
  const result: CameraCatalogItem[] = [];

  for (const item of source) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

/**
 * Encuentra el `id` de catálogo correspondiente a una cámara ya colocada en el plano.
 */
export function findCurrentCatalogIdForCamera(
  camera: PlacedCamera,
  selectableCatalog: CameraCatalogItem[]
): string {
  if (camera.catalogId) {
    const byId = selectableCatalog.find((c) => c.id === camera.catalogId);
    if (byId) return byId.id;
  }

  const camBrand = (camera.brand || "").trim().toLowerCase();
  const camModel = (camera.model || "").trim().toLowerCase();
  if (!camModel) return "";

  const byBrandModel = selectableCatalog.find(
    (c) =>
      c.model.trim().toLowerCase() === camModel &&
      (!camBrand || c.brand.trim().toLowerCase() === camBrand)
  );
  return byBrandModel?.id ?? "";
}

/**
 * Formatea una etiqueta compacta y legible para el selector de cambio de modelo.
 */
export function formatCatalogSwapOptionLabel(item: CameraCatalogItem): string {
  const lprTag = item.lprProcessingMode === "edge_anpr" ? " · LPR" : "";
  return `${item.brand} · ${item.model} (${item.megapixels}MP · ${item.lensSpec}mm${lprTag})`;
}

/**
 * Construye el parche de actualización para reemplazar el modelo de hardware de una cámara
 * instalada sin alterar su posición (`xMeters`, `yMeters`), altura, `panDeg`, `tiltDeg`,
 * etiqueta (`name`), color ni la configuración de escenario/placa LPR del proyecto.
 */
export function buildCameraModelSwapPatch(
  chosen: CameraCatalogItem,
  currentCamera: PlacedCamera
): Partial<PlacedCamera> {
  const parsedLens = parseLensSpec(chosen.lensSpec);
  const minFocalMm = chosen.minFocalMm ?? parsedLens.minMm;
  const maxFocalMm = Math.max(minFocalMm, chosen.maxFocalMm ?? parsedLens.maxMm);
  const rawFocal = chosen.defaultFocalMm || parsedLens.minMm;
  const focalLengthMm = Math.min(maxFocalMm, Math.max(minFocalMm, rawFocal));

  const maxReachM =
    chosen.defaultReachM ||
    (chosen.irRangeM && chosen.irRangeM > 0
      ? chosen.irRangeM
      : currentCamera.maxReachM || 25.0);

  return {
    catalogId: chosen.id,
    brand: chosen.brand,
    model: chosen.model,
    category: chosen.category,
    partNumber: chosen.partNumber ?? null,
    lensType: chosen.lensType,
    lensSpec: chosen.lensSpec,
    minFocalMm,
    maxFocalMm,
    focalLengthMm,
    sensorFormatLabel: chosen.sensorFormatLabel,
    sensorWidthMm: chosen.sensorWidthMm,
    sensorHeightMm: chosen.sensorHeightMm,
    megapixels: chosen.megapixels,
    resolutionWidthPx: chosen.resolutionWidthPx,
    resolutionHeightPx: chosen.resolutionHeightPx,
    officialHfovDeg: chosen.officialHfovDeg ?? null,
    officialVfovDeg: chosen.officialVfovDeg ?? null,
    irRangeM: chosen.irRangeM,
    maxReachM,
    wdrDb: chosen.wdrDb ?? null,
    maxFps: chosen.maxFps ?? null,
    minShutterDenominator: chosen.minShutterDenominator ?? null,
    supportsHlc: chosen.supportsHlc ?? null,
    supportsSmartIr: chosen.supportsSmartIr ?? null,
    lprProcessingMode: chosen.lprProcessingMode ?? null,
    ipRating: chosen.ipRating ?? null,
    ikRating: chosen.ikRating ?? null,
    powerSpec: chosen.powerSpec ?? null,
  };
}
