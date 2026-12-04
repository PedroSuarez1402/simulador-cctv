/**
 * Capa de Presentación: Middleware de Autorización Granular RBAC por Permisos.
 * Regla de Oro RBAC: evalúa exclusivamente mediante cadenas de permiso
 * (`cctv.module.access`, `cctv.cameras.manage`, `cctv.objects3d.manage`, `cctv.reports.export`).
 */
import { NextFunction, Response } from "express";
import { CctvPermission } from "../../domain/security/CctvPermissions";
import { AuthenticatedRequest } from "./authMiddleware";

export function requirePermission(permission: CctvPermission | string) {
  return requireAnyPermission([permission]);
}

export function requireAnyPermission(permissions: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      res.status(401).json({
        error: "No autenticado. Inicia sesión para continuar.",
        detail: "No autenticado.",
        code: "UNAUTHENTICATED",
      });
      return;
    }

    const granted = Array.isArray(user.permissions) ? user.permissions : [];
    const allowed = permissions.some((permission) => granted.includes(permission));

    if (!allowed) {
      const message = `Acceso denegado. Se requiere el permiso: ${permissions.join(", ")}.`;
      res.status(403).json({
        error: message,
        detail: message,
        code: "MISSING_PERMISSION",
        requiredPermissions: permissions,
      });
      return;
    }

    next();
  };
}
