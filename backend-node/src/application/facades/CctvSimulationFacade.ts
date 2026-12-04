/**
 * Patrón Estructural: Facade (refactoring.guru/design-patterns/facade)
 * Proporciona una interfaz de aplicación limpia y cohesiva para los controladores de Presentación,
 * ocultando la coordinación entre repositorios JSON, observadores de CatalogSubject,
 * importadores CSV, SceneEntityFactory y llamadas REST a PythonEngineAdapter.
 */
import crypto from "crypto";
import {
  CameraCatalogItem,
  getResolutionPixelsFromMp,
  inferLensTypeFromSpec,
  parseLensSpecification,
  sensorDimensionsFromLabel,
} from "../../domain/entities/CameraCatalogItem";
import { SceneObjectCatalogItem } from "../../domain/entities/SceneObjectCatalogItem";
import { GlbAssetStorageAdapter } from "../../infrastructure/storage/GlbAssetStorageAdapter";
import { ThumbnailStorageAdapter } from "../../infrastructure/storage/ThumbnailStorageAdapter";
import {
  CctvProject,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSummary,
} from "../../domain/entities/ProjectModel";
import {
  CatalogSubject,
  ProjectCameraSyncObserver,
} from "../../domain/observers/CatalogObserver";
import {
  ExportReportAdapterInput,
  PythonCameraAnalysisDto,
  PythonEngineAdapter,
} from "../../infrastructure/adapters/PythonEngineAdapter";
import { PrismaCatalogRepository } from "../../infrastructure/repositories/PrismaCatalogRepository";
import { PrismaSceneObjectCatalogRepository } from "../../infrastructure/repositories/PrismaSceneObjectCatalogRepository";
import { PrismaProjectRepository } from "../../infrastructure/repositories/PrismaProjectRepository";
import { PrismaUserRepository } from "../../infrastructure/repositories/PrismaUserRepository";
import {
  CatalogBulkService,
  DatasheetParseResult,
  ExcelCatalogImportResult,
} from "../services/CatalogBulkService";

export interface CatalogAuditActor {
  userId?: bigint;
  email?: string;
}

export class ProjectAccessError extends Error {
  constructor(
    public readonly statusCode: 403 | 404,
    message: string
  ) {
    super(message);
    this.name = "ProjectAccessError";
  }
}

export class CctvSimulationFacade {
  private readonly catalogSubject = new CatalogSubject();

  constructor(
    private readonly catalogRepo = new PrismaCatalogRepository(),
    private readonly projectRepo = new PrismaProjectRepository(),
    private readonly pythonAdapter = new PythonEngineAdapter(),
    private readonly sceneObjectCatalogRepo = new PrismaSceneObjectCatalogRepository(),
    private readonly userRepo = new PrismaUserRepository(),
    private readonly catalogBulkService = new CatalogBulkService()
  ) {
    this.catalogSubject.attach(new ProjectCameraSyncObserver(this.projectRepo));
  }

  private async resolveAuditActor(actor?: CatalogAuditActor): Promise<{
    userId?: bigint;
    userName?: string | null;
  }> {
    if (!actor?.userId) return {};
    try {
      const user = await this.userRepo.findById(actor.userId);
      return {
        userId: actor.userId,
        userName: user?.nombre || actor.email || null,
      };
    } catch {
      return {
        userId: actor.userId,
        userName: actor.email || null,
      };
    }
  }

