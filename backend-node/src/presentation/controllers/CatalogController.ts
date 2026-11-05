/**
 * Capa de Presentación: Controlador del Catálogo de Cámaras.
 * Gestiona endpoints CRUD, validación Zod e importación masiva CSV.
 */
import { Request, Response } from "express";
import { z } from "zod";
import { CctvSimulationFacade } from "../../application/facades/CctvSimulationFacade";

export const catalogSchema = z.object({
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

export class CatalogController {
  constructor(private readonly facade: CctvSimulationFacade) {}

  public list = async (_req: Request, res: Response): Promise<void> => {
    const items = await this.facade.listCatalog();
    res.json({ items });
  };

  public create = async (req: Request, res: Response): Promise<void> => {
    const parsed = catalogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Datos de catálogo inválidos", details: parsed.error.flatten() });
      return;
    }
    const result = await this.facade.saveCatalogItem(parsed.data);
    res.status(201).json(result);
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const parsed = catalogSchema.safeParse({ ...req.body, id: String(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({ error: "Datos de catálogo inválidos", details: parsed.error.flatten() });
      return;
    }
    const result = await this.facade.saveCatalogItem(parsed.data);
    res.json(result);
  };

  public delete = async (req: Request, res: Response): Promise<void> => {
    const ok = await this.facade.deleteCatalogItem(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Modelo no encontrado en el catálogo" });
      return;
    }
    res.json({ deleted: true });
  };

  public importCsv = async (req: Request, res: Response): Promise<void> => {
    const csvText = typeof req.body?.csvText === "string" ? req.body.csvText : "";
    if (!csvText.trim()) {
      res.status(400).json({ error: "El contenido CSV está vacío" });
      return;
    }
    const imported = await this.facade.importCatalogCsv(csvText);
    res.status(201).json({ importedCount: imported.length, items: imported });
  };
}

