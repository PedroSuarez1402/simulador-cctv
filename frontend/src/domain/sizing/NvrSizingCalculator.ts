/**
 * Capa de Dominio - Dimensionamiento: NvrSizingCalculator
 * Responsabilidad Única (SRP): Calcular de forma pura (sin dependencias de React ni del DOM)
 * el ancho de banda por cámara y total (Mbps), almacenamiento requerido (GB / TB con sobrecarga
 * de sistema de archivos), recomendación de discos duros de videovigilancia y presupuesto
 * energético PoE (Watts + Switch recomendado) a partir de las cámaras activas del proyecto.
 */
import {
  CameraCatalogItem,
  CameraCategoryType,
  NvrSizingConfig,
  PlacedCamera,
  SceneComplexityType,
  VideoCodecType,
} from "../types";
import {
  formatCameraDisplayName,
  resolvePlacedCameraSpecs,
} from "../optics/CameraMetadataResolver";

export const RETENTION_DAY_PRESETS = [15, 30, 60, 90] as const;
export const FPS_OPTIONS = [10, 15, 20, 25, 30] as const;
export const SURVEILLANCE_HDD_SIZES_TB = [2, 4, 6, 8, 10, 12, 16] as const;

export const DEFAULT_NVR_SIZING_CONFIG: NvrSizingConfig = {
  retentionDays: 30,
  codec: "H.265",
  fps: 15,
  hoursPerDay: 24,
  sceneComplexity: "medium",
  poeWattsOverrides: {},
};

export const SCENE_COMPLEXITY_LABELS_ES: Record<SceneComplexityType, string> = {
  low: "Baja (Oficinas / Pasillos)",
  medium: "Media (Comercio / Accesos)",
  high: "Alta (Tráfico / Perímetro)",
};

const CODEC_FACTORS: Record<VideoCodecType, number> = {
  "H.264": 1.0,
  "H.265": 0.55, // ~45% menor que H.264
  "H.265+": 0.385, // ~30% adicional menor que H.265 (0.55 * 0.70)
};

const COMPLEXITY_FACTORS: Record<SceneComplexityType, number> = {
  low: 0.75,
  medium: 1.0,
  high: 1.35,
};

const FILESYSTEM_OVERHEAD_FACTOR = 1.1; // +10% sobrecarga de formato / metadatos NVR
const ENGINEERING_HEADROOM_FACTOR = 1.2; // +20% margen de seguridad en red y PoE

export interface CameraSizingBreakdown {
  cameraId: string;
  cameraName: string;
  displayName: string;
  category: CameraCategoryType;
  categoryLabel: string;
  megapixels: number;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  resolutionLabel: string;
  bitrateMbps: number;
  storageGb: number;
  storageTb: number;
  powerSpecRaw: string | null;
  defaultPowerWatts: number;
  effectivePowerWatts: number;
  isPowerOverridden: boolean;
}

export interface DriveRecommendation {
  driveCount: number;
  driveSizeTb: number;
  totalRawTb: number;
  label: string;
}

export interface NvrSizingSummary {
  config: NvrSizingConfig;
  cameraCount: number;
  cameras: CameraSizingBreakdown[];
  totalBitrateMbps: number;
  recommendedNvrBandwidthMbps: number;
  totalStorageGb: number;
  totalStorageTb: number;
  driveRecommendation: DriveRecommendation;
  totalPoeWatts: number;
  recommendedPoeBudgetWatts: number;
  recommendedSwitchPorts: number;
}

export function normalizeNvrSizingConfig(
  raw?: Partial<NvrSizingConfig> | null
): NvrSizingConfig {
  const codec: VideoCodecType =
    raw?.codec === "H.264" || raw?.codec === "H.265" || raw?.codec === "H.265+"
      ? raw.codec
      : DEFAULT_NVR_SIZING_CONFIG.codec;
  const sceneComplexity: SceneComplexityType =
    raw?.sceneComplexity === "low" ||
    raw?.sceneComplexity === "medium" ||
    raw?.sceneComplexity === "high"
      ? raw.sceneComplexity
      : DEFAULT_NVR_SIZING_CONFIG.sceneComplexity;

  const clampInt = (v: unknown, def: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number(v) || def)));

  const cleanOverrides: Record<string, number> = {};
  if (raw?.poeWattsOverrides && typeof raw.poeWattsOverrides === "object") {
    for (const [camId, val] of Object.entries(raw.poeWattsOverrides)) {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0 && num <= 150) {
        cleanOverrides[camId] = Number(num.toFixed(1));
      }
    }
  }

  return {
    retentionDays: clampInt(raw?.retentionDays, DEFAULT_NVR_SIZING_CONFIG.retentionDays, 1, 365),
    codec,
    fps: clampInt(raw?.fps, DEFAULT_NVR_SIZING_CONFIG.fps, 1, 60),
    hoursPerDay: clampInt(raw?.hoursPerDay, DEFAULT_NVR_SIZING_CONFIG.hoursPerDay, 1, 24),
    sceneComplexity,
    poeWattsOverrides: cleanOverrides,
  };
}

