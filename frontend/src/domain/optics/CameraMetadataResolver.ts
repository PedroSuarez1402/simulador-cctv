/**
 * Capa de Dominio - Óptica: CameraMetadataResolver
 * Responsabilidad Única (SRP): Resolver la ficha técnica completa y la categoría física
 * (`dome | bullet | turret | ptz | fisheye | multisensor | box`) de cualquier cámara
 * instanciada en el plano, cruzando `catalogId` o `brand + model` con el catálogo activo
 * y aplicando inferencia heurística segura para proyectos antiguos guardados sin `category`.
 */
import {
  CameraCatalogItem,
  CameraCategoryType,
  CameraLensType,
  DEFAULT_LOCAL_CATALOG,
  LprProcessingMode,
  PlacedCamera,
} from "../types";
import {
  SENSOR_FORMAT_PRESETS,
  getHorizontalPixelsFromMp,
  parseLensSpec,
} from "./OpticalStrategy";

export const CAMERA_CATEGORY_LABELS_ES: Record<CameraCategoryType, string> = {
  bullet: "Bullet",
  dome: "Domo",
  turret: "Torreta",
  ptz: "PTZ",
  fisheye: "Fisheye",
  multisensor: "Multisensor",
  box: "Box / LPR",
};

export const CAMERA_LENS_TYPE_LABELS_ES: Record<CameraLensType, string> = {
  fixed: "Lente Fijo",
  varifocal_manual: "Varifocal Manual",
  motorized_zoom: "Varifocal Motorizado",
  fisheye: "Ojo de Pez (Fisheye)",
};

export interface ResolvedCameraSpecs {
  brand: string;
  model: string;
  partNumber: string | null;
  category: CameraCategoryType;
  categoryLabel: string;
  megapixels: number;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  aspectRatio: number;
  sensorFormatLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  lensType: CameraLensType;
  lensTypeLabel: string;
  lensSpec: string;
  minFocalMm: number;
  maxFocalMm: number;
  officialHfovDeg: number | null;
  officialVfovDeg: number | null;
  irRangeM: number | null;
  wdrDb: number | null;
  maxFps: number;
  minShutterDenominator: number;
  supportsHlc: boolean;
  supportsSmartIr: boolean;
  lprProcessingMode: LprProcessingMode;
  ipRating: string | null;
  ikRating: string | null;
  powerSpec: string | null;
}

const VALID_CATEGORIES = new Set<CameraCategoryType>([
  "bullet",
  "dome",
  "turret",
  "ptz",
  "fisheye",
  "multisensor",
  "box",
]);

function findMatchingCatalogEntry(
  camera: PlacedCamera,
  catalog?: CameraCatalogItem[]
): CameraCatalogItem | undefined {
  const pool =
    catalog && catalog.length > 0
      ? [...catalog, ...DEFAULT_LOCAL_CATALOG]
      : DEFAULT_LOCAL_CATALOG;

  if (camera.catalogId) {
    const byId = pool.find((c) => c.id === camera.catalogId);
    if (byId) return byId;
  }

  const camBrand = (camera.brand || "").trim().toLowerCase();
  const camModel = (camera.model || "").trim().toLowerCase();
  if (camModel) {
    return pool.find(
      (c) =>
        c.model.trim().toLowerCase() === camModel &&
        (!camBrand || c.brand.trim().toLowerCase() === camBrand)
    );
  }
  return undefined;
}

export function inferCategoryFromHeuristics(camera: PlacedCamera): CameraCategoryType {
  const signature = `${camera.brand || ""} ${camera.model || ""} ${camera.name || ""}`.toLowerCase();

  if (
    (typeof camera.officialHfovDeg === "number" && camera.officialHfovDeg >= 165) ||
    camera.focalLengthMm <= 1.75 ||
    /fisheye|360|m3057|m30\d\d|xnf-|pnf-|qnf-|ds-2cd63|ebw/i.test(signature)
  ) {
    return "fisheye";
  }
  if (/multisensor|multi-sensor|panoram|pnm-|tnm-|p37\d\d|q37\d\d/i.test(signature)) {
    return "multisensor";
  }
  if (/ptz|speed\s*dome|\bsd-|xnp-|qnp-|ds-2de|q6\d\d\d/i.test(signature)) {
    return "ptz";
  }
  if (/turret|torreta|eyeball|hdw|2cd23|ane-|qne-|xne-/i.test(signature)) {
    return "turret";
  }
  if (/bullet|bala|hfw|2cd2[06t]|ano-|qno-|xno-|lno-|pno-/i.test(signature)) {
    return "bullet";
  }
  if (/\bbox\b|lpr|anpr|xnb-|pnb-/i.test(signature)) {
    return "box";
  }
  return "dome";
}

