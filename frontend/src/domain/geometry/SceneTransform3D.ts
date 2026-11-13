/**
 * Capa de Dominio - Geometría 3D: SceneTransform3D
 * Responsabilidad Única (SRP): Centralizar el cálculo de auto-centrado geométrico
 * del plano 2D respecto al origen global (0,0,0) de Three.js y la aplicación segura
 * del desfase manual (`globalOffset3D`) manteniendo intactas las coordenadas 2D/ópticas.
 */
import type { FloorPlanMetadata, GlobalOffset3D } from "../types";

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