/** Extrae el máximo consumo en Watts desde `powerSpec` (ej. "PoE: max. 10.5 W" -> 10.5). */
export function parsePowerWatts(powerSpec?: string | null): number | null {
  if (!powerSpec || typeof powerSpec !== "string") return null;
  let maxWatts: number | null = null;
  for (const m of powerSpec.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:w|watts?)\b/gi)) {
    const parsed = parseFloat(m[1].replace(",", "."));
    if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 150) {
      maxWatts = maxWatts === null ? parsed : Math.max(maxWatts, parsed);
    }
  }
  return maxWatts !== null ? Number(maxWatts.toFixed(1)) : null;
}

export function getDefaultPowerWattsByCategory(category: CameraCategoryType): number {
  if (category === "ptz") return 25.0;
  if (category === "multisensor") return 18.0;
  return 7.5;
}

/** Estima bitrate en Mbps calibrado por píxeles reales, códec (H.265 -45%, H.265+ -30% extra), FPS y escena. */
export function estimateCameraBitrateMbps(params: {
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  megapixels: number;
  codec: VideoCodecType;
  fps: number;
  sceneComplexity: SceneComplexityType;
}): number {
  const { resolutionWidthPx, resolutionHeightPx, megapixels, codec, fps, sceneComplexity } = params;
  const effectiveMp =
    resolutionWidthPx > 0 && resolutionHeightPx > 0
      ? (resolutionWidthPx * resolutionHeightPx) / 1_000_000
      : Math.max(0.5, megapixels);
  const baseH264At15Fps = 3.2 * Math.pow(Math.max(0.4, effectiveMp) / 2.0736, 0.85);
  const fpsMul = Math.pow(Math.max(1, fps) / 15, 0.75);
  return Number(
    Math.max(
      0.25,
      baseH264At15Fps * CODEC_FACTORS[codec] * fpsMul * COMPLEXITY_FACTORS[sceneComplexity]
    ).toFixed(2)
  );
}

/**
 * Fórmula normativa: ((bitrateMbps * 3600 * hoursPerDay * retentionDays) / 8 / 1024) * 1.10
 */
export function calculateCameraStorageGb(
  bitrateMbps: number,
  hoursPerDay: number,
  retentionDays: number
): number {
  const rawGb = ((bitrateMbps * 3600 * hoursPerDay * retentionDays) / 8) / 1024;
  return Number((rawGb * FILESYSTEM_OVERHEAD_FACTOR).toFixed(2));
}

export function recommendSurveillanceDrives(requiredTb: number): DriveRecommendation {
  if (requiredTb <= 0.001) {
    return { driveCount: 0, driveSizeTb: 0, totalRawTb: 0, label: "Sin almacenamiento" };
  }

  const candidateBayCounts = [1, 2, 4, 8, 12, 16];
  let best: DriveRecommendation | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const count of candidateBayCounts) {
    for (const sizeTb of SURVEILLANCE_HDD_SIZES_TB) {
      const cap = count * sizeTb;
      if (cap >= requiredTb) {
        // Penaliza exceso de capacidad y ligeramente mayor cantidad de bahías
        const waste = cap - requiredTb;
        const score = waste + count * 0.45;
        if (score < bestScore) {
          bestScore = score;
          best = {
            driveCount: count,
            driveSizeTb: sizeTb,
            totalRawTb: cap,
            label: `${count} × ${sizeTb} TB`,
          };
        }
        break;
      }
    }
  }

  if (best) return best;

  const fallbackCount = Math.ceil(requiredTb / 16);
  return {
    driveCount: fallbackCount,
    driveSizeTb: 16,
    totalRawTb: fallbackCount * 16,
    label: `${fallbackCount} × 16 TB`,
  };
}

export function recommendSwitchPorts(cameraCount: number): number {
  if (cameraCount <= 0) return 0;
  for (const ports of [4, 8, 16, 24, 48]) {
    if (ports >= cameraCount) return ports;
  }
  return Math.ceil(cameraCount / 24) * 24;
}

