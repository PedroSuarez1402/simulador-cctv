/**
 * Capa de Presentación: Controlador del Catálogo Global (Cámaras CCTV y Objetos 3D .glb).
 * Gestiona endpoints CRUD, validación técnica IEC 62676-4 con Zod, importación CSV y trazabilidad de autoría.
 */
import { Request, Response } from "express";
import { z } from "zod";
import {
  CatalogAuditActor,
  CctvSimulationFacade,
} from "../../application/facades/CctvSimulationFacade";
import { GlbAssetStorageAdapter } from "../../infrastructure/storage/GlbAssetStorageAdapter";
import { GlbOptimizationAdapter } from "../../infrastructure/storage/GlbOptimizationAdapter";
import { ThumbnailStorageAdapter } from "../../infrastructure/storage/ThumbnailStorageAdapter";
import { AuthenticatedRequest } from "../middlewares/authMiddleware";
import { resolvePublicUploadUrl } from "../utils/publicUploadUrl";

export const catalogSchema = z.object({
  id: z.string().optional(),
  brand: z.string().min(1),
  model: z.string().min(1),
  partNumber: z.string().nullable().optional(),
  category: z
    .enum(["bullet", "dome", "turret", "ptz", "fisheye", "multisensor", "box"])
    .default("dome"),
  megapixels: z.number().min(0.3).max(128),
  resolutionWidthPx: z.number().int().min(320).max(16384).optional(),
  resolutionHeightPx: z.number().int().min(240).max(16384).optional(),
  lensType: z
    .enum(["fixed", "varifocal_manual", "motorized_zoom", "fisheye"])
    .optional(),
  lensSpec: z.string().min(1),
  minFocalMm: z.number().min(0.5).max(300).optional(),
  maxFocalMm: z.number().min(0.5).max(300).optional(),
  defaultFocalMm: z.number().min(0.5).max(300),
  officialHfovDeg: z.number().min(1).max(360).nullable().optional(),
  officialVfovDeg: z.number().min(1).max(360).nullable().optional(),
  sensorFormatLabel: z.string().default('1/2.8"'),
  sensorWidthMm: z.number().min(1).max(50),
  sensorHeightMm: z.number().min(0.75).max(40),
  irRangeM: z.number().min(0).max(1000).optional(),
  defaultReachM: z.number().min(2).max(500).default(25),
  wdrDb: z.number().int().min(0).max(200).nullable().optional(),
  maxFps: z.number().int().min(1).max(240).nullable().optional(),
  minShutterDenominator: z.number().int().min(30).max(100000).nullable().optional(),
  supportsHlc: z.boolean().nullable().optional(),
  supportsSmartIr: z.boolean().nullable().optional(),
  lprProcessingMode: z
    .enum(["none", "vms_server", "edge_anpr"])
    .nullable()
    .optional(),
  ipRating: z.string().nullable().optional(),
  ikRating: z.string().nullable().optional(),
  powerSpec: z.string().nullable().optional(),
});

export const sceneObjectCatalogSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  category: z
    .enum([
      "personas",
      "vehiculos",
      "mobiliario",
      "accesos",
      "infraestructura",
      "vegetacion",
      "arquitectura",
      "personalizado",
    ])
    .default("mobiliario"),
  typeKey: z.string().min(1).default("custom_glb"),
  glbUrl: z.string().min(1),
  thumbnailUrl: z.string().nullable().optional(),
  widthM: z.number().min(0.05).max(100),
  depthM: z.number().min(0.05).max(100),
  heightM: z.number().min(0.05).max(100),
  blocksVision: z.boolean().default(true),
  accentHex: z.string().default("#005BAA"),
});

function extractActor(req: Request): CatalogAuditActor | undefined {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.user) return undefined;
  return {
    userId: authReq.user.id,
    email: authReq.user.email,
  };
}

export class CatalogController {
  constructor(private readonly facade: CctvSimulationFacade) {}

