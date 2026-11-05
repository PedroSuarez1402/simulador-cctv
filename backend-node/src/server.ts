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
}