export function calculateNvrSizing(
  cameras: PlacedCamera[],
  rawConfig?: Partial<NvrSizingConfig> | null,
  catalog?: CameraCatalogItem[]
): NvrSizingSummary {
  const config = normalizeNvrSizingConfig(rawConfig);
  const overrides = config.poeWattsOverrides ?? {};

  const items: CameraSizingBreakdown[] = cameras.map((cam) => {
    const specs = resolvePlacedCameraSpecs(cam, catalog);
    const bitrateMbps = estimateCameraBitrateMbps({
      resolutionWidthPx: specs.resolutionWidthPx,
      resolutionHeightPx: specs.resolutionHeightPx,
      megapixels: specs.megapixels,
      codec: config.codec,
      fps: config.fps,
      sceneComplexity: config.sceneComplexity,
    });
    const storageGb = calculateCameraStorageGb(
      bitrateMbps,
      config.hoursPerDay,
      config.retentionDays
    );
    const parsedWatts = parsePowerWatts(specs.powerSpec);
    const defaultPowerWatts =
      parsedWatts ?? getDefaultPowerWattsByCategory(specs.category);
    const overrideVal = overrides[cam.id];
    const isPowerOverridden =
      typeof overrideVal === "number" && Number.isFinite(overrideVal) && overrideVal > 0;
    const effectivePowerWatts = isPowerOverridden ? overrideVal : defaultPowerWatts;

    return {
      cameraId: cam.id,
      cameraName: cam.name,
      displayName: formatCameraDisplayName(specs.brand, specs.model),
      category: specs.category,
      categoryLabel: specs.categoryLabel,
      megapixels: specs.megapixels,
      resolutionWidthPx: specs.resolutionWidthPx,
      resolutionHeightPx: specs.resolutionHeightPx,
      resolutionLabel: `${specs.resolutionWidthPx}×${specs.resolutionHeightPx} (${specs.megapixels} MP)`,
      bitrateMbps,
      storageGb,
      storageTb: Number((storageGb / 1024).toFixed(3)),
      powerSpecRaw: specs.powerSpec,
      defaultPowerWatts,
      effectivePowerWatts: Number(effectivePowerWatts.toFixed(1)),
      isPowerOverridden,
    };
  });

  const totalBitrateMbps = Number(
    items.reduce((acc, c) => acc + c.bitrateMbps, 0).toFixed(2)
  );
  const recommendedNvrBandwidthMbps = Math.ceil(
    totalBitrateMbps * ENGINEERING_HEADROOM_FACTOR
  );

  const totalStorageGb = Number(
    items.reduce((acc, c) => acc + c.storageGb, 0).toFixed(2)
  );
  const totalStorageTb = Number((totalStorageGb / 1024).toFixed(2));
  const driveRecommendation = recommendSurveillanceDrives(totalStorageTb);

  const totalPoeWatts = Number(
    items.reduce((acc, c) => acc + c.effectivePowerWatts, 0).toFixed(1)
  );
  const recommendedPoeBudgetWatts = Math.ceil(
    totalPoeWatts * ENGINEERING_HEADROOM_FACTOR
  );
  const recommendedSwitchPorts = recommendSwitchPorts(items.length);

  return {
    config,
    cameraCount: items.length,
    cameras: items,
    totalBitrateMbps,
    recommendedNvrBandwidthMbps,
    totalStorageGb,
    totalStorageTb,
    driveRecommendation,
    totalPoeWatts,
    recommendedPoeBudgetWatts,
    recommendedSwitchPorts,
  };
}

export function formatNvrSizingClipboardSummary(
  projectName: string,
  summary: NvrSizingSummary
): string {
  const { config } = summary;
  const lines = [
    `DIMENSIONAMIENTO NVR, RED Y ENERGÍA PoE — ${projectName}`,
    `Parámetros: ${config.retentionDays} días | Códec ${config.codec} | ${config.fps} FPS | ${config.hoursPerDay} h/día | Escena: ${SCENE_COMPLEXITY_LABELS_ES[config.sceneComplexity]}`,
    `------------------------------------------------------------`,
    `• Cámaras activas: ${summary.cameraCount}`,
    `• Ancho de banda total: ${summary.totalBitrateMbps.toFixed(2)} Mbps (NVR recomendado ≥ ${summary.recommendedNvrBandwidthMbps} Mbps con +20% holgura)`,
    `• Almacenamiento requerido: ${summary.totalStorageTb.toFixed(2)} TB (${summary.totalStorageGb.toFixed(0)} GB con +10% FS) -> Sugerido: ${summary.driveRecommendation.label} (${summary.driveRecommendation.totalRawTb} TB brutos)`,
    `• Presupuesto PoE total: ${summary.totalPoeWatts.toFixed(1)} W (Switch PoE recomendado ≥ ${summary.recommendedPoeBudgetWatts} W, mín. ${summary.recommendedSwitchPorts} puertos PoE)`,
  ];

  if (summary.cameras.length > 0) {
    lines.push(`------------------------------------------------------------`);
    lines.push(`Desglose por cámara:`);
    for (const c of summary.cameras) {
      lines.push(
        `  - ${c.cameraName} (${c.displayName} · ${c.megapixels}MP): ${c.bitrateMbps.toFixed(2)} Mbps | ${c.storageGb.toFixed(1)} GB | ${c.effectivePowerWatts.toFixed(1)} W`
      );
    }
  }
  return lines.join("\n");
}
