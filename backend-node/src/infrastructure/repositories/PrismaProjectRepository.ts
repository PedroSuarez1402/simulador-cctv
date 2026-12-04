/**
 * Capa de Infraestructura: Repositorio Prisma ORM para Proyectos CCTV.
 * Persistencia relacional 100% normalizada (Enfoque B) a través de projects,
 * project_cameras, project_walls y project_scene_objects.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../database/prismaClient";
import {
  CctvProject,
  GlobalOffset3D,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSummary,
  WallGeometryParams,
  WallShapeType,
} from "../../domain/entities/ProjectModel";
import { ProjectRepositoryPort } from "../../domain/observers/CatalogObserver";

function safeNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function safeStr(value: unknown, maxLen: number, fallback = ""): string {
  const str = typeof value === "string" ? value.trim() : "";
  const effective = str.length > 0 ? str : fallback;
  return effective.slice(0, maxLen);
}

/**
 * Prefija el ID de una entidad hija (cámara, muro u objeto 3D) con el ID del proyecto
 * para garantizar unicidad global en las llaves primarias de MySQL entre proyectos distintos.
 */
function toScopedChildId(projectId: string, entityId: string, index: number): string {
  const cleanEntityId = (entityId || `item-${index}`).trim();
  const prefix = `${projectId}:`;
  const scoped = cleanEntityId.startsWith(prefix)
    ? cleanEntityId
    : `${prefix}${cleanEntityId}`;
  return scoped.slice(0, 64);
}

/**
 * Restaura el ID de dominio original removiendo el prefijo de alcance del proyecto.
 */
function fromScopedChildId(projectId: string, dbId: string): string {
  const prefix = `${projectId}:`;
  return dbId.startsWith(prefix) ? dbId.slice(prefix.length) : dbId;
}

export class PrismaProjectRepository implements ProjectRepositoryPort {
  public async findAll(): Promise<CctvProject[]> {
    const records = await prisma.project.findMany({
      include: {
        cameras: true,
        walls: true,
        objects: true,
      },
      orderBy: { updatedAt: "desc" },
    });

    return records.map((p) => this.mapToDomain(p));
  }

