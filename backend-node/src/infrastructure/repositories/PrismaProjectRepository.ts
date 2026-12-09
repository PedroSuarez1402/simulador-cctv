/**
 * Capa de Infraestructura: Repositorio Prisma ORM para Proyectos CCTV.
 * Persistencia relacional normalizada con bloqueo optimista (`version`),
 * semilla Multi-Tenant (`organization_id`) y consultas ligeras sin planos pesados.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../database/prismaClient";
import { CctvProject, ProjectSummary } from "../../domain/entities/ProjectModel";
import { ProjectVersionConflictError } from "../../domain/errors/ProjectErrors";
import { ProjectRepositoryPort } from "../../domain/observers/CatalogObserver";
import {
  buildCameraCreateInputs,
  buildObjectCreateInputs,
  buildWallCreateInputs,
  mapProjectRecordToDomain,
  mapProjectSummaryRecord,
  safeNum,
  safeStr,
} from "./ProjectRecordMapper";

export interface ProjectOwnershipRecord {
  exists: boolean;
  userId: bigint | null;
  version: number;
  floorPlanDataUrl: string | null;
}

export class PrismaProjectRepository implements ProjectRepositoryPort {
  public async findAll(): Promise<CctvProject[]> {
    const records = await prisma.project.findMany({
      include: { cameras: true, walls: true, objects: true },
      orderBy: { updatedAt: "desc" },
    });
    return records.map((p) => mapProjectRecordToDomain(p));
  }

  public async findSummariesByUser(userId: bigint): Promise<ProjectSummary[]> {
    const records = await prisma.project.findMany({
      where: { userId },
      select: {
        id: true,
        userId: true,
        organizationId: true,
        version: true,
        name: true,
        author: true,
        organization: true,
        floorPlanName: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { cameras: true, walls: true, objects: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });
    return records.map((r) => mapProjectSummaryRecord(r));
  }

  public async findOwnerById(id: string): Promise<ProjectOwnershipRecord> {
    const record = await prisma.project.findUnique({
      where: { id },
      select: { id: true, userId: true, version: true, floorPlanDataUrl: true },
    });
    if (!record) {
      return { exists: false, userId: null, version: 0, floorPlanDataUrl: null };
    }
    return {
      exists: true,
      userId: record.userId ?? null,
      version: Number(record.version ?? 1),
      floorPlanDataUrl: record.floorPlanDataUrl ?? null,
    };
  }

  public async countByFloorPlanUrl(floorPlanUrl: string): Promise<number> {
    return prisma.project.count({
      where: { floorPlanDataUrl: floorPlanUrl },
    });
  }

  public async findById(id: string): Promise<CctvProject | undefined> {
    const record = await prisma.project.findUnique({
      where: { id },
      include: { cameras: true, walls: true, objects: true },
    });
    return record ? mapProjectRecordToDomain(record) : undefined;
  }

  public async upsert(
    project: Omit<CctvProject, "version"> & { version?: number },
    ownerUserId?: bigint,
    expectedVersion?: number
  ): Promise<CctvProject> {
    const projectId = project.id;
    let resolvedUserId: bigint | null = ownerUserId ?? null;
    if (resolvedUserId === null && project.userId) {
      try {
        resolvedUserId = BigInt(project.userId);
      } catch {
        resolvedUserId = null;
      }
    }

    const serializedOffset = {
      x: Number.isFinite(project.globalOffset3D?.x) ? Number(project.globalOffset3D?.x) : 0,
      y: Number.isFinite(project.globalOffset3D?.y) ? Number(project.globalOffset3D?.y) : 0,
      z: Number.isFinite(project.globalOffset3D?.z) ? Number(project.globalOffset3D?.z) : 0,
    } as Prisma.InputJsonValue;

    const hasOrganizationId = project.organizationId !== undefined;
    const resolvedOrganizationId =
      typeof project.organizationId === "string" && project.organizationId.trim().length > 0
        ? safeStr(project.organizationId, 64)
        : null;

    const existingHeader = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    const isExistingProject = Boolean(existingHeader);

    const runUpsertTransaction = () =>
      prisma.$transaction(
        async (tx) => {
          const projectName = safeStr(project.name, 150, "Nuevo Proyecto CCTV");
          const author = project.author ? safeStr(project.author, 120) : null;
          const organization = project.organization ? safeStr(project.organization, 150) : null;
          const notes = typeof project.notes === "string" ? project.notes : null;
          const floorPlanName = project.floorPlan?.name
            ? safeStr(project.floorPlan.name, 255)
            : null;
          const floorPlanDataUrl =
            typeof project.floorPlan?.dataUrl === "string" &&
            project.floorPlan.dataUrl.length > 0
              ? project.floorPlan.dataUrl
              : null;
          const floorPlanWidthPx = Math.max(0, Math.round(safeNum(project.floorPlan?.widthPx, 0)));
          const floorPlanHeightPx = Math.max(0, Math.round(safeNum(project.floorPlan?.heightPx, 0)));
          const floorPlanScalePxPerMeter = Math.max(
            1,
            safeNum(project.floorPlan?.scalePxPerMeter, 50.0)
          );

          const commonHeaderData = {
            name: projectName,
            author,
            organization,
            notes,
            floorPlanName,
            floorPlanDataUrl,
            floorPlanWidthPx,
            floorPlanHeightPx,
            floorPlanScalePxPerMeter,
            globalOffset3D: serializedOffset,
          };

          if (!isExistingProject) {
            await tx.project.create({
              data: {
                id: projectId,
                userId: resolvedUserId,
                organizationId: resolvedOrganizationId,
                version: 1,
                ...commonHeaderData,
              },
            });
          } else if (expectedVersion !== undefined) {
            const updated = await tx.project.updateMany({
              where: { id: projectId, version: expectedVersion },
              data: {
                ...(resolvedUserId !== null ? { userId: resolvedUserId } : {}),
                ...(hasOrganizationId ? { organizationId: resolvedOrganizationId } : {}),
                ...commonHeaderData,
                version: { increment: 1 },
                updatedAt: new Date(),
              },
            });
            if (updated.count === 0) {
              const latest = await tx.project.findUnique({
                where: { id: projectId },
                select: { version: true },
              });
              throw new ProjectVersionConflictError(
                Number(latest?.version ?? expectedVersion),
                expectedVersion
              );
            }
          } else {
            await tx.project.update({
              where: { id: projectId },
              data: {
                ...(resolvedUserId !== null ? { userId: resolvedUserId } : {}),
                ...(hasOrganizationId ? { organizationId: resolvedOrganizationId } : {}),
                ...commonHeaderData,
                version: { increment: 1 },
              },
            });
          }

          if (isExistingProject) {
            await tx.projectCamera.deleteMany({ where: { projectId } });
          }
          if (project.cameras && project.cameras.length > 0) {
            await tx.projectCamera.createMany({
              data: buildCameraCreateInputs(projectId, project.cameras),
            });
          }

          if (isExistingProject) {
            await tx.projectWall.deleteMany({ where: { projectId } });
          }
          if (project.walls && project.walls.length > 0) {
            await tx.projectWall.createMany({
              data: buildWallCreateInputs(projectId, project.walls),
            });
          }

          if (isExistingProject) {
            await tx.projectSceneObject.deleteMany({ where: { projectId } });
          }
          if (project.objects && project.objects.length > 0) {
            await tx.projectSceneObject.createMany({
              data: buildObjectCreateInputs(projectId, project.objects),
            });
          }
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 15000,
          timeout: 20000,
        }
      );

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await runUpsertTransaction();
        break;
      } catch (err) {
        if (err instanceof ProjectVersionConflictError) {
          throw err;
        }
        const prismaCode =
          typeof err === "object" && err !== null && "code" in err
            ? String((err as { code?: unknown }).code)
            : "";
        if (prismaCode === "P2034" && attempt < 3) {
          await new Promise((r) => setTimeout(r, 25 * attempt + Math.random() * 25));
          continue;
        }
        throw err;
      }
    }

    const refreshed = await this.findById(projectId);
    if (!refreshed) {
      throw new Error(`Error al recuperar proyecto guardado con ID ${projectId}`);
    }
    return refreshed;
  }

  public async deleteById(id: string): Promise<boolean> {
    try {
      await prisma.project.delete({ where: { id } });
      return true;
    } catch {
      return false;
    }
  }

  public async saveAll(projects: CctvProject[]): Promise<void> {
    for (const p of projects) {
      await this.upsert(p);
    }
  }
}