  // --- Catálogo Global de Cámaras CCTV ---

  public list = async (_req: Request, res: Response): Promise<void> => {
    const items = await this.facade.listCatalog();
    res.json({ items });
  };

  public create = async (req: Request, res: Response): Promise<void> => {
    const parsed = catalogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Datos de catálogo inválidos",
        details: parsed.error.flatten(),
      });
      return;
    }
    const result = await this.facade.saveCatalogItem(parsed.data, extractActor(req));
    res.status(201).json(result);
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const parsed = catalogSchema.safeParse({ ...req.body, id: String(req.params.id) });
    if (!parsed.success) {
      res.status(400).json({
        error: "Datos de catálogo inválidos",
        details: parsed.error.flatten(),
      });
      return;
    }
    const result = await this.facade.saveCatalogItem(parsed.data, extractActor(req));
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
    const imported = await this.facade.importCatalogCsv(csvText, extractActor(req));
    res.status(201).json({ importedCount: imported.length, items: imported });
  };

  public downloadExcelTemplate = (_req: Request, res: Response): void => {
    const buffer = this.facade.generateCatalogExcelTemplate();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Plantilla_Catalogo_Camaras_CCTV.xlsx"'
    );
    res.send(buffer);
  };

  public importExcel = async (req: Request, res: Response): Promise<void> => {
    const xlsxBase64 =
      typeof req.body?.xlsxBase64 === "string" ? req.body.xlsxBase64 : "";
    if (!xlsxBase64.trim()) {
      res.status(400).json({ error: "No se recibió el archivo Excel (.xlsx)." });
      return;
    }
    try {
      const summary = await this.facade.importCatalogExcel(
        xlsxBase64,
        extractActor(req)
      );
      res.status(201).json(summary);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : "Error procesando la plantilla Excel (.xlsx)",
      });
    }
  };

  public parseDatasheet = async (req: Request, res: Response): Promise<void> => {
    const pdfBase64 =
      typeof req.body?.pdfBase64 === "string"
        ? req.body.pdfBase64
        : typeof req.body?.pdf_base64 === "string"
          ? req.body.pdf_base64
          : undefined;
    const rawText =
      typeof req.body?.rawText === "string"
        ? req.body.rawText
        : typeof req.body?.raw_text === "string"
          ? req.body.raw_text
          : undefined;
    const filename =
      typeof req.body?.filename === "string" ? req.body.filename : "datasheet.pdf";

    if (!pdfBase64 && !rawText) {
      res.status(400).json({
        error: "Debes adjuntar un archivo Datasheet PDF válido.",
      });
      return;
    }

    try {
      const result = await this.facade.parseCatalogDatasheetPdf({
        pdfBase64,
        rawText,
        filename,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : "Error al analizar el Datasheet PDF en el motor Python.",
      });
    }
  };

  // --- Catálogo Global de Objetos 3D (.glb) ---

  private toPublicSceneObject<
    T extends { glbUrl: string; thumbnailUrl?: string | null },
  >(item: T, req: Request): T {
    return {
      ...item,
      glbUrl: resolvePublicUploadUrl(item.glbUrl, req),
      thumbnailUrl: resolvePublicUploadUrl(item.thumbnailUrl ?? null, req) ?? null,
    };
  }

  public listObjects = async (req: Request, res: Response): Promise<void> => {
    const items = await this.facade.listSceneObjectCatalog();
    res.json({ items: items.map((item) => this.toPublicSceneObject(item, req)) });
  };

  public uploadObjectGlb = async (req: Request, res: Response): Promise<void> => {
    const rawBuffer = req.body;
    if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
      res.status(400).json({
        error: "No se recibió el contenido binario del archivo .glb.",
      });
      return;
    }

    const queryName =
      typeof req.query.filename === "string" ? req.query.filename : undefined;
    const headerName =
      typeof req.headers["x-file-name"] === "string"
        ? decodeURIComponent(req.headers["x-file-name"])
        : undefined;

    try {
      const opt = await GlbOptimizationAdapter.optimizeBuffer(rawBuffer);
      const stored = GlbAssetStorageAdapter.saveGlbBuffer(
        opt.buffer,
        queryName || headerName || "modelo-3d.glb"
      );
      const host = req.get("host") || "127.0.0.1:4000";
      const publicUrl = `${req.protocol}://${host}${stored.relativeUrl}`;
      res.status(201).json({
        glbUrl: publicUrl,
        relativeUrl: stored.relativeUrl,
        fileName: stored.fileName,
        sizeBytes: stored.sizeBytes,
        wasOptimized: opt.wasOptimized,
        originalSizeBytes: opt.originalSizeBytes,
        savedPercent: opt.savedPercent,
        originalTriangles: opt.originalTriangles,
        optimizedTriangles: opt.optimizedTriangles,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : "Error almacenando el archivo binario .glb.",
      });
    }
  };

  public uploadObjectThumbnail = async (req: Request, res: Response): Promise<void> => {
    const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "";
    const filename = typeof req.body?.filename === "string" ? req.body.filename : "objeto-3d";
    if (!dataUrl) {
      res.status(400).json({ error: "No se recibió la imagen miniatura en base64." });
      return;
    }

    try {
      const stored = ThumbnailStorageAdapter.saveDataUrl(dataUrl, filename);
      const host = req.get("host") || "127.0.0.1:4000";
      const thumbnailUrl = `${req.protocol}://${host}${stored.relativeUrl}`;
      res.status(201).json({
        thumbnailUrl,
        relativeUrl: stored.relativeUrl,
        fileName: stored.fileName,
        sizeBytes: stored.sizeBytes,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Error almacenando miniatura.",
      });
    }
  };

  public attachObjectThumbnail = async (req: Request, res: Response): Promise<void> => {
    const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "";
    if (!dataUrl) {
      res.status(400).json({ error: "No se recibió la imagen miniatura." });
      return;
    }

    const host = req.get("host") || "127.0.0.1:4000";
    const origin = `${req.protocol}://${host}`;
    try {
      const result = await this.facade.attachSceneObjectThumbnail(
        String(req.params.id),
        dataUrl,
        origin
      );
      if (!result) {
        res.status(404).json({ error: "Objeto 3D no encontrado en el catálogo" });
        return;
      }
      res.json({
        item: this.toPublicSceneObject(result.item, req),
        thumbnailUrl: resolvePublicUploadUrl(result.thumbnailUrl, req),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Error guardando miniatura del objeto.",
      });
    }
  };

  public createObject = async (req: Request, res: Response): Promise<void> => {
    const parsed = sceneObjectCatalogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Datos de objeto 3D inválidos",
        details: parsed.error.flatten(),
      });
      return;
    }
    const item = await this.facade.saveSceneObjectCatalogItem(parsed.data, extractActor(req));
    res.status(201).json({ item: this.toPublicSceneObject(item, req) });
  };

  public updateObject = async (req: Request, res: Response): Promise<void> => {
    const parsed = sceneObjectCatalogSchema.safeParse({
      ...req.body,
      id: String(req.params.id),
    });
    if (!parsed.success) {
      res.status(400).json({
        error: "Datos de objeto 3D inválidos",
        details: parsed.error.flatten(),
      });
      return;
    }
    const item = await this.facade.saveSceneObjectCatalogItem(parsed.data, extractActor(req));
    res.json({ item: this.toPublicSceneObject(item, req) });
  };

  public deleteObject = async (req: Request, res: Response): Promise<void> => {
    const ok = await this.facade.deleteSceneObjectCatalogItem(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "Objeto 3D no encontrado en el catálogo" });
      return;
    }
    res.json({ deleted: true });
  };
}

