/**
 * Capa de Presentación: Middleware de Autenticación Bearer JWT.
 * Valida la cabecera Authorization: Bearer <token> y asegura el acceso a rutas protegidas.
 */
import { NextFunction, Request, Response } from "express";
import { AccessTokenPayload, decodeAccessToken } from "../../infrastructure/security/CryptoSecurity";

export interface AuthenticatedRequest extends Request {
  userClaims?: AccessTokenPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      detail: "No autenticado. Inicia sesión para acceder al Simulador CCTV.",
    });
    return;
  }

  const token = authHeader.slice(7).trim();

  try {
    const claims = decodeAccessToken(token);
    req.userClaims = claims;
    next();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Token de acceso inválido o expirado.";
    res.status(401).json({ detail: message });
  }
}
