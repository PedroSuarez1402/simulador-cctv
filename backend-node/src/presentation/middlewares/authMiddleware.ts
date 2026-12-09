/**
 * Capa de Presentación: Middleware de Autenticación SSO (RS256 + Cookie/Bearer).
 * Extrae `ans_access_token` de cookie HttpOnly o `Authorization: Bearer <token>`,
 * verifica firma RS256 contra `ans-core`, resuelve permisos activos en tiempo real
 * y ejecuta JIT Shadow Sync para vincular `req.user.id` al usuario local en MySQL.
 */
import { NextFunction, Request, Response } from "express";
import { CoreJwtVerifierAdapter, CoreSsoClaims } from "../../infrastructure/security/CoreJwtVerifierAdapter";
import { CorePermissionResolver } from "../../infrastructure/security/CorePermissionResolver";
import { ShadowUserSyncService } from "../../infrastructure/security/ShadowUserSyncService";

export const SSO_COOKIE_NAME = "ans_access_token";

export interface AuthenticatedUserContext {
  id: bigint;
  coreUserId: string;
  email: string;
  nombre?: string;
  roleId: number;
  authMethod: string;
  permissions: string[];
}

export interface AuthenticatedRequest extends Request {
  userClaims?: CoreSsoClaims;
  user?: AuthenticatedUserContext;
}

const jwtVerifier = new CoreJwtVerifierAdapter();
const permissionResolver = new CorePermissionResolver();
const shadowUserSync = new ShadowUserSyncService();

export async function closeCoreAuthResources(): Promise<void> {
  await permissionResolver.close();
}

function extractSsoToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SSO_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    return bearer.length > 0 ? bearer : null;
  }

  return null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractSsoToken(req);
  if (!token) {
    res.status(401).json({
      error: "No autenticado. Inicia sesión en la Suite ANS para acceder al Simulador CCTV.",
      detail: "No autenticado. Token SSO ausente.",
    });
    return;
  }

  try {
    const claims = await jwtVerifier.verifyAccessToken(token);
    const access = await permissionResolver.resolveAccess(claims, token);
    const localUser = await shadowUserSync.resolveLocalUser({
      coreUserId: claims.sub,
      email: claims.email,
      fullName: access.fullName,
      avatarUrl: access.avatarUrl,
    });

    const effectivePermissions = access.userStatus ? access.permissions : [];

    req.userClaims = {
      ...claims,
      permissions: effectivePermissions,
    };
    req.user = {
      id: localUser.id,
      coreUserId: claims.sub,
      email: localUser.email,
      nombre: localUser.nombre,
      roleId: claims.roleId,
      authMethod: claims.authMethod,
      permissions: effectivePermissions,
    };

    next();
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Token de acceso SSO inválido o expirado.";
    res.status(401).json({ error: message, detail: message });
  }
}

export const authMiddleware = requireAuth;
