import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import { FloorplanStorageAdapter } from "./infrastructure/storage/FloorplanStorageAdapter";
import { GlbAssetStorageAdapter } from "./infrastructure/storage/GlbAssetStorageAdapter";
import { ThumbnailStorageAdapter } from "./infrastructure/storage/ThumbnailStorageAdapter";
import { closeCoreAuthResources } from "./presentation/middlewares/authMiddleware";
import { createApiRouter } from "./presentation/routes/apiRouter";

function getAllowedCorsOrigins(): string[] {
  const defaults = [
    "http://localhost:3000",
    "http://localhost:3100",
    "http://localhost:8080",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3100",
    "http://127.0.0.1:8080",
  ];
  const extras = [
    process.env.CORS_ORIGINS || "",
    process.env.FRONTEND_URL || "",
    process.env.ANS_PORTAL_URL || "",
  ]
    .join(",")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return Array.from(new Set([...defaults, ...extras]));
}

function attachCommonMiddlewares(app: express.Express): void {
  app.set("trust proxy", 1);
  const allowedOrigins = getAllowedCorsOrigins();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.trim().replace(/\/+$/, "");
        if (allowedOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origen CORS no permitido: ${origin}`));
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  // Servicio estático de modelos 3D (.glb) subidos al catálogo global (sin pasar por Base64/MySQL)
  app.use(
    "/uploads/models",
    express.static(GlbAssetStorageAdapter.getUploadsDir(), {
      maxAge: "7d",
      immutable: true,
      setHeaders: (res) => {
        res.setHeader("Content-Type", "model/gltf-binary");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Vary", "Origin");
      },
    })
  );
  // Servicio estático de miniaturas 2D (.webp / .png / .jpg) para evitar descargar .glb al navegar catálogos
  app.use(
    "/uploads/thumbnails",
    express.static(ThumbnailStorageAdapter.getUploadsDir(), {
      maxAge: "30d",
      immutable: true,
      setHeaders: (res) => {
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Vary", "Origin");
      },
    })
  );
  // Servicio estático de planos arquitectónicos 2D (.png / .jpg / .webp) externalizados desde MySQL
  app.use(
    "/uploads/floorplans",
    express.static(FloorplanStorageAdapter.getUploadsDir(), {
      maxAge: "30d",
      immutable: true,
      setHeaders: (res) => {
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        res.setHeader("Vary", "Origin");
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
  const server = app.listen(port, () => {
    console.log(`[Simulador CCTV — Node API] Escuchando en http://localhost:${port}/api`);
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  const shutdown = (signal: string) => {
    console.info(`[Simulador CCTV — Node API] Recibida señal ${signal}, cerrando...`);
    server.close(async () => {
      await closeCoreAuthResources();
      process.exit(0);
    });
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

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
