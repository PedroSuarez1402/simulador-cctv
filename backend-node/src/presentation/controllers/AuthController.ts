/**
 * Capa de Presentación: Controlador REST de Autenticación Híbrida.
 * Maneja Google Workspace OAuth 2.0 (redirección y callback hash), login tradicional y cambio de contraseña.
 */
import { Request, Response } from "express";
import { AuthService } from "../../application/services/AuthService";
import {
  AccountSuspendedError,
  CorporateDomainError,
} from "../../domain/entities/Usuario";
import { AuthenticatedRequest } from "../middlewares/authMiddleware";

export class AuthController {
  constructor(private authService = new AuthService()) {}

  public getConfig = (_req: Request, res: Response): void => {
    try {
      const config = this.authService.getAuthConfig();
      res.json(config);
    } catch (err: unknown) {
      res.status(500).json({ detail: "Error obteniendo configuración de autenticación." });
    }
  };

  public googleLogin = (req: Request, res: Response): void => {
    try {
      const originQuery = typeof req.query.origin === "string" ? req.query.origin : undefined;
      const frontendOrigin = this.sanitizeFrontendOrigin(originQuery);

      const redirectUrl = this.authService.getGoogleLoginUrl(frontendOrigin);
      res.redirect(redirectUrl);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error iniciando flujo con Google.";
      res.status(500).json({ detail: msg });
    }
  };

  public googleCallback = async (req: Request, res: Response): Promise<void> => {
    const defaultOrigin = this.sanitizeFrontendOrigin();
    let targetOrigin = defaultOrigin;

    const code = typeof req.query.code === "string" ? req.query.code : null;
    const state = typeof req.query.state === "string" ? req.query.state : null;
    const error = typeof req.query.error === "string" ? req.query.error : null;

    if (error) {
      const errorMsg =
        error === "access_denied"
          ? "Inicio de sesión cancelado por el usuario en Google."
          : `Error de Google OAuth: ${error}`;
      res.redirect(`${targetOrigin}/?auth_error=${encodeURIComponent(errorMsg)}`);
      return;
    }

    if (!state) {
      res.redirect(
        `${targetOrigin}/?auth_error=${encodeURIComponent("Parámetro de seguridad 'state' ausente en la respuesta de Google.")}`
      );
      return;
    }

    if (!code) {
      res.redirect(
        `${targetOrigin}/?auth_error=${encodeURIComponent("No se recibió el código temporal de Google.")}`
      );
      return;
    }

    try {
      const { token, targetOrigin: resolvedOrigin } = await this.authService.handleGoogleCallback(
        code,
        state
      );
      targetOrigin = this.sanitizeFrontendOrigin(resolvedOrigin);

      // Entrega del JWT vía URL Hash Fragment para protegerlo de logs HTTP de servidores y proxies
      res.redirect(`${targetOrigin}/#auth_token=${token}`);
    } catch (err: unknown) {
      let message = "Error inesperado durante la autenticación con Google.";

      if (err instanceof CorporateDomainError) {
        message = err.message;
      } else if (err instanceof AccountSuspendedError) {
        message = err.message;
      } else if (err instanceof Error) {
        message = err.message;
      }

      res.redirect(`${targetOrigin}/?auth_error=${encodeURIComponent(message)}`);
    }
  };

  public loginWithPassword = async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password } = req.body || {};

      if (!email || !password) {
        res.status(400).json({ detail: "Correo y contraseña son requeridos." });
        return;
      }

      const response = await this.authService.loginWithPassword(String(email), String(password));
      res.json(response);
    } catch (err: unknown) {
      if (err instanceof CorporateDomainError) {
        res.status(403).json({ detail: err.message });
        return;
      }
      const msg = err instanceof Error ? err.message : "Error al iniciar sesión.";
      res.status(401).json({ detail: msg });
    }
  };

  public getMe = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const claims = req.userClaims;
      if (!claims || !claims.sub) {
        res.status(401).json({ detail: "No autorizado." });
        return;
      }

      const profile = await this.authService.getMe(BigInt(claims.sub), claims.auth_method);
      res.json(profile);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error obteniendo perfil.";
      res.status(401).json({ detail: msg });
    }
  };

  public setPassword = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const claims = req.userClaims;
      if (!claims || !claims.sub) {
        res.status(401).json({ detail: "No autorizado." });
        return;
      }

      const { password, confirm_password, current_password } = req.body || {};
      const response = await this.authService.setPassword(
        BigInt(claims.sub),
        String(password || ""),
        String(confirm_password || ""),
        current_password ? String(current_password) : undefined,
        claims.auth_method
      );

      res.json(response);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error al configurar la contraseña.";
      res.status(400).json({ detail: msg });
    }
  };

  private sanitizeFrontendOrigin(candidate?: string): string {
    const fallback = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");
    if (!candidate) return fallback;

    try {
      const url = new URL(candidate.trim());
      const hostname = url.hostname.toLowerCase();
      if (
        hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname.endsWith(".grupoans.com.co") ||
        hostname === "grupoans.com.co"
      ) {
        return `${url.protocol}//${url.host}`;
      }
    } catch {
      // url inválida
    }
    return fallback;
  }
}
