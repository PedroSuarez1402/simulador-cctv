import { Request } from "express";

const LEGACY_LOCAL_UPLOAD_PATTERN =
  /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/uploads\/(?:models|thumbnails|floorplans)\/.+)$/i;

const RELATIVE_UPLOAD_PATTERN = /^(\/uploads\/(?:models|thumbnails|floorplans)\/.+)$/i;

/**
 * Normaliza URLs legacy (`http://localhost:4000/uploads/...` o `/uploads/...`)
 * al host y protocolo públicos de la petición actual (Gateway Nginx o dev directo).
 */
export function resolvePublicUploadUrl(
  rawUrl: string,
  req: Request
): string;
export function resolvePublicUploadUrl(
  rawUrl: string | null | undefined,
  req: Request
): string | null | undefined;
export function resolvePublicUploadUrl(
  rawUrl: string | null | undefined,
  req: Request
): string | null | undefined {
  if (typeof rawUrl !== "string") {
    return rawUrl;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return rawUrl;
  }

  const legacyMatch = trimmed.match(LEGACY_LOCAL_UPLOAD_PATTERN);
  const uploadPath = legacyMatch
    ? legacyMatch[1]
    : trimmed.match(RELATIVE_UPLOAD_PATTERN)?.[1];

  if (!uploadPath) {
    return rawUrl;
  }

  const host = req.get("host") || "127.0.0.1:4000";
  return `${req.protocol}://${host}${uploadPath}`;
}
