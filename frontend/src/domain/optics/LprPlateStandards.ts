/**
 * Capa de Dominio - Estándares Internacionales de Placas LPR / ANPR
 * Define dimensiones estándar de matrículas (Colombia, Mercosur, Norteamérica,
 * Unión Europea y personalizada), umbrales normativos y resolución de configuración.
 */
import { LprPlateStandardId, PlacedCamera } from "../types";

export const LPR_MIN_PX_APTO = 130;
export const LPR_MIN_PX_MARGINAL = 90;
export const LPR_MAX_VERT_APTO_DEG = 30;
export const LPR_MAX_VERT_MARGINAL_DEG = 35;
export const LPR_MAX_HORIZ_APTO_DEG = 30;
export const LPR_MAX_HORIZ_MARGINAL_DEG = 35;

export interface LprPlateStandard {
  id: LprPlateStandardId;
  label: string;
  region: string;
  widthMm: number;
  heightMm: number;
  defaultPlateHeightM: number;
}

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
  plateHeightM: number;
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

  const plateWidthMm = Number.isFinite(rawW)
    ? Math.max(80, Math.min(1200, rawW))
    : preset.widthMm;
  const plateHeightMm = Number.isFinite(rawH)
    ? Math.max(50, Math.min(600, rawH))
    : preset.heightMm;
  const plateHeightM = Number.isFinite(rawMountH)
    ? Math.max(0.15, Math.min(2.5, rawMountH))
    : 0.5;

  const standardLabel =
    stdId === "custom"
      ? `Personalizada (${Math.round(plateWidthMm)} × ${Math.round(plateHeightMm)} mm)`
      : preset.label;

  return {
    standardId: stdId,
    standardLabel,
    plateWidthMm: Math.round(plateWidthMm),
    plateHeightMm: Math.round(plateHeightMm),
    plateWidthM: plateWidthMm / 1000,
    plateHeightM: Number(plateHeightM.toFixed(2)),
  };
}
