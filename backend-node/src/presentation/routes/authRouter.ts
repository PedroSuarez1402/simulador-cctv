/**
 * Capa de Presentación: Enrutador de Autenticación Express.
 * Expone los endpoints de Google OAuth 2.0, login con contraseña, consulta de perfil y cambio de credenciales.
 */
import { Router } from "express";
import { AuthController } from "../controllers/AuthController";
import { requireAuth } from "../middlewares/authMiddleware";

export function createAuthRouter(controller = new AuthController()): Router {
  const router = Router();

  // Configuración pública (dominios autorizados y estado de Google OAuth)
  router.get("/config", controller.getConfig);

  // Flujo Google Workspace OAuth 2.0 / OpenID Connect
  router.get("/google/login", controller.googleLogin);
  router.get("/google/callback", controller.googleCallback);

  // Autenticación tradicional con correo corporativo y contraseña scrypt
  router.post("/login", controller.loginWithPassword);

  // Endpoints protegidos con token Bearer JWT
  router.get("/me", requireAuth, controller.getMe);
  router.post("/set-password", requireAuth, controller.setPassword);

  return router;
}
