import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { GlbAssetStorageAdapter } from "./infrastructure/storage/GlbAssetStorageAdapter";
import { ThumbnailStorageAdapter } from "./infrastructure/storage/ThumbnailStorageAdapter";
import { createApiRouter } from "./presentation/routes/apiRouter";

function attachCommonMiddlewares(app: express.Express): void {
  app.use(cors());
  // Servicio estático de modelos 3D (.glb) subidos al catálogo global (sin pasar por Base64/MySQL)
  app.use(
    "/uploads/models",
    express.static(GlbAssetStorageAdapter.getUploadsDir(), {
      maxAge: "7d",
      setHeaders: (res) => {
        res.setHeader("Content-Type", "model/gltf-binary");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      },
    })
  );
  // Servicio estático de miniaturas 2D (.webp / .png / .jpg) para evitar descargar .glb al navegar catálogos
  app.use(
    "/uploads/thumbnails",
    express.static(ThumbnailStorageAdapter.getUploadsDir(), {
      maxAge: "30d",
      setHeaders: (res) => {
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      },
    })
  );
  // Límite de 60MB para planos arquitectónicos en alta resolución (Base64) y capturas 3D POV
  app.use(express.json({ limit: "60mb" }));
  app.use(express.urlencoded({ limit: "60mb", extended: true }));

  // Trazabilidad en terminal para operaciones de mutación (POST / PUT / DELETE)
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" && !req.path.endsWith("/simulation/analyze")) {
      const startedAt = Date.now();
      res.on("finish", () => {
        const elapsedMs = Date.now() - startedAt;
        const level = res.statusCode >= 400 ? console.error : console.log;
        level(
          `[Simulador CCTV — HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${elapsedMs}ms)`
        );
      });
    }
    next();
  });

  app.use("/api", createApiRouter());

  // Middleware Global de Captura de Errores de Express (413 Payload Too Large, JSON malformado, excepciones no controladas)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error & { status?: number; statusCode?: number; type?: string }, req: Request, res: Response, _next: NextFunction) => {
    const statusCode = err.statusCode ?? err.status ?? (err.type === "entity.too.large" ? 413 : 500);
    console.error(
      `[Simulador CCTV — Error Global Express] ${req.method} ${req.originalUrl} (HTTP ${statusCode}):`,
      err.stack || err
    );

    if (res.headersSent) {
      return;
    }

    const friendlyMessage =
      statusCode === 413
        ? "El archivo o la carga útil supera el límite permitido por el servidor (máx. 250 MB para modelos .glb y 60 MB para planos)."
        : err.message || "Error interno en el servidor Node.js";

    res.status(statusCode).json({
      error: friendlyMessage,
      detail: err.message,
      statusCode,
    });
  });
}

export function buildServerApp() {
  const app = express();
  attachCommonMiddlewares(app);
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
      attachCommonMiddlewares(bridgeApp);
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