export function resolveCameraCategory(
  camera: PlacedCamera,
  catalog?: CameraCatalogItem[]
): CameraCategoryType {
  if (camera.category && VALID_CATEGORIES.has(camera.category)) {
    return camera.category;
  }
  const ref = findMatchingCatalogEntry(camera, catalog);
  if (ref?.category && VALID_CATEGORIES.has(ref.category)) {
    return ref.category;
  }
  return inferCategoryFromHeuristics(camera);
}

export type FisheyeCoverageMode = "circle_360" | "semicircle_180" | "directional";

/**
 * Determina el modo de cobertura 2D de una cámara:
 * - `circle_360`: Fisheye montada en techo (`tiltDeg >= 60°`) -> barrido circular 360° continuo.
 * - `semicircle_180`: Fisheye montada en pared (`tiltDeg < 60°`) -> semicírculo 180° centrado en `panDeg`.
 * - `directional`: Resto de categorías (`dome`, `bullet`, `turret`, `ptz`, `multisensor`, `box`).
 */
export function getFisheyeCoverageMode(
  camera: PlacedCamera,
  category?: CameraCategoryType,
  catalog?: CameraCatalogItem[]
): FisheyeCoverageMode {
  const resolvedCat = category ?? resolveCameraCategory(camera, catalog);
  if (resolvedCat !== "fisheye") return "directional";
  return camera.tiltDeg >= 60 ? "circle_360" : "semicircle_180";
}

/**
 * Determina si una cámara Fisheye está montada en posición cenital (techo, `tiltDeg >= 60°`)
 * para proyectar cobertura circular 360° en el plano 2D.
 */
export function isFisheye360Zenithal(
  camera: PlacedCamera,
  category?: CameraCategoryType,
  catalog?: CameraCatalogItem[]
): boolean {
  return getFisheyeCoverageMode(camera, category, catalog) === "circle_360";
}

function inferSensorLabelFromMm(widthMm: number): string {
  let best = '1/2.8"';
  let minDiff = Number.POSITIVE_INFINITY;
  for (const preset of SENSOR_FORMAT_PRESETS) {
    const d = Math.abs(preset.widthMm - widthMm);
    if (d < minDiff) {
      minDiff = d;
      best = preset.label;
    }
  }
  return minDiff <= 0.35 ? best : `${widthMm.toFixed(2)} mm`;
}

export function formatCameraDisplayName(brand: string, model: string): string {
  const cleanBrand = (brand || "").trim();
  const cleanModel = (model || "").trim();

  if (!cleanModel) return cleanBrand || "Cámara Genérica";
  if (!cleanBrand || /^gen[eé]rica$/i.test(cleanBrand)) return cleanModel;

  const brandLower = cleanBrand.toLowerCase();
  const modelLower = cleanModel.toLowerCase();
  if (modelLower === brandLower) return cleanModel;
  if (modelLower.startsWith(brandLower)) {
    const nextChar = modelLower.charAt(brandLower.length);
    if (nextChar === "" || /[\s\-_/]/.test(nextChar)) {
      return cleanModel;
    }
  }
  return `${cleanBrand} ${cleanModel}`;
}

export function formatFocalLengthMm(focalMm: number): string {
  const rounded = Number(Number(focalMm || 0).toFixed(2));
  return `${rounded} mm`;
}

