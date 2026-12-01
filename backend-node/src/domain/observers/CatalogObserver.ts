/**
 * Patrón de Comportamiento: Observer (refactoring.guru/design-patterns/observer)
 * Desacopla el Catálogo de Cámaras de los Proyectos CCTV persistidos/activos: cada vez que se edita
 * un CameraCatalogItem (sensor en mm, lente en mm, megapíxeles, marca, modelo), todos los observadores
 * registrados sincronizan automáticamente las instancias coincidentes de PlacedCamera en los proyectos.
 */
import { CameraCatalogItem, parseLensSpecification } from "../entities/CameraCatalogItem";
import { CctvProject } from "../entities/ProjectModel";

export interface CatalogObserver {
  onCatalogItemUpdated(updatedSpec: CameraCatalogItem): Promise<number>;
  onCatalogItemDeleted(deletedCatalogId: string): Promise<void>;
}

export class CatalogSubject {
  private observers: CatalogObserver[] = [];

  public attach(observer: CatalogObserver): void {
    if (!this.observers.includes(observer)) {
      this.observers.push(observer);
    }
  }

  public detach(observer: CatalogObserver): void {
    this.observers = this.observers.filter((o) => o !== observer);
  }

  public async notifyUpdated(spec: CameraCatalogItem): Promise<number> {
    let totalSynced = 0;
    for (const obs of this.observers) {
      totalSynced += await obs.onCatalogItemUpdated(spec);
    }
    return totalSynced;
  }

  public async notifyDeleted(catalogId: string): Promise<void> {
    for (const obs of this.observers) {
      await obs.onCatalogItemDeleted(catalogId);
    }
  }
}

export interface ProjectRepositoryPort {
  findAll(): Promise<CctvProject[]>;
  saveAll(projects: CctvProject[]): Promise<void>;
}

export class ProjectCameraSyncObserver implements CatalogObserver {
  constructor(private readonly projectRepo: ProjectRepositoryPort) {}

  public async onCatalogItemUpdated(spec: CameraCatalogItem): Promise<number> {
    const projects = await this.projectRepo.findAll();
    const parsedLens = parseLensSpecification(spec.lensSpec);
    let syncedCameras = 0;
    let mutated = false;

    for (const proj of projects) {
      for (const cam of proj.cameras) {
        if (cam.catalogId === spec.id) {
          cam.brand = spec.brand;
          cam.model = spec.model;
          cam.sensorWidthMm = spec.sensorWidthMm;
          cam.sensorHeightMm = spec.sensorHeightMm;
          cam.megapixels = spec.megapixels;
          cam.resolutionWidthPx = spec.resolutionWidthPx;
          cam.resolutionHeightPx = spec.resolutionHeightPx;
          cam.officialHfovDeg = spec.officialHfovDeg ?? null;
          cam.officialVfovDeg = spec.officialVfovDeg ?? null;
          cam.irRangeM = spec.irRangeM ?? 30;
          cam.maxFps = spec.maxFps ?? null;
          cam.minShutterDenominator = spec.minShutterDenominator ?? null;
          cam.supportsHlc = spec.supportsHlc ?? null;
          cam.supportsSmartIr = spec.supportsSmartIr ?? null;
          cam.lprProcessingMode = spec.lprProcessingMode ?? null;
          cam.lensSpec = spec.lensSpec;
          // Clamp existing focal length within new lens spec bounds
          if (cam.focalLengthMm < parsedLens.minFocalMm || cam.focalLengthMm > parsedLens.maxFocalMm) {
            cam.focalLengthMm = parsedLens.defaultFocalMm;
          }
          proj.updatedAt = new Date().toISOString();
          syncedCameras++;
          mutated = true;
        }
      }
    }

    if (mutated) {
      await this.projectRepo.saveAll(projects);
    }
    return syncedCameras;
  }

  public async onCatalogItemDeleted(deletedCatalogId: string): Promise<void> {
    const projects = await this.projectRepo.findAll();
    let mutated = false;
    for (const proj of projects) {
      for (const cam of proj.cameras) {
        if (cam.catalogId === deletedCatalogId) {
          cam.catalogId = null; // Detach cleanly while preserving camera optics on plan
          mutated = true;
        }
      }
    }
    if (mutated) {
      await this.projectRepo.saveAll(projects);
    }
  }
}