  public async getSystemHealth(): Promise<{
    nodeService: string;
    pythonEngine: { reachable: boolean; detail: string };
  }> {
    try {
      const py = await this.pythonAdapter.checkHealth();
      return {
        nodeService: "ok",
        pythonEngine: { reachable: true, detail: py.service },
      };
    } catch (err) {
      return {
        nodeService: "ok",
        pythonEngine: { reachable: false, detail: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  // --- Camera Catalog Management + Observer Sync ---

  public async listCatalog(): Promise<CameraCatalogItem[]> {
    return this.catalogRepo.findAll();
  }

  public async saveCatalogItem(
    payload: Partial<Omit<CameraCatalogItem, "id" | "updatedAt">> & {
      id?: string;
      brand: string;
      model: string;
      megapixels: number;
      lensSpec: string;
    },
    actor?: CatalogAuditActor
  ): Promise<{ item: CameraCatalogItem; syncedCameras: number }> {
    const parsedLens = parseLensSpecification(payload.lensSpec);
    const estRes = getResolutionPixelsFromMp(
      payload.megapixels,
      payload.resolutionWidthPx,
      payload.resolutionHeightPx
    );
    const dims = sensorDimensionsFromLabel(payload.sensorFormatLabel || '1/2.8"');
    const id = payload.id?.trim() || `cat-${crypto.randomUUID().slice(0, 8)}`;
    const resolvedActor = await this.resolveAuditActor(actor);

    const saved = await this.catalogRepo.upsert(
      {
        id,
        brand: payload.brand.trim(),
        model: payload.model.trim(),
        partNumber: payload.partNumber?.trim() || null,
        category: payload.category || "dome",
        megapixels: payload.megapixels,
        resolutionWidthPx: estRes.horizontalPixels,
        resolutionHeightPx: estRes.verticalPixels,
        sensorFormatLabel: payload.sensorFormatLabel || '1/2.8"',
        sensorWidthMm: payload.sensorWidthMm || dims.widthMm,
        sensorHeightMm: payload.sensorHeightMm || dims.heightMm,
        lensType: inferLensTypeFromSpec(
          payload.lensSpec,
          payload.category,
          payload.lensType
        ),
        lensSpec: payload.lensSpec.trim(),
        minFocalMm: payload.minFocalMm || parsedLens.minFocalMm,
        maxFocalMm: payload.maxFocalMm || parsedLens.maxFocalMm,
        defaultFocalMm: payload.defaultFocalMm || parsedLens.defaultFocalMm,
        officialHfovDeg:
          typeof payload.officialHfovDeg === "number" ? payload.officialHfovDeg : null,
        officialVfovDeg:
          typeof payload.officialVfovDeg === "number" ? payload.officialVfovDeg : null,
        irRangeM: payload.irRangeM ?? payload.defaultReachM ?? 30,
        defaultReachM: payload.defaultReachM ?? 25,
        wdrDb: typeof payload.wdrDb === "number" ? payload.wdrDb : null,
        maxFps: typeof payload.maxFps === "number" ? payload.maxFps : null,
        minShutterDenominator:
          typeof payload.minShutterDenominator === "number"
            ? payload.minShutterDenominator
            : null,
        supportsHlc:
          typeof payload.supportsHlc === "boolean" ? payload.supportsHlc : null,
        supportsSmartIr:
          typeof payload.supportsSmartIr === "boolean" ? payload.supportsSmartIr : null,
        lprProcessingMode: payload.lprProcessingMode ?? null,
        ipRating: payload.ipRating?.trim() || null,
        ikRating: payload.ikRating?.trim() || null,
        powerSpec: payload.powerSpec?.trim() || null,
        createdByUserId: resolvedActor.userId ? String(resolvedActor.userId) : null,
        createdByName: resolvedActor.userName ?? null,
        updatedAt: new Date().toISOString(),
      },
      resolvedActor
    );
    const syncedCameras = await this.catalogSubject.notifyUpdated(saved);
    return { item: saved, syncedCameras };
  }

  public async deleteCatalogItem(id: string): Promise<boolean> {
    const deleted = await this.catalogRepo.deleteById(id);
    if (deleted) {
      await this.catalogSubject.notifyDeleted(id);
    }
    return deleted;
  }

  /**
   * Supports 6-column CSV catalog import guided by reference model:
   * Marca, Modelo, Megapixeles, Lente_mm, Sensor, Alcance_m
   */
  public async importCatalogCsv(
    csvText: string,
    actor?: CatalogAuditActor
  ): Promise<CameraCatalogItem[]> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const imported: CameraCatalogItem[] = [];

    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(/[;,]/).map((c) => c.trim());
      if (cols.length < 4) continue;
      if (i === 0 && /marca|brand/i.test(cols[0])) continue; // skip header row

      const [brand, model, mpStr, lensSpec, sensorStr = '1/2.8"', reachStr = "28"] = cols;
      const mp = Math.max(0.5, parseFloat(mpStr) || 4);
      const reach = Math.max(5, parseFloat(reachStr) || 28);
      const dims = sensorDimensionsFromLabel(sensorStr);
      const parsedLens = parseLensSpecification(lensSpec || "2.8");
      const estRes = getResolutionPixelsFromMp(mp);

      const { item } = await this.saveCatalogItem(
        {
          brand: brand || "Genérica",
          model: model || `Cam-${i + 1}`,
          category: "bullet",
          megapixels: mp,
          resolutionWidthPx: estRes.horizontalPixels,
          resolutionHeightPx: estRes.verticalPixels,
          lensType: inferLensTypeFromSpec(lensSpec || "2.8", "bullet"),
          lensSpec: lensSpec || "2.8",
          minFocalMm: parsedLens.minFocalMm,
          maxFocalMm: parsedLens.maxFocalMm,
          defaultFocalMm: parsedLens.defaultFocalMm,
          sensorFormatLabel: sensorStr,
          sensorWidthMm: dims.widthMm,
          sensorHeightMm: dims.heightMm,
          irRangeM: reach,
          defaultReachM: reach,
        },
        actor
      );
      imported.push(item);
    }
    return imported;
  }

  public generateCatalogExcelTemplate(): Buffer {
    return this.catalogBulkService.generateExcelTemplate();
  }

  public async importCatalogExcel(
    xlsxBase64: string,
    actor?: CatalogAuditActor
  ): Promise<ExcelCatalogImportResult> {
    const existingCatalog = await this.catalogRepo.findAll();
    return this.catalogBulkService.importExcelCatalog({
      xlsxBase64,
      existingCatalog,
      saveCatalogItem: (payload, auditActor) =>
        this.saveCatalogItem(payload, auditActor),
      actor,
    });
  }

  public async parseCatalogDatasheetPdf(params: {
    pdfBase64?: string;
    rawText?: string;
    filename?: string;
  }): Promise<DatasheetParseResult> {
    return this.catalogBulkService.parseDatasheetViaPython(
      params,
      this.pythonAdapter
    );
  }

  // --- Global 3D Scene Objects Catalog Management ---

  public async listSceneObjectCatalog(): Promise<SceneObjectCatalogItem[]> {
    return this.sceneObjectCatalogRepo.findAll();
  }

  public async saveSceneObjectCatalogItem(
    payload: Omit<
      SceneObjectCatalogItem,
      "id" | "updatedAt" | "isBuiltIn" | "createdByUserId" | "createdByName"
    > & { id?: string; isBuiltIn?: boolean },
    actor?: CatalogAuditActor
  ): Promise<SceneObjectCatalogItem> {
    const id = payload.id?.trim() || `obj-cat-${crypto.randomUUID().slice(0, 8)}`;
    const existing = payload.id
      ? await this.sceneObjectCatalogRepo.findById(id)
      : undefined;
    const resolvedActor = await this.resolveAuditActor(actor);

    const saved = await this.sceneObjectCatalogRepo.upsert(
      {
        id,
        name: payload.name.trim(),
        category: payload.category || "mobiliario",
        typeKey: payload.typeKey || "custom_glb",
        glbUrl: payload.glbUrl,
        ...(payload.thumbnailUrl !== undefined
          ? { thumbnailUrl: payload.thumbnailUrl }
          : {}),
        widthM: payload.widthM,
        depthM: payload.depthM,
        heightM: payload.heightM,
        blocksVision: Boolean(payload.blocksVision),
        accentHex: payload.accentHex || "#005BAA",
        isBuiltIn: Boolean(payload.isBuiltIn),
        createdByUserId: resolvedActor.userId ? String(resolvedActor.userId) : null,
        createdByName: resolvedActor.userName ?? null,
        updatedAt: new Date().toISOString(),
      },
      resolvedActor
    );

    if (
      existing?.thumbnailUrl &&
      payload.thumbnailUrl !== undefined &&
      existing.thumbnailUrl !== payload.thumbnailUrl
    ) {
      ThumbnailStorageAdapter.deleteByUrl(existing.thumbnailUrl);
    }

    return saved;
  }

  public async attachSceneObjectThumbnail(
    id: string,
    dataUrl: string,
    publicOrigin: string
  ): Promise<{ item: SceneObjectCatalogItem; thumbnailUrl: string } | null> {
    const existing = await this.sceneObjectCatalogRepo.findById(id);
    if (!existing) return null;

    const stored = ThumbnailStorageAdapter.saveDataUrl(dataUrl, existing.name);
    const thumbnailUrl = `${publicOrigin.replace(/\/+$/, "")}${stored.relativeUrl}`;

    const updated = await this.sceneObjectCatalogRepo.updateThumbnailUrl(id, thumbnailUrl);
    if (!updated) {
      ThumbnailStorageAdapter.deleteByUrl(stored.relativeUrl);
      return null;
    }

    if (existing.thumbnailUrl && existing.thumbnailUrl !== thumbnailUrl) {
      ThumbnailStorageAdapter.deleteByUrl(existing.thumbnailUrl);
    }

    return { item: updated, thumbnailUrl };
  }

  public async deleteSceneObjectCatalogItem(id: string): Promise<boolean> {
    const existing = await this.sceneObjectCatalogRepo.findById(id);
    const deleted = await this.sceneObjectCatalogRepo.deleteById(id);
    if (deleted && existing?.glbUrl) {
      GlbAssetStorageAdapter.deleteByUrl(existing.glbUrl);
    }
    if (deleted && existing?.thumbnailUrl) {
      ThumbnailStorageAdapter.deleteByUrl(existing.thumbnailUrl);
    }
    return deleted;
  }

  // --- Project Management (Aislado por Propiedad Multiusuario) ---

  public async listProjects(): Promise<CctvProject[]> {
    return this.projectRepo.findAll();
  }

  public async listProjectsForUser(userId: bigint): Promise<ProjectSummary[]> {
    return this.projectRepo.findSummariesByUser(userId);
  }

  public async getProject(id: string): Promise<CctvProject | undefined> {
    return this.projectRepo.findById(id);
  }

  public async getProjectForUser(id: string, userId: bigint): Promise<CctvProject> {
    const owner = await this.projectRepo.findOwnerById(id);
    if (!owner.exists) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }
    if (owner.userId === null || owner.userId !== userId) {
      throw new ProjectAccessError(
        403,
        "Acceso denegado: este proyecto pertenece a otro usuario."
      );
    }

    const project = await this.projectRepo.findById(id);
    if (!project) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }
    return project;
  }