export function resolvePlacedCameraSpecs(
  camera: PlacedCamera,
  catalog?: CameraCatalogItem[]
): ResolvedCameraSpecs {
  const ref = findMatchingCatalogEntry(camera, catalog);
  const category = resolveCameraCategory(camera, catalog);

  const rawBrand = camera.brand?.trim() || ref?.brand?.trim() || "";
  const brand = rawBrand.length > 0 ? rawBrand : "Genérica";
  const rawModel = camera.model?.trim() || ref?.model?.trim() || "";
  const model = rawModel.length > 0 ? rawModel : "Modelo Estándar";

  const { hPx, vPx } = getHorizontalPixelsFromMp(
    camera.megapixels,
    camera.resolutionWidthPx ?? ref?.resolutionWidthPx ?? null,
    camera.resolutionHeightPx ?? ref?.resolutionHeightPx ?? null
  );

  const parsedLens = parseLensSpec(camera.lensSpec || ref?.lensSpec || "2.8");
  const lensType: CameraLensType =
    camera.lensType ??
    ref?.lensType ??
    (category === "fisheye"
      ? "fisheye"
      : parsedLens.kind === "varifocal"
        ? "motorized_zoom"
        : "fixed");

  const minFocalMm = camera.minFocalMm ?? ref?.minFocalMm ?? parsedLens.minMm;
  const maxFocalMm = camera.maxFocalMm ?? ref?.maxFocalMm ?? parsedLens.maxMm;
  const sensorFormatLabel =
    camera.sensorFormatLabel ??
    ref?.sensorFormatLabel ??
    inferSensorLabelFromMm(camera.sensorWidthMm);

  const irVal = camera.irRangeM ?? ref?.irRangeM ?? null;
  const isDedicatedLprModel =
    category === "box" ||
    /\b(lpr|anpr|itc\d|deepinview|ids-2cd7|telelpr)\b/i.test(`${brand} ${model}`);

  const maxFpsRaw = camera.maxFps ?? ref?.maxFps ?? null;
  const maxFps =
    typeof maxFpsRaw === "number" && maxFpsRaw > 0
      ? Math.round(maxFpsRaw)
      : isDedicatedLprModel
        ? 60
        : 25;

  const shutterRaw = camera.minShutterDenominator ?? ref?.minShutterDenominator ?? null;
  const minShutterDenominator =
    typeof shutterRaw === "number" && shutterRaw > 0
      ? Math.round(shutterRaw)
      : isDedicatedLprModel
        ? 10000
        : 1000;

  const supportsHlc =
    camera.supportsHlc ?? ref?.supportsHlc ?? isDedicatedLprModel;
  const supportsSmartIr =
    camera.supportsSmartIr ?? ref?.supportsSmartIr ?? isDedicatedLprModel;
  const lprProcessingMode: LprProcessingMode =
    camera.lprProcessingMode ??
    ref?.lprProcessingMode ??
    (isDedicatedLprModel ? "edge_anpr" : "vms_server");

  return {
    brand,
    model,
    partNumber: camera.partNumber ?? ref?.partNumber ?? null,
    category,
    categoryLabel: CAMERA_CATEGORY_LABELS_ES[category],
    megapixels: camera.megapixels,
    resolutionWidthPx: hPx,
    resolutionHeightPx: vPx,
    aspectRatio: hPx / Math.max(1, vPx),
    sensorFormatLabel,
    sensorWidthMm: camera.sensorWidthMm,
    sensorHeightMm: camera.sensorHeightMm,
    lensType,
    lensTypeLabel: CAMERA_LENS_TYPE_LABELS_ES[lensType],
    lensSpec: camera.lensSpec || ref?.lensSpec || String(camera.focalLengthMm),
    minFocalMm,
    maxFocalMm,
    officialHfovDeg: camera.officialHfovDeg ?? ref?.officialHfovDeg ?? null,
    officialVfovDeg: camera.officialVfovDeg ?? ref?.officialVfovDeg ?? null,
    irRangeM: typeof irVal === "number" && irVal > 0 ? irVal : null,
    wdrDb: camera.wdrDb ?? ref?.wdrDb ?? null,
    maxFps,
    minShutterDenominator,
    supportsHlc: Boolean(supportsHlc),
    supportsSmartIr: Boolean(supportsSmartIr),
    lprProcessingMode,
    ipRating: camera.ipRating ?? ref?.ipRating ?? null,
    ikRating: camera.ikRating ?? ref?.ikRating ?? null,
    powerSpec: camera.powerSpec ?? ref?.powerSpec ?? null,
  };
}
