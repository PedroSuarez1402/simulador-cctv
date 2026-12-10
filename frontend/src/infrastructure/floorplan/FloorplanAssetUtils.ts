/**
 * Capa de Infraestructura: Utilidades de resolución CORS y conversión de planos 2D.
 * Permite cargar planos desde `/uploads/floorplans/...` sin contaminar Canvas/WebGL
 * (`crossOrigin = "anonymous"`) y convertirlos a DataURL portátil para exportaciones JSON.
 */

export function getBackendPublicOrigin(): string {
  const apiBase =
    process.env.NEXT_PUBLIC_NODE_API_URL?.replace(/\/+$/, "") ||
    "http://localhost:4000/api";
  return apiBase.replace(/\/api(?:\/cctv)?$/i, "");
}

export function resolveFloorplanAssetUrl(rawUrl?: string | null): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }

  if (trimmed.startsWith("/uploads/")) {
    return `${getBackendPublicOrigin()}${trimmed}`;
  }

  return trimmed;
}

export function isRemoteFloorplanUrl(rawUrl?: string | null): boolean {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return false;
  }
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith("/uploads/");
}

export function loadCrossOriginImage(rawUrl: string): Promise<HTMLImageElement> {
  const resolved = resolveFloorplanAssetUrl(rawUrl);
  if (!resolved) {
    return Promise.reject(new Error("URL de plano vacía."));
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!resolved.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("No se pudo cargar la imagen del plano desde el servidor."));
    img.src = resolved;
  });
}

export async function convertFloorplanUrlToDataUrl(rawUrl: string): Promise<string> {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }

  const resolved = resolveFloorplanAssetUrl(trimmed);
  if (!resolved) {
    throw new Error("No se encontró una URL válida del plano arquitectónico.");
  }

  const response = await fetch(resolved, {
    mode: "cors",
    credentials: "omit",
  });
  if (!response.ok) {
    throw new Error(
      `No se pudo descargar el plano arquitectónico para exportación (HTTP ${response.status}).`
    );
  }

  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("No se pudo convertir el plano descargado a DataURL."));
      }
    };
    reader.onerror = () =>
      reject(new Error("Error leyendo la imagen del plano para exportación."));
    reader.readAsDataURL(blob);
  });
}
