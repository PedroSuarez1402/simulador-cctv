/**
 * Capa de Infraestructura: Gestor de Ventanas Emergentes Tipo App (Chromeless Popup).
 * Responsabilidad Única (SRP): Abrir ventanas nativas estándar del sistema operativo
 * aprovechando el área disponible de la pantalla activa (screen.availWidth / availHeight)
 * para desplazar componentes pesados hacia monitores secundarios.
 */

import { withBasePath } from "@/infrastructure/config/appPaths";

export interface OpenDetachedWindowOptions {
  url?: string;
  windowName?: string;
  widthRatio?: number;
  heightRatio?: number;
}

export function openDetachedAppWindow({
  url = withBasePath("/detached-3d"),
  windowName = "cctv_sim_detached_3d",
  widthRatio = 0.9,
  heightRatio = 0.9,
}: OpenDetachedWindowOptions = {}): Window | null {
  if (typeof window === "undefined") return null;

  const availW = window.screen?.availWidth || window.innerWidth || 1280;
  const availH = window.screen?.availHeight || window.innerHeight || 800;

  const width = Math.max(760, Math.round(availW * widthRatio));
  const height = Math.max(540, Math.round(availH * heightRatio));
  const left = Math.max(0, Math.round((availW - width) / 2));
  const top = Math.max(0, Math.round((availH - height) / 2));

  const features = [
    "popup=yes",
    "menubar=no",
    "toolbar=no",
    "location=no",
    "status=no",
    "resizable=yes",
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
  ].join(",");

  const popup = window.open(url, windowName, features);
  if (popup) {
    popup.focus();
  }
  return popup;
}
