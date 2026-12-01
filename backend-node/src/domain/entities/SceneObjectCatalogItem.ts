/**
 * Capa de Dominio: Entidad del Catálogo Global de Objetos 3D (.glb).
 * Representa modelos 3D compartidos entre todos los usuarios del simulador
 * (personas, vehículos, mobiliario, infraestructura o modelos personalizados).
 */

export type SceneObjectCategory =
  | "personas"
  | "vehiculos"
  | "mobiliario"
  | "accesos"
  | "infraestructura"
  | "vegetacion"
  | "arquitectura"
  | "personalizado";

export interface SceneObjectCatalogItem {
  id: string;
  name: string;
  category: SceneObjectCategory;
  typeKey: string;
  glbUrl: string;
  thumbnailUrl?: string | null;
  widthM: number;
  depthM: number;
  heightM: number;
  blocksVision: boolean;
  accentHex: string;
  isBuiltIn: boolean;
  createdByUserId?: string | null;
  createdByName?: string | null;
  updatedAt: string;
}
