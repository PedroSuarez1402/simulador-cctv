/**
 * Patrón Estructural: Facade (refactoring.guru/design-patterns/facade)
 * Proporciona una interfaz de aplicación limpia y cohesiva para los controladores de Presentación,
 * ocultando la coordinación entre repositorios JSON, observadores de CatalogSubject,
 * importadores CSV, SceneEntityFactory y llamadas REST a PythonEngineAdapter.
 */
import crypto from "crypto";
import {
  CameraCatalogItem,
  parseLensSpecification,
  sensorDimensionsFromLabel,
} from "../../domain/entities/CameraCatalogItem";
import {
  CctvProject,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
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
import { PrismaProjectRepository } from "../../infrastructure/repositories/PrismaProjectRepository";

export class CctvSimulationFacade {
  private readonly catalogSubject = new CatalogSubject();

  constructor(
    private readonly catalogRepo = new PrismaCatalogRepository(),
    private readonly projectRepo = new PrismaProjectRepository(),
    private readonly pythonAdapter = new PythonEngineAdapter()
  ) {
    this.catalogSubject.attach(new ProjectCameraSyncObserver(this.projectRepo));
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
    payload: Omit<CameraCatalogItem, "id" | "updatedAt"> & { id?: string }
  ): Promise<{ item: CameraCatalogItem; syncedCameras: number }> {
    const parsedLens = parseLensSpecification(payload.lensSpec);
    const id = payload.id?.trim() || `cat-${crypto.randomUUID().slice(0, 8)}`;
    const saved = await this.catalogRepo.upsert({
      ...payload,
      id,
      defaultFocalMm: payload.defaultFocalMm || parsedLens.defaultFocalMm,
      updatedAt: new Date().toISOString(),
    });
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
  public async importCatalogCsv(csvText: string): Promise<CameraCatalogItem[]> {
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

      const { item } = await this.saveCatalogItem({
        brand: brand || "Genérica",
        model: model || `Cam-${i + 1}`,
        category: "bullet",
        megapixels: mp,
        lensSpec: lensSpec || "2.8",
        defaultFocalMm: parsedLens.defaultFocalMm,
        sensorFormatLabel: sensorStr,
        sensorWidthMm: dims.widthMm,
        sensorHeightMm: dims.heightMm,
        defaultReachM: reach,
      });
      imported.push(item);
    }
    return imported;
  }

  // --- Project Management ---

  public async listProjects(): Promise<CctvProject[]> {
    return this.projectRepo.findAll();
  }

  public async getProject(id: string): Promise<CctvProject | undefined> {
    return this.projectRepo.findById(id);
  }

  public async saveProject(
    payload: Omit<CctvProject, "id" | "updatedAt"> & { id?: string }
  ): Promise<CctvProject> {
    const id = payload.id?.trim() || `proj-${crypto.randomUUID().slice(0, 8)}`;
    return this.projectRepo.upsert({
      ...payload,
      id,
      updatedAt: new Date().toISOString(),
    });
  }

  public async deleteProject(id: string): Promise<boolean> {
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
