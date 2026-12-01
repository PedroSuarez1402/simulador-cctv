/**
 * Capa de Dominio - Estándares Internacionales de Placas LPR / ANPR
 * Define dimensiones estándar de matrículas (Colombia, Mercosur, Norteamérica,
 * Unión Europea y personalizada), escenarios de velocidad vehicular, umbrales
 * normativos y resolución de configuración óptica/operativa.
 */
import {
  LprLightingCondition,
  LprPlateStandardId,
  LprSpeedScenarioId,
  PlacedCamera,
} from "../types";

export const LPR_MIN_PX_APTO = 130;
export const LPR_MIN_PX_MARGINAL = 90;
export const LPR_MIN_CHAR_HEIGHT_PX_APTO = 18;
export const LPR_MIN_CHAR_HEIGHT_PX_MARGINAL = 14;
export const LPR_MAX_VERT_APTO_DEG = 30;
export const LPR_MAX_VERT_MARGINAL_DEG = 35;
export const LPR_MAX_HORIZ_APTO_DEG = 30;
export const LPR_MAX_HORIZ_MARGINAL_DEG = 35;
export const LPR_MIN_FRAMES_APTO = 3;
export const LPR_MIN_FRAMES_MARGINAL = 2;
export const LPR_MAX_BLUR_MM = 20;

export interface LprPlateStandard {
  id: LprPlateStandardId;
  label: string;
  region: string;
  widthMm: number;
  heightMm: number;
  defaultPlateHeightM: number;
}

export interface LprSpeedScenarioPreset {
  id: LprSpeedScenarioId;
  label: string;
  shortLabel: string;
  defaultSpeedKmh: number;
  requiredShutterDenominator: number;
  recommendedFps: number;
}

export const LPR_SPEED_SCENARIOS: Record<LprSpeedScenarioId, LprSpeedScenarioPreset> = {
  access_gate: {
    id: "access_gate",
    label: "Acceso / Talanquera (0–20 km/h)",
    shortLabel: "Talanquera",
    defaultSpeedKmh: 20,
    requiredShutterDenominator: 500,
    recommendedFps: 25,
  },
  urban_lane: {
    id: "urban_lane",
    label: "Vía Interna / Urbana (30–60 km/h)",
    shortLabel: "Vía Urbana",
    defaultSpeedKmh: 60,
    requiredShutterDenominator: 1000,
    recommendedFps: 30,
  },
  highway_toll: {
    id: "highway_toll",
    label: "Avenida / Peaje (> 60 km/h)",
    shortLabel: "Avenida / Peaje",
    defaultSpeedKmh: 100,
    requiredShutterDenominator: 2000,
    recommendedFps: 50,
  },
};

export const LPR_PLATE_STANDARDS: Record<LprPlateStandardId, LprPlateStandard> = {
  colombia: {
    id: "colombia",
    label: "Colombia (330 × 160 mm)",
    region: "Colombia",
    widthMm: 330,
    heightMm: 160,
    defaultPlateHeightM: 0.5,
  },
  mercosur: {
    id: "mercosur",
    label: "Mercosur — AR/BR/UY/PY (400 × 130 mm)",
    region: "Mercosur",
    widthMm: 400,
    heightMm: 130,
    defaultPlateHeightM: 0.5,
  },
  north_america: {
    id: "north_america",
    label: "Norteamérica — US/CA/MX (305 × 152 mm)",
    region: "Norteamérica",
    widthMm: 305,
    heightMm: 152,
    defaultPlateHeightM: 0.5,
  },
  europe: {
    id: "europe",
    label: "Unión Europea (520 × 110 mm)",
    region: "Unión Europea",
    widthMm: 520,
    heightMm: 110,
    defaultPlateHeightM: 0.5,
  },
  custom: {
    id: "custom",
    label: "Personalizada (mm libres)",
    region: "Personalizada",
    widthMm: 330,
    heightMm: 160,
    defaultPlateHeightM: 0.5,
  },
};

export interface ResolvedLprConfig {
  standardId: LprPlateStandardId;
  standardLabel: string;
  plateWidthMm: number;
  plateHeightMm: number;
  plateWidthM: number;
  plateVerticalSizeM: number;
  charHeightSizeM: number;
  plateHeightM: number;
  speedScenarioId: LprSpeedScenarioId;
  speedScenarioLabel: string;
  designSpeedKmh: number;
  requiredShutterDenominator: number;
  recommendedFps: number;
  lightingCondition: LprLightingCondition;
  lightingLabel: string;
}

export function resolveCameraLprConfig(camera: PlacedCamera): ResolvedLprConfig {
  const stdId: LprPlateStandardId =
    camera.lprPlateStandard && camera.lprPlateStandard in LPR_PLATE_STANDARDS
      ? camera.lprPlateStandard
      : "colombia";
  const preset = LPR_PLATE_STANDARDS[stdId];

  const rawW =
    stdId === "custom"
      ? Number(camera.lprCustomPlateWidthMm ?? preset.widthMm)
      : preset.widthMm;
  const rawH =
    stdId === "custom"
      ? Number(camera.lprCustomPlateHeightMm ?? preset.heightMm)
      : preset.heightMm;
  const rawMountH = Number(camera.lprPlateHeightM ?? preset.defaultPlateHeightM);

  const plateWidthMm = Math.round(
    Number.isFinite(rawW) ? Math.max(80, Math.min(1200, rawW)) : preset.widthMm
  );
  const plateHeightMm = Math.round(
    Number.isFinite(rawH) ? Math.max(50, Math.min(600, rawH)) : preset.heightMm
  );
  const plateHeightM = Number(
    (Number.isFinite(rawMountH) ? Math.max(0.15, Math.min(2.5, rawMountH)) : 0.5).toFixed(2)
  );

  const plateVerticalSizeM = plateHeightMm / 1000;
  const charHeightSizeM = plateVerticalSizeM * (plateHeightMm <= 125 ? 0.64 : 0.5);

  const speedScenarioId: LprSpeedScenarioId =
    camera.lprSpeedScenario && camera.lprSpeedScenario in LPR_SPEED_SCENARIOS
      ? camera.lprSpeedScenario
      : "access_gate";
  const scenario = LPR_SPEED_SCENARIOS[speedScenarioId];
  const rawSpeed = Number(camera.lprDesignSpeedKmh ?? scenario.defaultSpeedKmh);
  const designSpeedKmh = Number(
    (Number.isFinite(rawSpeed) ? Math.max(5, Math.min(220, rawSpeed)) : scenario.defaultSpeedKmh).toFixed(1)
  );

  const lightingCondition: LprLightingCondition =
    camera.lprLightingCondition === "day_only" ? "day_only" : "day_night";

  const standardLabel =
    stdId === "custom"
      ? `Personalizada (${plateWidthMm} × ${plateHeightMm} mm)`
      : preset.label;

  return {
    standardId: stdId,
    standardLabel,
    plateWidthMm,
    plateHeightMm,
    plateWidthM: plateWidthMm / 1000,
    plateVerticalSizeM,
    charHeightSizeM,
    plateHeightM,
    speedScenarioId,
    speedScenarioLabel: scenario.label,
    designSpeedKmh,
    requiredShutterDenominator: scenario.requiredShutterDenominator,
    recommendedFps: scenario.recommendedFps,
    lightingCondition,
    lightingLabel: lightingCondition === "day_only" ? "Solo Día" : "Día y Noche",
  };
}
