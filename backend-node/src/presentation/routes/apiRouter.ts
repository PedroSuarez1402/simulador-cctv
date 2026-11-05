/**
 * Presentation Layer: Express REST API Router (Port 4000).
 * Exposes strongly validated endpoints for the Next.js frontend and bridges to the Python Engine.
 */
import { Router, Request, Response } from "express";
import { z } from "zod";
import { CctvSimulationFacade } from "../../application/facades/CctvSimulationFacade";

const catalogSchema = z.object({
  id: z.string().optional(),
  brand: z.string().min(1),
  model: z.string().min(1),
  category: z.enum(["bullet", "dome", "turret", "ptz", "box"]).default("dome"),
  megapixels: z.number().min(0.3).max(128),
  lensSpec: z.string().min(1),
  defaultFocalMm: z.number().min(0.5).max(300),
  sensorFormatLabel: z.string().default('1/2.8"'),
  sensorWidthMm: z.number().min(1).max(50),
  sensorHeightMm: z.number().min(0.75).max(40),
  defaultReachM: z.number().min(2).max(500).default(25),
});

export function createApiRouter(facade = new CctvSimulationFacade()): Router {
  const router = Router();

  router.get("/health", async (_req: Request, res: Response) => {
    const status = await facade.getSystemHealth();
    res.json(status);
  });

  // --- Camera Catalog Endpoints ---

  router.get("/catalog", async (_req: Request, res: Response) => {
    const items = await facade.listCatalog();
    res.json({ items });
  });

  router.post("/catalog", async (req: Request, res: Response) => {
    const parsed = catalogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Datos de catálogo inválidos", details: parsed.error.flatten() });
      return;
    }
    const result = await facade.saveCatalogItem(parsed.data);
    res.status(201).json(result);
  });

  router.put("/catalog/:id", async (req: Request, res: Response) => {
    const parsed = catalogSchema.safeParse({ ...req.body, id: String(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Datos de catálogo inválidos", details: parsed.error.flatten() });
      return;
    }
    const result = await facade.saveCatalogItem(parsed.data);
    res.json(result);
  });

  router.delete("/catalog/:id", async (req: Request, res: Response) => {
    const ok = await facade.deleteCatalogItem(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Modelo no encontrado en el catálogo" });
      return;
    }
    res.json({ deleted: true });
  });

  router.post("/catalog/import-csv", async (req: Request, res: Response) => {
    const csvText = typeof req.body?.csvText === "string" ? req.body.csvText : "";
    if (!csvText.trim()) {
      res.status(400).json({ error: "El contenido CSV está vacío" });
      return;
    }
    const imported = await facade.importCatalogCsv(csvText);
    res.status(201).json({ importedCount: imported.length, items: imported });
  });

  // --- Project Persistence Endpoints ---

  router.get("/projects", async (_req: Request, res: Response) => {
    const projects = await facade.listProjects();
    res.json({ projects });
  });

  router.get("/projects/:id", async (req: Request, res: Response) => {
    const proj = await facade.getProject(String(req.params.id));
    if (!proj) {
      res.status(404).json({ error: "Proyecto no encontrado" });
      return;
    }
    res.json({ project: proj });
  });

  router.post("/projects", async (req: Request, res: Response) => {
    try {
      const saved = await facade.saveProject(req.body);
      res.status(201).json({ project: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.put("/projects/:id", async (req: Request, res: Response) => {
    try {
      const saved = await facade.saveProject({ ...req.body, id: String(req.params.id) });
      res.json({ project: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  router.delete("/projects/:id", async (req: Request, res: Response) => {
    const ok = await facade.deleteProject(String(req.params.id));
    res.json({ deleted: ok });
  });

  // --- Optical Simulation, PDF Floorplan, and Report Export (via Python Engine) ---

  router.post("/simulation/analyze", async (req: Request, res: Response) => {
    try {
      const { cameras = [], walls = [], objects = [] } = req.body ?? {};
      const results = await facade.analyzeScene(cameras, walls, objects);
      res.json({ results });
    } catch (err) {
      res.status(502).json({
        error: "Error comunicándose con el motor óptico Python",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  router.post("/floorplan/pdf-to-png", async (req: Request, res: Response) => {
    try {
      const { pdfBase64, pageIndex = 0, scale = 2.0 } = req.body ?? {};
      if (!pdfBase64 || typeof pdfBase64 !== "string") {
        res.status(400).json({ error: "pdfBase64 es obligatorio" });
        return;
      }
      const converted = await facade.convertFloorplanPdf(pdfBase64, pageIndex, scale);
      res.json(converted);
    } catch (err) {
      res.status(400).json({
        error: "No se pudo convertir el plano PDF",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  router.post("/reports/export", async (req: Request, res: Response) => {
    try {
      const { buffer, contentType, contentDisposition } = await facade.exportProjectReport(req.body);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", contentDisposition);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: "No se pudo generar el informe técnico",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });

  return router;
}
