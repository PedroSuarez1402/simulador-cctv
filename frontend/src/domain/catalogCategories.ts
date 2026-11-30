/**
 * Capa de Dominio: Metadatos de Categorías del Catálogo (Cámaras CCTV y Objetos 3D)
 * Fuente única de verdad compartida entre la página de catálogo (/catalogo)
 * y la paleta lateral del simulador (LibraryPalette), sin dependencias de UI.
 */
import { CameraCategoryType, SceneObjectCategory } from "./types";

export interface CategoryMeta<T extends string = string> {
  key: T;
  label: string;
  shortLabel: string;
}

export const SCENE_OBJECT_CATEGORIES: CategoryMeta<SceneObjectCategory>[] = [
  { key: "personas", label: "Personas / Objetivos", shortLabel: "Personas" },
  { key: "vehiculos", label: "Vehículos", shortLabel: "Vehículos" },
  { key: "mobiliario", label: "Mobiliario", shortLabel: "Mobiliario" },
  { key: "infraestructura", label: "Infraestructura CPD", shortLabel: "CPD" },
  { key: "accesos", label: "Control de Accesos", shortLabel: "Accesos" },
  { key: "arquitectura", label: "Arquitectura", shortLabel: "Arquit." },
  { key: "vegetacion", label: "Vegetación", shortLabel: "Vegetación" },
  { key: "personalizado", label: "Personalizado", shortLabel: "Otros" },
];

export const CAMERA_CATEGORIES: CategoryMeta<CameraCategoryType>[] = [
  { key: "dome", label: "Domo", shortLabel: "Domo" },
  { key: "bullet", label: "Bullet", shortLabel: "Bullet" },
  { key: "turret", label: "Turret", shortLabel: "Turret" },
  { key: "ptz", label: "PTZ", shortLabel: "PTZ" },
  { key: "fisheye", label: "Fisheye 360°", shortLabel: "Fisheye" },
  { key: "multisensor", label: "Multisensor", shortLabel: "Multi" },
  { key: "box", label: "Box / C-Mount", shortLabel: "Box" },
];

export const SCENE_OBJECT_CATEGORY_LABELS: Record<string, string> =
  Object.fromEntries(SCENE_OBJECT_CATEGORIES.map((c) => [c.key, c.label]));

export const CAMERA_CATEGORY_LABELS: Record<string, string> =
  Object.fromEntries(CAMERA_CATEGORIES.map((c) => [c.key, c.label]));
