/**
 * Capa de Dominio - Geometría: ScaleCalibration
 * Responsabilidad Única (SRP): Encapsular la matemática pura de medición con cinta métrica
 * y calibración de escala (px/m) del plano arquitectónico, sin dependencias de React ni del DOM.
 */

export interface Point2D {
  x: number;
  y: number;
}

export const DEFAULT_SCALE_PX_PER_METER = 25;
export const MIN_SCALE_PX_PER_METER = 5;
export const MAX_SCALE_PX_PER_METER = 200;
export const MIN_CALIBRATION_METERS = 0.05;

/**
 * Calcula la distancia euclidiana en píxeles entre dos puntos usando el teorema de Pitágoras.
 */
export function computePixelDistance(p1: Point2D, p2: Point2D): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Restringe un factor de escala (px/m) al rango operativo válido del simulador.
 */
export function clampScalePxPerMeter(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) {
    return DEFAULT_SCALE_PX_PER_METER;
  }
  return Math.max(MIN_SCALE_PX_PER_METER, Math.min(MAX_SCALE_PX_PER_METER, Math.round(scale)));
}

/**
 * Convierte una distancia medida en píxeles a metros reales usando el factor de escala actual.
 */
export function pixelsToMeters(distancePx: number, scalePxPerMeter: number): number {
  const safeScale =
    Number.isFinite(scalePxPerMeter) && scalePxPerMeter > 0
      ? scalePxPerMeter
      : DEFAULT_SCALE_PX_PER_METER;
  if (!Number.isFinite(distancePx) || distancePx <= 0) {
    return 0;
  }
  return distancePx / safeScale;
}

/**
 * Formatea una distancia en píxeles a una cadena métrica redondeada (ej. "5.42").
 */
export function formatMeasuredMeters(
  distancePx: number,
  scalePxPerMeter: number,
  decimals = 2
): string {
  return pixelsToMeters(distancePx, scalePxPerMeter).toFixed(decimals);
}

/**
 * Calcula el nuevo factor de escala (px/m) a partir de una distancia medida en píxeles
 * y su equivalencia real en metros ingresada por el usuario.
 */
export function computeScaleFromMeasurement(
  distancePx: number,
  realMeters: number
): number | null {
  if (
    !Number.isFinite(distancePx) ||
    distancePx <= 0 ||
    !Number.isFinite(realMeters) ||
    realMeters <= MIN_CALIBRATION_METERS
  ) {
    return null;
  }
  return clampScalePxPerMeter(distancePx / realMeters);
}
