import cors from "cors";
import express from "express";
import { createApiRouter } from "./presentation/routes/apiRouter";

export function buildServerApp() {
  const app = express();
  app.use(cors());
  // Allow up to 60MB JSON payloads for calibrated high-res 2D floorplan & 3D POV captures
  app.use(express.json({ limit: "60mb" }));
  app.use("/api", createApiRouter());
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 4000);
  const app = buildServerApp();
  app.listen(port, "127.0.0.1", () => {
    console.log(`[Simulador CCTV — Node API] Escuchando en http://127.0.0.1:${port}/api`);
  });

  // Compatibilidad con credenciales OAuth preexistentes de ANSLINKS (Puerto 8000)
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || "";
  const enablePort8000 =
    redirectUri.includes(":8000") || process.env.ENABLE_OAUTH_PORT_8000 === "true";

  if (enablePort8000 && port !== 8000) {
    try {
      const bridgeApp = express();
      bridgeApp.use(cors());
      bridgeApp.use(express.json());
      bridgeApp.use("/api", createApiRouter());
      bridgeApp.listen(8000, "127.0.0.1", () => {
        console.log(
          `[Simulador CCTV — Puente OAuth] Escuchando en http://127.0.0.1:8000/api para recibir callbacks de Google OAuth autorizados en ANSLINKS`
        );
      });
    } catch (err) {
      console.warn(`[Simulador CCTV] No se pudo iniciar el puerto secundario 8000:`, err);
    }
  }
}
