/**
 * Patrón Estructural: Facade (refactoring.guru/design-patterns/facade)
 * Proporciona una interfaz de aplicación limpia y cohesiva para los controladores de Presentación,
 * delegando en CatalogService, ProjectService y PythonEngineAdapter.
 */
import { CameraCatalogItem } from "../../domain/entities/CameraCatalogItem";
import { SceneObjectCatalogItem } from "../../domain/entities/SceneObjectCatalogItem";
import {
  CctvProject,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSaveInput,
  ProjectSummary,
} from "../../domain/entities/ProjectModel";
import {
  ProjectAccessError,
  ProjectVersionConflictError,
} from "../../domain/errors/ProjectErrors";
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
import { CatalogAuditActor, CatalogService } from "../services/CatalogService";
import { ProjectService, SaveProjectForUserOptions } from "../services/ProjectService";

export { ProjectAccessError, ProjectVersionConflictError };
export type { CatalogAuditActor };

export class CctvSimulationFacade {
  private readonly catalogService: CatalogService;
  private readonly projectService: ProjectService;

  constructor(
    private readonly catalogRepo = new PrismaCatalogRepository(),
    private readonly projectRepo = new PrismaProjectRepository(),
    private readonly pythonAdapter = new PythonEngineAdapter(),
    private readonly sceneObjectCatalogRepo = new PrismaSceneObjectCatalogRepository(),
    private readonly userRepo = new PrismaUserRepository(),
    private readonly catalogBulkService = new CatalogBulkService(),
    projectService?: ProjectService,
    catalogService?: CatalogService
  ) {
    this.projectService = projectService ?? new ProjectService(this.projectRepo, this.userRepo);
    this.catalogService =
      catalogService ??
      new CatalogService(
        this.catalogRepo,
        this.projectRepo,
        this.pythonAdapter,
        this.sceneObjectCatalogRepo,
        this.userRepo,
        this.catalogBulkService
      );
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

  // --- Camera Catalog Management ---

  public async listCatalog(): Promise<CameraCatalogItem[]> {
    return this.catalogService.listCatalog();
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
    return this.catalogService.saveCatalogItem(payload, actor);
  }

  public async deleteCatalogItem(id: string): Promise<boolean> {
    return this.catalogService.deleteCatalogItem(id);
  }

  public async importCatalogCsv(
    csvText: string,
    actor?: CatalogAuditActor
  ): Promise<CameraCatalogItem[]> {
    return this.catalogService.importCatalogCsv(csvText, actor);
  }

  public generateCatalogExcelTemplate(): Buffer {
    return this.catalogService.generateCatalogExcelTemplate();
  }

  public async importCatalogExcel(
    xlsxBase64: string,
    actor?: CatalogAuditActor
  ): Promise<ExcelCatalogImportResult> {
    return this.catalogService.importCatalogExcel(xlsxBase64, actor);
  }

  public async parseCatalogDatasheetPdf(params: {
    pdfBase64?: string;
    rawText?: string;
    filename?: string;
  }): Promise<DatasheetParseResult> {
    return this.catalogService.parseCatalogDatasheetPdf(params);
  }

  // --- Global 3D Scene Objects Catalog Management ---

  public async listSceneObjectCatalog(): Promise<SceneObjectCatalogItem[]> {
    return this.catalogService.listSceneObjectCatalog();
  }

  public async saveSceneObjectCatalogItem(
    payload: Omit<
      SceneObjectCatalogItem,
      "id" | "updatedAt" | "isBuiltIn" | "createdByUserId" | "createdByName"
    > & { id?: string; isBuiltIn?: boolean },
    actor?: CatalogAuditActor
  ): Promise<SceneObjectCatalogItem> {
    return this.catalogService.saveSceneObjectCatalogItem(payload, actor);
  }

  public async attachSceneObjectThumbnail(
    id: string,
    dataUrl: string,
    publicOrigin: string
  ): Promise<{ item: SceneObjectCatalogItem; thumbnailUrl: string } | null> {
    return this.catalogService.attachSceneObjectThumbnail(id, dataUrl, publicOrigin);
  }

  public async deleteSceneObjectCatalogItem(id: string): Promise<boolean> {
    return this.catalogService.deleteSceneObjectCatalogItem(id);
  }

  // --- Project Management ---

  public async listProjects(): Promise<CctvProject[]> {
    return this.projectService.listProjects();
  }

  public async listProjectsForUser(userId: bigint): Promise<ProjectSummary[]> {
    return this.projectService.listProjectsForUser(userId);
  }

  public async getProject(id: string): Promise<CctvProject | undefined> {
    return this.projectService.getProject(id);
  }

  public async getProjectForUser(id: string, userId: bigint): Promise<CctvProject> {
    return this.projectService.getProjectForUser(id, userId);
  }

  public async saveProject(
    payload: ProjectSaveInput,
    ownerUserId?: bigint
  ): Promise<CctvProject> {
    return this.projectService.saveProject(payload, ownerUserId);
  }

  public async saveProjectForUser(
    payload: ProjectSaveInput,
    userId: bigint,
    optionsOrIsUpdate: boolean | SaveProjectForUserOptions = false
  ): Promise<CctvProject> {
    const options: SaveProjectForUserOptions =
      typeof optionsOrIsUpdate === "boolean"
        ? { isUpdate: optionsOrIsUpdate }
        : optionsOrIsUpdate;
    return this.projectService.saveProjectForUser(payload, userId, options);
  }

  public async duplicateProjectForUser(
    id: string,
    userId: bigint,
    customName?: string
  ): Promise<CctvProject> {
    return this.projectService.duplicateProjectForUser(id, userId, customName);
  }

  public async deleteProject(id: string): Promise<boolean> {
    return this.projectService.deleteProject(id);
  }

  public async deleteProjectForUser(id: string, userId: bigint): Promise<boolean> {
    return this.projectService.deleteProjectForUser(id, userId);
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