  public async findSummariesByUser(userId: bigint): Promise<ProjectSummary[]> {
    const records = await prisma.project.findMany({
      where: { userId },
      select: {
        id: true,
        userId: true,
        name: true,
        author: true,
        organization: true,
        floorPlanName: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            cameras: true,
            walls: true,
            objects: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return records.map((r) => ({
      id: r.id,
      userId: r.userId !== null && r.userId !== undefined ? String(r.userId) : null,
      name: r.name,
      author: r.author ?? "",
      organization: r.organization ?? "",
      floorPlanName: r.floorPlanName ?? "",
      cameraCount: r._count.cameras,
      wallCount: r._count.walls,
      objectCount: r._count.objects,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  public async findOwnerById(
    id: string
  ): Promise<{ exists: boolean; userId: bigint | null }> {
    const record = await prisma.project.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });

    if (!record) {
      return { exists: false, userId: null };
    }
    return { exists: true, userId: record.userId ?? null };
  }

  public async findById(id: string): Promise<CctvProject | undefined> {
    const record = await prisma.project.findUnique({
      where: { id },
      include: {
        cameras: true,
        walls: true,
        objects: true,
      },
    });

    if (!record) return undefined;
    return this.mapToDomain(record);
  }

  public async upsert(project: CctvProject, ownerUserId?: bigint): Promise<CctvProject> {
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
          const organization = project.organization
            ? safeStr(project.organization, 150)
            : null;
          const notes = typeof project.notes === "string" ? project.notes : null;
          const floorPlanName = project.floorPlan?.name
            ? safeStr(project.floorPlan.name, 255)
            : null;
          const floorPlanDataUrl =
            typeof project.floorPlan?.dataUrl === "string" &&
            project.floorPlan.dataUrl.length > 0
              ? project.floorPlan.dataUrl
              : null;
          const floorPlanWidthPx = Math.max(
            0,
            Math.round(safeNum(project.floorPlan?.widthPx, 0))
          );
          const floorPlanHeightPx = Math.max(
            0,
            Math.round(safeNum(project.floorPlan?.heightPx, 0))
          );
          const floorPlanScalePxPerMeter = Math.max(
            1,
            safeNum(project.floorPlan?.scalePxPerMeter, 50.0)
          );

          // 1. Upsert project header & floor plan metadata
          await tx.project.upsert({
            where: { id: projectId },
            update: {
              ...(resolvedUserId !== null ? { userId: resolvedUserId } : {}),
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
            },
            create: {
              id: projectId,
              userId: resolvedUserId,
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
            },
          });

          // 2. Refresh cameras relation (solo limpiar si el proyecto ya existía)
          if (isExistingProject) {
            await tx.projectCamera.deleteMany({ where: { projectId } });
          }
          if (project.cameras && project.cameras.length > 0) {
        await tx.projectCamera.createMany({
          data: project.cameras.map((c, idx) => ({
            id: toScopedChildId(projectId, c.id, idx),
            projectId,
            catalogId: c.catalogId ? safeStr(c.catalogId, 64) : null,
            name: safeStr(c.name, 100, `CAM-${idx + 1}`),
            brand: safeStr(c.brand, 80, "Genérica"),
            model: safeStr(c.model, 120, "Modelo"),
            xMeters: safeNum(c.xMeters, 0),
            yMeters: safeNum(c.yMeters, 0),
            mountHeightM: safeNum(c.mountHeightM, 3.0),
            panDeg: safeNum(c.panDeg, 0),
            tiltDeg: safeNum(c.tiltDeg, 15.0),
            focalLengthMm: safeNum(c.focalLengthMm, 2.8),
            lensSpec: safeStr(c.lensSpec, 60, "2.8"),
            sensorWidthMm: safeNum(c.sensorWidthMm, 5.12),
            sensorHeightMm: safeNum(c.sensorHeightMm, 2.88),
            megapixels: safeNum(c.megapixels, 2.0),
            resolutionWidthPx:
              typeof c.resolutionWidthPx === "number" && c.resolutionWidthPx >= 320
                ? Math.round(c.resolutionWidthPx)
                : null,
            resolutionHeightPx:
              typeof c.resolutionHeightPx === "number" && c.resolutionHeightPx >= 240
                ? Math.round(c.resolutionHeightPx)
                : null,
            officialHfovDeg:
              typeof c.officialHfovDeg === "number" && c.officialHfovDeg > 0
                ? c.officialHfovDeg
                : null,
            officialVfovDeg:
              typeof c.officialVfovDeg === "number" && c.officialVfovDeg > 0
                ? c.officialVfovDeg
                : null,
            irRangeM:
              typeof c.irRangeM === "number" && c.irRangeM > 0 ? c.irRangeM : null,
            maxReachM: safeNum(c.maxReachM, 25.0),
            colorHex: safeStr(c.colorHex, 10, "#0ea5e9"),
            lprEnabled: Boolean(c.lprEnabled),
            lprPlateStandard: c.lprPlateStandard ? safeStr(c.lprPlateStandard, 30) : null,
            lprCustomPlateWidthMm:
              typeof c.lprCustomPlateWidthMm === "number" && c.lprCustomPlateWidthMm > 0
                ? c.lprCustomPlateWidthMm
                : null,
            lprCustomPlateHeightMm:
              typeof c.lprCustomPlateHeightMm === "number" && c.lprCustomPlateHeightMm > 0
                ? c.lprCustomPlateHeightMm
                : null,
            lprPlateHeightM:
              typeof c.lprPlateHeightM === "number" && c.lprPlateHeightM > 0
                ? c.lprPlateHeightM
                : null,
            lprSpeedScenario: c.lprSpeedScenario
              ? safeStr(c.lprSpeedScenario, 30)
              : null,
            lprDesignSpeedKmh:
              typeof c.lprDesignSpeedKmh === "number" && c.lprDesignSpeedKmh > 0
                ? c.lprDesignSpeedKmh
                : null,
            lprLightingCondition: c.lprLightingCondition
              ? safeStr(c.lprLightingCondition, 20)
              : null,
            maxFps:
              typeof c.maxFps === "number" && c.maxFps > 0
                ? Math.round(c.maxFps)
                : null,
            minShutterDenominator:
              typeof c.minShutterDenominator === "number" && c.minShutterDenominator > 0
                ? Math.round(c.minShutterDenominator)
                : null,
            supportsHlc: typeof c.supportsHlc === "boolean" ? c.supportsHlc : null,
            supportsSmartIr:
              typeof c.supportsSmartIr === "boolean" ? c.supportsSmartIr : null,
            lprProcessingMode: c.lprProcessingMode
              ? safeStr(c.lprProcessingMode, 24)
              : null,
          })),
        });
      }

      // 3. Refresh walls relation
      if (isExistingProject) {
        await tx.projectWall.deleteMany({ where: { projectId } });
      }
      if (project.walls && project.walls.length > 0) {
        await tx.projectWall.createMany({
          data: project.walls.map((w, idx) => ({
            id: toScopedChildId(projectId, w.id, idx),
            projectId,
            x1Meters: safeNum(w.x1Meters, 0),
            y1Meters: safeNum(w.y1Meters, 0),
            x2Meters: safeNum(w.x2Meters, 0),
            y2Meters: safeNum(w.y2Meters, 0),
            heightM: safeNum(w.heightM, 3.0),
            thicknessM: safeNum(w.thicknessM, 0.2),
            wallType: safeStr(w.wallType, 20, "muro"),
            shapeType: safeStr(w.shape_type, 20, "line"),
            geometry: w.geometry
              ? (w.geometry as Prisma.InputJsonValue)
              : Prisma.DbNull,
          })),
        });
      }

      // 4. Refresh objects relation
      if (isExistingProject) {
        await tx.projectSceneObject.deleteMany({ where: { projectId } });
      }
      if (project.objects && project.objects.length > 0) {
        await tx.projectSceneObject.createMany({
          data: project.objects.map((o, idx) => ({
            id: toScopedChildId(projectId, o.id, idx),
            projectId,
            type: safeStr(o.type, 50, "custom_glb"),
            label: safeStr(o.label, 100, `Objeto-${idx + 1}`),
            glbUrl:
              typeof o.glbUrl === "string" && o.glbUrl.trim().length > 0
                ? o.glbUrl.trim()
                : "/models/person.glb",
            xMeters: safeNum(o.xMeters, 0),
            yMeters: safeNum(o.yMeters, 0),
            widthM: safeNum(o.widthM, 1.0),
            depthM: safeNum(o.depthM, 1.0),
            heightM: safeNum(o.heightM, 1.8),
            rotationDeg: safeNum(o.rotationDeg, 0),
            blocksVision: Boolean(o.blocksVision),
          })),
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
      await prisma.project.delete({
        where: { id },
      });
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

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private mapToDomain(record: any): CctvProject {
    const projectId = String(record.id);
    const cameras: PlacedCamera[] = (record.cameras ?? []).map((c: any) => ({
      id: fromScopedChildId(projectId, String(c.id)),
      catalogId: c.catalogId ?? null,
      name: c.name,
      brand: c.brand,
      model: c.model,
      xMeters: Number(c.xMeters),
      yMeters: Number(c.yMeters),
      mountHeightM: Number(c.mountHeightM),
      panDeg: Number(c.panDeg),
      tiltDeg: Number(c.tiltDeg),
      focalLengthMm: Number(c.focalLengthMm),
      lensSpec: c.lensSpec,
      sensorWidthMm: Number(c.sensorWidthMm),
      sensorHeightMm: Number(c.sensorHeightMm),
      megapixels: Number(c.megapixels),
      resolutionWidthPx:
        c.resolutionWidthPx !== null && c.resolutionWidthPx !== undefined
          ? Number(c.resolutionWidthPx)
          : null,
      resolutionHeightPx:
        c.resolutionHeightPx !== null && c.resolutionHeightPx !== undefined
          ? Number(c.resolutionHeightPx)
          : null,
      officialHfovDeg:
        c.officialHfovDeg !== null && c.officialHfovDeg !== undefined
          ? Number(c.officialHfovDeg)
          : null,
      officialVfovDeg:
        c.officialVfovDeg !== null && c.officialVfovDeg !== undefined
          ? Number(c.officialVfovDeg)
          : null,
      irRangeM:
        c.irRangeM !== null && c.irRangeM !== undefined ? Number(c.irRangeM) : null,
      maxReachM: Number(c.maxReachM),
      colorHex: c.colorHex,
      lprEnabled: Boolean(c.lprEnabled),
      lprPlateStandard: c.lprPlateStandard ?? null,
      lprCustomPlateWidthMm:
        c.lprCustomPlateWidthMm !== null && c.lprCustomPlateWidthMm !== undefined
          ? Number(c.lprCustomPlateWidthMm)
          : null,
      lprCustomPlateHeightMm:
        c.lprCustomPlateHeightMm !== null && c.lprCustomPlateHeightMm !== undefined
          ? Number(c.lprCustomPlateHeightMm)
          : null,
      lprPlateHeightM:
        c.lprPlateHeightM !== null && c.lprPlateHeightM !== undefined
          ? Number(c.lprPlateHeightM)
          : null,
      lprSpeedScenario: c.lprSpeedScenario ?? null,
      lprDesignSpeedKmh:
        c.lprDesignSpeedKmh !== null && c.lprDesignSpeedKmh !== undefined
          ? Number(c.lprDesignSpeedKmh)
          : null,
      lprLightingCondition: c.lprLightingCondition ?? null,
      maxFps:
        c.maxFps !== null && c.maxFps !== undefined ? Number(c.maxFps) : null,
      minShutterDenominator:
        c.minShutterDenominator !== null && c.minShutterDenominator !== undefined
          ? Number(c.minShutterDenominator)
          : null,
      supportsHlc:
        c.supportsHlc !== null && c.supportsHlc !== undefined
          ? Boolean(c.supportsHlc)
          : null,
      supportsSmartIr:
        c.supportsSmartIr !== null && c.supportsSmartIr !== undefined
          ? Boolean(c.supportsSmartIr)
          : null,
      lprProcessingMode: c.lprProcessingMode ?? null,
    }));

    const walls: PlacedWall[] = (record.walls ?? []).map((w: any) => ({
      id: fromScopedChildId(projectId, String(w.id)),
      x1Meters: Number(w.x1Meters),
      y1Meters: Number(w.y1Meters),
      x2Meters: Number(w.x2Meters),
      y2Meters: Number(w.y2Meters),
      heightM: Number(w.heightM),
      thicknessM: Number(w.thicknessM),
      wallType: w.wallType as "muro" | "vidrio",
      shape_type: (w.shapeType as WallShapeType) || "line",
      geometry: (w.geometry as WallGeometryParams | null) ?? undefined,
    }));

    const objects: PlacedSceneObject[] = (record.objects ?? []).map((o: any) => ({
      id: fromScopedChildId(projectId, String(o.id)),
      type: o.type as PlacedSceneObject["type"],
      label: o.label,
      glbUrl: o.glbUrl,
      xMeters: Number(o.xMeters),
      yMeters: Number(o.yMeters),
      widthM: Number(o.widthM),
      depthM: Number(o.depthM),
      heightM: Number(o.heightM),
      rotationDeg: Number(o.rotationDeg),
      blocksVision: Boolean(o.blocksVision),
    }));

    const rawOffset = record.globalOffset3D as Partial<GlobalOffset3D> | null | undefined;
    const globalOffset3D: GlobalOffset3D = {
      x: typeof rawOffset?.x === "number" && Number.isFinite(rawOffset.x) ? rawOffset.x : 0,
      y: typeof rawOffset?.y === "number" && Number.isFinite(rawOffset.y) ? rawOffset.y : 0,
      z: typeof rawOffset?.z === "number" && Number.isFinite(rawOffset.z) ? rawOffset.z : 0,
    };

    return {
      id: record.id,
      userId:
        record.userId !== null && record.userId !== undefined
          ? String(record.userId)
          : null,
      name: record.name,
      author: record.author ?? "",
      organization: record.organization ?? "",
      notes: record.notes ?? "",
      floorPlan: {
        name: record.floorPlanName ?? "Plano Base",
        dataUrl: record.floorPlanDataUrl ?? null,
        widthPx: record.floorPlanWidthPx ?? 0,
        heightPx: record.floorPlanHeightPx ?? 0,
        scalePxPerMeter: Number(record.floorPlanScalePxPerMeter ?? 50.0),
      },
      globalOffset3D,
      cameras,
      walls,
      objects,
      updatedAt: record.updatedAt ? record.updatedAt.toISOString() : new Date().toISOString(),
    };
  }
}
