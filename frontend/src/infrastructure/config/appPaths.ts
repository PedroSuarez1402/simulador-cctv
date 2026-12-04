/**
 * Capa de Infraestructura: Utilidades de rutas y URLs de la Suite ANS.
 * Gestiona `NEXT_PUBLIC_BASE_PATH` para despliegues bajo subruta (`/cctv`)
 * sin romper `/detached-3d`, modelos `.glb` ni activos públicos.
 */

export function getBasePath(): string {
  const raw = (process.env.NEXT_PUBLIC_BASE_PATH || "").trim().replace(/\/+$/, "");
  if (!raw) return "";
  return raw.startsWith("/") ? raw : `/${raw}`;
}

export function withBasePath(path: string): string {
  if (!path) return path;
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("blob:") ||
    path.startsWith("data:") ||
    path.startsWith("idb:")
  ) {
    return path;
  }

  const basePath = getBasePath();
  if (!basePath) return path;

  if (path === basePath || path.startsWith(`${basePath}/`)) {
    return path;
  }

  return path.startsWith("/") ? `${basePath}${path}` : `${basePath}/${path}`;
}

export function getCoreApiUrl(): string {
  return (process.env.NEXT_PUBLIC_CORE_API_URL || "http://localhost:4100/api/core")
    .trim()
    .replace(/\/+$/, "");
}

export function getSuitePortalUrl(): string {
  return (process.env.NEXT_PUBLIC_SUITE_PORTAL_URL || "http://localhost:3100")
    .trim()
    .replace(/\/+$/, "");
}

export function buildPortalLoginRedirectUrl(currentUrl?: string): string {
  const portalUrl = getSuitePortalUrl();
  const target =
    currentUrl ??
    (typeof window !== "undefined" ? window.location.href : "");

  if (!target) {
    return `${portalUrl}/login`;
  }
  return `${portalUrl}/login?redirect=${encodeURIComponent(target)}`;
}
