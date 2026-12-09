/**
 * Capa de Aplicación: Servicio de Proyectos CCTV.
 * Centraliza aislamiento estricto por propietario (404 uniforme), externalización
 * transparente de planos a disco, control de versiones optimista (409) y duplicación.
 */
import crypto from "crypto";
import {
  CctvProject,
  ProjectSaveInput,
  ProjectSummary,
} from "../../domain/entities/ProjectModel";
import {
  ProjectAccessError,
  ProjectVersionConflictError,
} from "../../domain/errors/ProjectErrors";
import { PrismaProjectRepository } from "../../infrastructure/repositories/PrismaProjectRepository";
import { PrismaUserRepository } from "../../infrastructure/repositories/PrismaUserRepository";
import { FloorplanStorageAdapter } from "../../infrastructure/storage/FloorplanStorageAdapter";

export interface SaveProjectForUserOptions {
  isUpdate?: boolean;
  expectedVersion?: number;
}

export class ProjectService {
  constructor(
    private readonly projectRepo = new PrismaProjectRepository(),
    private readonly userRepo = new PrismaUserRepository()
  ) {}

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
    if (!owner.exists || owner.userId === null || owner.userId !== userId) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }

    const project = await this.projectRepo.findById(id);
    if (!project) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }
    return project;
  }

  public async saveProject(
    payload: ProjectSaveInput,
    ownerUserId?: bigint
  ): Promise<CctvProject> {
    const id = payload.id?.trim() || `proj-${crypto.randomUUID().slice(0, 8)}`;
    const resolvedFloorplan = FloorplanStorageAdapter.resolveForStorage(
      payload.floorPlan?.dataUrl,
      payload.floorPlan?.name || payload.name
    );

    try {
      return await this.projectRepo.upsert(
        {
          ...payload,
          id,
          userId: ownerUserId !== undefined ? String(ownerUserId) : payload.userId ?? null,
          floorPlan: {
            name: payload.floorPlan?.name ?? "Plano Base",
            dataUrl: resolvedFloorplan.storedUrl,
            widthPx: payload.floorPlan?.widthPx ?? 0,
            heightPx: payload.floorPlan?.heightPx ?? 0,
            scalePxPerMeter: payload.floorPlan?.scalePxPerMeter ?? 50,
          },
          updatedAt: new Date().toISOString(),
        },
        ownerUserId,
        payload.expectedVersion
      );
    } catch (err) {
      if (resolvedFloorplan.createdRelativeUrl) {
        FloorplanStorageAdapter.deleteByUrl(resolvedFloorplan.createdRelativeUrl);
      }
      throw err;
    }
  }

  public async saveProjectForUser(
    payload: ProjectSaveInput,
    userId: bigint,
    options: SaveProjectForUserOptions = {}
  ): Promise<CctvProject> {
    const candidateId = payload.id?.trim() || "";
    let previousFloorplanUrl: string | null = null;

    if (options.isUpdate) {
      if (!candidateId) {
        throw new ProjectAccessError(404, "Proyecto no encontrado.");
      }
      const owner = await this.projectRepo.findOwnerById(candidateId);
      if (!owner.exists || owner.userId === null || owner.userId !== userId) {
        throw new ProjectAccessError(404, "Proyecto no encontrado.");
      }
      if (options.expectedVersion !== undefined && options.expectedVersion !== owner.version) {
        throw new ProjectVersionConflictError(owner.version, options.expectedVersion);
      }
      previousFloorplanUrl = owner.floorPlanDataUrl;
    } else if (candidateId) {
      const owner = await this.projectRepo.findOwnerById(candidateId);
      if (owner.exists) {
        if (owner.userId === null || owner.userId !== userId) {
          throw new ProjectAccessError(404, "Proyecto no encontrado.");
        }
        if (options.expectedVersion !== undefined && options.expectedVersion !== owner.version) {
          throw new ProjectVersionConflictError(owner.version, options.expectedVersion);
        }
        previousFloorplanUrl = owner.floorPlanDataUrl;
      }
    }

    const resolvedAuthor = await this.resolveAuthorName(payload.author, userId);
    const id = candidateId || `proj-${crypto.randomUUID().slice(0, 8)}`;
    const resolvedFloorplan = FloorplanStorageAdapter.resolveForStorage(
      payload.floorPlan?.dataUrl,
      payload.floorPlan?.name || payload.name
    );

    let saved: CctvProject;
    try {
      saved = await this.projectRepo.upsert(
        {
          ...payload,
          id,
          userId: String(userId),
          author: resolvedAuthor,
          floorPlan: {
            name: payload.floorPlan?.name ?? "Plano Base",
            dataUrl: resolvedFloorplan.storedUrl,
            widthPx: payload.floorPlan?.widthPx ?? 0,
            heightPx: payload.floorPlan?.heightPx ?? 0,
            scalePxPerMeter: payload.floorPlan?.scalePxPerMeter ?? 50,
          },
          updatedAt: new Date().toISOString(),
        },
        userId,
        options.expectedVersion
      );
    } catch (err) {
      if (resolvedFloorplan.createdRelativeUrl) {
        FloorplanStorageAdapter.deleteByUrl(resolvedFloorplan.createdRelativeUrl);
      }
      throw err;
    }

    const prevRelative = FloorplanStorageAdapter.extractRelativeFloorplanPath(previousFloorplanUrl);
    if (prevRelative && prevRelative !== resolvedFloorplan.storedUrl) {
      await this.cleanupFloorplanIfUnreferenced(prevRelative);
    }

    return saved;
  }

  public async duplicateProjectForUser(
    id: string,
    userId: bigint,
    customName?: string
  ): Promise<CctvProject> {
    const owner = await this.projectRepo.findOwnerById(id);
    if (!owner.exists || owner.userId === null || owner.userId !== userId) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }

    const source = await this.projectRepo.findById(id);
    if (!source) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }

    const newId = `proj-${crypto.randomUUID().slice(0, 8)}`;
    const duplicatedName = (customName?.trim() || `${source.name} (Copia)`).slice(0, 150);
    const resolvedFloorplan = FloorplanStorageAdapter.resolveForStorage(
      source.floorPlan?.dataUrl,
      source.floorPlan?.name || duplicatedName
    );

    try {
      return await this.projectRepo.upsert(
        {
          id: newId,
          userId: String(userId),
          organizationId: source.organizationId ?? null,
          name: duplicatedName,
          author: source.author,
          organization: source.organization,
          notes: source.notes,
          floorPlan: {
            ...source.floorPlan,
            dataUrl: resolvedFloorplan.storedUrl,
          },
          globalOffset3D: source.globalOffset3D ? { ...source.globalOffset3D } : undefined,
          cameras: source.cameras.map((c) => ({ ...c })),
          walls: source.walls.map((w) => ({ ...w })),
          objects: source.objects.map((o) => ({ ...o })),
          updatedAt: new Date().toISOString(),
        },
        userId
      );
    } catch (err) {
      if (resolvedFloorplan.createdRelativeUrl) {
        FloorplanStorageAdapter.deleteByUrl(resolvedFloorplan.createdRelativeUrl);
      }
      throw err;
    }
  }

  public async deleteProject(id: string): Promise<boolean> {
    const owner = await this.projectRepo.findOwnerById(id);
    const deleted = await this.projectRepo.deleteById(id);
    if (deleted) {
      const prevRelative = FloorplanStorageAdapter.extractRelativeFloorplanPath(
        owner.floorPlanDataUrl
      );
      if (prevRelative) {
        await this.cleanupFloorplanIfUnreferenced(prevRelative);
      }
    }
    return deleted;
  }

  public async deleteProjectForUser(id: string, userId: bigint): Promise<boolean> {
    const owner = await this.projectRepo.findOwnerById(id);
    if (!owner.exists || owner.userId === null || owner.userId !== userId) {
      throw new ProjectAccessError(404, "Proyecto no encontrado.");
    }
    const prevRelative = FloorplanStorageAdapter.extractRelativeFloorplanPath(owner.floorPlanDataUrl);
    const deleted = await this.projectRepo.deleteById(id);
    if (deleted && prevRelative) {
      await this.cleanupFloorplanIfUnreferenced(prevRelative);
    }
    return deleted;
  }

  private async resolveAuthorName(rawAuthor: string | undefined, userId: bigint): Promise<string> {
    let resolvedAuthor = rawAuthor?.trim() || "";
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
        // Conservar author recibido en modo sin conexión
      }
    }
    return resolvedAuthor || "Ingeniería CCTV";
  }

  private async cleanupFloorplanIfUnreferenced(relativeFloorplanUrl: string): Promise<void> {
    try {
      const refs = await this.projectRepo.countByFloorPlanUrl(relativeFloorplanUrl);
      if (refs === 0) {
        FloorplanStorageAdapter.deleteByUrl(relativeFloorplanUrl);
      }
    } catch (err) {
      console.warn(
        `[ProjectService] No se pudo verificar referencias de ${relativeFloorplanUrl}:`,
        err
      );
    }
  }
}
