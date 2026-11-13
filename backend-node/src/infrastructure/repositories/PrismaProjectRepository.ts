/**
 * Capa de Infraestructura: Repositorio Prisma ORM para Proyectos CCTV.
 * Persistencia relacional 100% normalizada (Enfoque B) a través de projects,
 * project_cameras, project_walls y project_scene_objects.
 */
import { Prisma, PrismaClient } from "@prisma/client";
import {
  CctvProject,
  GlobalOffset3D,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  WallGeometryParams,
  WallShapeType,
} from "../../domain/entities/ProjectModel";
import { ProjectRepositoryPort } from "../../domain/observers/CatalogObserver";

const prisma = new PrismaClient();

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

  public async upsert(project: CctvProject): Promise<CctvProject> {
    const projectId = project.id;
    const serializedOffset = {
      x: Number.isFinite(project.globalOffset3D?.x) ? Number(project.globalOffset3D?.x) : 0,
      y: Number.isFinite(project.globalOffset3D?.y) ? Number(project.globalOffset3D?.y) : 0,
      z: Number.isFinite(project.globalOffset3D?.z) ? Number(project.globalOffset3D?.z) : 0,
    } as Prisma.InputJsonValue;

    await prisma.$transaction(async (tx) => {
      // 1. Upsert project header & floor plan metadata
      await tx.project.upsert({
        where: { id: projectId },
        update: {
          name: project.name,
          author: project.author,
          organization: project.organization,
          notes: project.notes,
          floorPlanName: project.floorPlan?.name ?? null,
          floorPlanDataUrl: project.floorPlan?.dataUrl ?? null,
          floorPlanWidthPx: project.floorPlan?.widthPx ?? 0,
          floorPlanHeightPx: project.floorPlan?.heightPx ?? 0,
          floorPlanScalePxPerMeter: project.floorPlan?.scalePxPerMeter ?? 50.0,
          globalOffset3D: serializedOffset,
        },
        create: {
          id: projectId,
          name: project.name,
          author: project.author,
          organization: project.organization,
          notes: project.notes,
          floorPlanName: project.floorPlan?.name ?? null,
          floorPlanDataUrl: project.floorPlan?.dataUrl ?? null,
          floorPlanWidthPx: project.floorPlan?.widthPx ?? 0,
          floorPlanHeightPx: project.floorPlan?.heightPx ?? 0,
          floorPlanScalePxPerMeter: project.floorPlan?.scalePxPerMeter ?? 50.0,
          globalOffset3D: serializedOffset,
        },
      });

      // 2. Refresh cameras relation
      await tx.projectCamera.deleteMany({ where: { projectId } });
      if (project.cameras && project.cameras.length > 0) {
        await tx.projectCamera.createMany({
          data: project.cameras.map((c) => ({
            id: c.id,
            projectId,
            catalogId: c.catalogId ?? null,
            name: c.name,
            brand: c.brand,
            model: c.model,
            xMeters: c.xMeters,
            yMeters: c.yMeters,
            mountHeightM: c.mountHeightM,
            panDeg: c.panDeg,
            tiltDeg: c.tiltDeg,
            focalLengthMm: c.focalLengthMm,
            lensSpec: c.lensSpec,
            sensorWidthMm: c.sensorWidthMm,
            sensorHeightMm: c.sensorHeightMm,
            megapixels: c.megapixels,
            maxReachM: c.maxReachM,
            colorHex: c.colorHex,
          })),
        });
      }

      // 3. Refresh walls relation
      await tx.projectWall.deleteMany({ where: { projectId } });
      if (project.walls && project.walls.length > 0) {
        await tx.projectWall.createMany({
          data: project.walls.map((w) => ({
            id: w.id,
            projectId,
            x1Meters: w.x1Meters,
            y1Meters: w.y1Meters,
            x2Meters: w.x2Meters,
            y2Meters: w.y2Meters,
            heightM: w.heightM,
            thicknessM: w.thicknessM,
            wallType: w.wallType,
            shapeType: w.shape_type ?? "line",
            geometry: w.geometry
              ? (w.geometry as Prisma.InputJsonValue)
              : undefined,
          })),
        });
      }

      // 4. Refresh objects relation
      await tx.projectSceneObject.deleteMany({ where: { projectId } });
      if (project.objects && project.objects.length > 0) {
        await tx.projectSceneObject.createMany({
          data: project.objects.map((o) => ({
            id: o.id,
            projectId,
            type: o.type,
            label: o.label,
            glbUrl: o.glbUrl,
            xMeters: o.xMeters,
            yMeters: o.yMeters,
            widthM: o.widthM,
            depthM: o.depthM,
            heightM: o.heightM,
            rotationDeg: o.rotationDeg,
            blocksVision: o.blocksVision,
          })),
        });
      }
    });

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
    const cameras: PlacedCamera[] = (record.cameras ?? []).map((c: any) => ({
      id: c.id,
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
      maxReachM: Number(c.maxReachM),
      colorHex: c.colorHex,
    }));

    const walls: PlacedWall[] = (record.walls ?? []).map((w: any) => ({
      id: w.id,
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
      id: o.id,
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
