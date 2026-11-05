export type LensKind = "fixed" | "varifocal" | "multifocal";

export interface ParsedLensSpec {
  kind: LensKind;
  defaultFocalMm: number;
  minFocalMm: number;
  maxFocalMm: number;
  discreteOptionsMm: number[];
}

export interface CameraCatalogItem {
  id: string;
  brand: string;
  model: string;
  category: "bullet" | "dome" | "turret" | "ptz" | "box";
  megapixels: number;
  lensSpec: string; // e.g. "2.8", "2.8-12", "2.8 3.6 6.0"
  defaultFocalMm: number;
  sensorFormatLabel: string; // e.g. '1/2.8"', '1/1.8"'
  sensorWidthMm: number;
  sensorHeightMm: number;
  defaultReachM: number;
  updatedAt: string;
}

export function parseLensSpecification(rawSpec: string): ParsedLensSpec {
  const cleaned = String(rawSpec || "2.8").trim().replace(/mm/gi, "").trim();
  if (cleaned.includes("-")) {
    const parts = cleaned
      .split("-")
      .map((s) => parseFloat(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0.4);
    if (parts.length >= 2) {
      const minF = Math.min(parts[0], parts[1]);
      const maxF = Math.max(parts[0], parts[1]);
      return {
        kind: "varifocal",
        defaultFocalMm: minF,
        minFocalMm: minF,
        maxFocalMm: maxF,
        discreteOptionsMm: [minF, maxF],
      };
    }
  }
  const tokens = cleaned
    .split(/[\s,/]+/)
    .map((s) => parseFloat(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0.4);

  if (tokens.length > 1) {
    return {
      kind: "multifocal",
      defaultFocalMm: tokens[0],
      minFocalMm: Math.min(...tokens),
      maxFocalMm: Math.max(...tokens),
      discreteOptionsMm: tokens,
    };
  }
  const single = tokens[0] || 2.8;
  return {
    kind: "fixed",
    defaultFocalMm: single,
    minFocalMm: single,
    maxFocalMm: single,
    discreteOptionsMm: [single],
  };
}

export function sensorDimensionsFromLabel(label: string): { widthMm: number; heightMm: number } {
  const norm = label.trim();
  const table: Record<string, { widthMm: number; heightMm: number }> = {
    '1/3"': { widthMm: 4.8, heightMm: 3.6 },
    '1/2.8"': { widthMm: 5.37, heightMm: 3.04 },
    '1/2.7"': { widthMm: 5.37, heightMm: 3.02 },
    '1/2.5"': { widthMm: 5.76, heightMm: 3.24 },
    '1/1.8"': { widthMm: 7.18, heightMm: 4.04 },
    '1/1.2"': { widthMm: 10.67, heightMm: 6.0 },
    '2/3"': { widthMm: 8.8, heightMm: 6.6 },
  };
  return table[norm] ?? { widthMm: 5.37, heightMm: 3.04 };
}

export function getResolutionPixelsFromMp(mp: number): { horizontalPixels: number; verticalPixels: number } {
  const table: Array<[number, number, number]> = [
    [1, 1280, 720],
    [2, 1920, 1080],
    [4, 2560, 1440],
    [5, 2592, 1944],
    [6, 3072, 2048],
    [8, 3840, 2160],
    [12, 4000, 3000],
    [16, 5320, 3000],
    [32, 7680, 4320],
  ];
  for (const [refMp, w, h] of table) {
    if (Math.abs(mp - refMp) < 0.25) {
      return { horizontalPixels: w, verticalPixels: h };
    }
  }
  const safeMp = Math.max(0.3, mp);
  const w = Math.round(Math.sqrt(safeMp * 1_000_000 * (16 / 9)));
  const h = Math.round(w * (9 / 16));
  return { horizontalPixels: w, verticalPixels: h };
}