  public async saveProject(
    payload: Omit<CctvProject, "id" | "updatedAt"> & { id?: string },
    ownerUserId?: bigint
  ): Promise<CctvProject> {
    const id = payload.id?.trim() || `proj-${crypto.randomUUID().slice(0, 8)}`;
    return this.projectRepo.upsert(
      {
        ...payload,
        id,
        userId: ownerUserId !== undefined ? String(ownerUserId) : payload.userId ?? null,
        updatedAt: new Date().toISOString(),
      },
      ownerUserId
    );
  }

  public async saveProjectForUser(
    payload: Omit<CctvProject, "id" | "updatedAt"> & { id?: string },
    userId: bigint,
    isUpdate = false
  ): Promise<CctvProject> {
    const candidateId = payload.id?.trim();

    if (isUpdate || candidateId) {
      const targetId = candidateId || "";
      if (targetId) {
        const owner = await this.projectRepo.findOwnerById(targetId);
        if (owner.exists && owner.userId !== userId) {
          throw new ProjectAccessError(
            403,
            "Acceso denegado: no tienes permiso para modificar este proyecto."
          );
        }
      }
    }

    // Resolver nombre real del ingeniero solo si falta o es placeholder (ahorra 1 query por guardado)
    let resolvedAuthor = payload.author?.trim() || "";
    const isPlaceholderAuthor =
      !resolvedAuthor || /^ingenier[ií]a\s+cctv$/i.test(resolvedAuthor);
    if (isPlaceholderAuthor) {
      try {
        const authenticatedUser = await this.userRepo.findById(userId);
        const userFullName = authenticatedUser?.nombre?.trim() || "";
        if (userFullName) {
          resolvedAuthor = userFullName;
        }
      } catch {
        // Conservar payload.author en caso de modo sin conexión
      }
    }

    return this.saveProject(
      {
        ...payload,
        author: resolvedAuthor || "Ingeniería CCTV",
      },
      userId
    );
  }

