/**
 * Capa de Dominio - Geometría 3D: SceneTransform3D
 * Responsabilidad Única (SRP): Centralizar el cálculo de auto-centrado geométrico
 * del plano 2D respecto al origen global (0,0,0) de Three.js y la aplicación segura
 * del desfase manual (`globalOffset3D`) manteniendo intactas las coordenadas 2D/ópticas.
 */
import type {
  FloorPlanMetadata,
  GlobalOffset3D,
  PlacedSceneObject,
} from "../types";

export interface ObjectLongitudinalAxis2D {
  x: number;
  y: number;
  isLongAlongLocalX: boolean;
}

/**
 * Normaliza un ángulo de rotación al rango [0, 360).
 */
export function normalizeRotationDeg(rotationDeg?: number): number {
  const safe =
    typeof rotationDeg === "number" && Number.isFinite(rotationDeg)
      ? rotationDeg
      : 0;
  return ((safe % 360) + 360) % 360;
}

/**
 * Convierte rotación en grados al ángulo usado por Canvas 2D (`ctx.rotate`).
 */
export function toCanvasRotationRad(rotationDeg?: number): number {
  return (normalizeRotationDeg(rotationDeg) * Math.PI) / 180;
}

/**
 * Convierte rotación en grados al ángulo Y en Three.js para que el plano XZ
 * gire exactamente igual que el plano XY de Canvas 2D:
 * local (0, +1) -> (-sin(rad), cos(rad)) y (+1, 0) -> (cos(rad), sin(rad)).
 */
export function toThreeRotationYRad(rotationDeg?: number): number {
  return -toCanvasRotationRad(rotationDeg);
}

/**
 * Resuelve el vector unitario del eje longitudinal (frente/trasera) de un objeto 3D
 * en el plano 2D a partir de sus dimensiones y `rotationDeg`.
 */
export function resolveObjectLongitudinalAxis2D(
  obj: Pick<PlacedSceneObject, "widthM" | "depthM" | "rotationDeg">
): ObjectLongitudinalAxis2D {
  const rad = toCanvasRotationRad(obj.rotationDeg);
  const isLongAlongLocalX = obj.widthM > obj.depthM * 1.01;
  if (!isLongAlongLocalX) {
    return {
      x: -Math.sin(rad),
      y: Math.cos(rad),
      isLongAlongLocalX: false,
    };
  }
  return {
    x: Math.cos(rad),
    y: Math.sin(rad),
    isLongAlongLocalX: true,
  };
}

export interface FloorplanCenter3D {
  centerX: number;
  centerZ: number;
  planWidthM: number;
  planDepthM: number;
}

export const ZERO_GLOBAL_OFFSET_3D: GlobalOffset3D = {
  x: 0,
  y: 0,
  z: 0,
};

export function normalizeGlobalOffset3D(
  offset?: Partial<GlobalOffset3D> | null
): GlobalOffset3D {
  return {
    x:
      typeof offset?.x === "number" && Number.isFinite(offset.x)
        ? Number(offset.x.toFixed(3))
        : 0,
    y:
      typeof offset?.y === "number" && Number.isFinite(offset.y)
        ? Number(offset.y.toFixed(3))
        : 0,
    z:
      typeof offset?.z === "number" && Number.isFinite(offset.z)
        ? Number(offset.z.toFixed(3))
        : 0,
  };
}

/**
 * Calcula las dimensiones métricas del plano 2D y su punto central en coordenadas locales (X, Z).
 */
export function computeFloorplanCenter3D(
  floorPlan: FloorPlanMetadata
): FloorplanCenter3D {
  const scale =
    floorPlan.scalePxPerMeter && floorPlan.scalePxPerMeter > 0
      ? floorPlan.scalePxPerMeter
      : 25;
  const planWidthM = (floorPlan.widthPx || 1200) / scale;
  const planDepthM = (floorPlan.heightPx || 750) / scale;
  return {
    centerX: planWidthM * 0.5,
    centerZ: planDepthM * 0.5,
    planWidthM,
    planDepthM,
  };
}

/**
 * Calcula la posición exacta que debe asignarse al `THREE.Group` raíz (`worldGroup`)
 * aplicando la inversa del centro geométrico del plano más el ajuste manual `globalOffset3D`.
 */
export function computeWorldGroupOffset3D(
  floorPlan: FloorPlanMetadata,
  manualOffset?: Partial<GlobalOffset3D> | null
): GlobalOffset3D {
  const { centerX, centerZ } = computeFloorplanCenter3D(floorPlan);
  const safeOffset = normalizeGlobalOffset3D(manualOffset);
  return {
    x: Number((-centerX + safeOffset.x).toFixed(4)),
    y: Number(safeOffset.y.toFixed(4)),
    z: Number((-centerZ + safeOffset.z).toFixed(4)),
  };
}