  public async deleteProject(id: string): Promise<boolean> {
    return this.projectRepo.deleteById(id);
  }

  public async deleteProjectForUser(id: string, userId: bigint): Promise<boolean> {
    const owner = await this.projectRepo.findOwnerById(id);
    if (!owner.exists) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }
    if (owner.userId === null || owner.userId !== userId) {
      throw new ProjectAccessError(
        403,
        "Acceso denegado: no tienes permiso para eliminar este proyecto."
      );
    }
    return this.projectRepo.deleteById(id);
  }

  // --- Python Optical / Visibility / PDF / Report Delegation ---

  public async analyzeScene(
    cameras: PlacedCamera[],
    walls: PlacedWall[],
    objects: PlacedSceneObject[]
  ): Promise<PythonCameraAnalysisDto[]> {
    return this.pythonAdapter.analyzeScene(cameras, walls, objects);
  }

  public async convertFloorplanPdf(
    pdfBase64: string,
    pageIndex = 0,
    scale = 2.0
  ): Promise<{ dataUrl: string; width: number; height: number; pageCount: number }> {
    return this.pythonAdapter.convertPdfToPng(pdfBase64, pageIndex, scale);
  }

  public async exportProjectReport(
    input: ExportReportAdapterInput
  ): Promise<{ buffer: Buffer; contentType: string; contentDisposition: string }> {
    return this.pythonAdapter.generateReport(input);
  }
}
