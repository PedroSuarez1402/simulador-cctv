/**
 * Capa de Infraestructura: Repositorio Prisma ORM para el Catálogo Global de Objetos 3D (.glb).
 * Gestiona modelos 3D compartidos para oclusión y objetivos en escenas 2D/3D.
 */
import { PrismaClient } from "@prisma/client";
import {
  SceneObjectCatalogItem,
  SceneObjectCategory,
} from "../../domain/entities/SceneObjectCatalogItem";
import { CatalogAuditActor } from "./PrismaCatalogRepository";

const prisma = new PrismaClient();

export class PrismaSceneObjectCatalogRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private mapRowToDomain(r: any): SceneObjectCatalogItem {
    return {
      id: r.id,
      name: r.name,
      category: (r.category || "mobiliario") as SceneObjectCategory,
      typeKey: r.typeKey || "custom_glb",
      glbUrl: r.glbUrl,
      thumbnailUrl: r.thumbnailUrl ?? null,
      widthM: Number(r.widthM),
      depthM: Number(r.depthM),
      heightM: Number(r.heightM),
      blocksVision: Boolean(r.blocksVision),
      accentHex: r.accentHex || "#10b981",
      isBuiltIn: Boolean(r.isBuiltIn),
      createdByUserId:
        r.createdByUserId !== null && r.createdByUserId !== undefined
          ? String(r.createdByUserId)
          : null,
      createdByName: r.createdByName ?? null,
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  public async findAll(): Promise<SceneObjectCatalogItem[]> {
    const rows = await prisma.sceneObjectCatalog.findMany({
      orderBy: [{ isBuiltIn: "desc" }, { name: "asc" }],
    });
    return rows.map((r) => this.mapRowToDomain(r));
  }

  public async findById(id: string): Promise<SceneObjectCatalogItem | undefined> {
    const r = await prisma.sceneObjectCatalog.findUnique({
      where: { id },
    });
    if (!r) return undefined;
    return this.mapRowToDomain(r);
  }

  public async upsert(
    item: Omit<SceneObjectCatalogItem, "updatedAt"> & { updatedAt?: string },
    actor?: CatalogAuditActor
  ): Promise<SceneObjectCatalogItem> {
    const data = {
      name: item.name.trim().slice(0, 120),
      category: item.category || "mobiliario",
      typeKey: (item.typeKey || "custom_glb").trim().slice(0, 50),
      glbUrl: item.glbUrl || "/models/person.glb",
      ...(item.thumbnailUrl !== undefined
        ? {
            thumbnailUrl: item.thumbnailUrl
              ? item.thumbnailUrl.trim().slice(0, 500)
              : null,
          }
        : {}),
      widthM: Math.max(0.05, Number(item.widthM) || 1.0),
      depthM: Math.max(0.05, Number(item.depthM) || 1.0),
      heightM: Math.max(0.05, Number(item.heightM) || 1.8),
      blocksVision: Boolean(item.blocksVision),
      accentHex: (item.accentHex || "#10b981").trim().slice(0, 16),
      isBuiltIn: Boolean(item.isBuiltIn),
      ...(actor?.userId !== undefined ? { createdByUserId: actor.userId } : {}),
      ...(actor?.userName !== undefined
        ? { createdByName: actor.userName ? actor.userName.slice(0, 150) : null }
        : {}),
    };

    const row = await prisma.sceneObjectCatalog.upsert({
      where: { id: item.id },
      update: data,
      create: {
        id: item.id,
        ...data,
      },
    });

    return this.mapRowToDomain(row);
  }

  public async updateThumbnailUrl(
    id: string,
    thumbnailUrl: string | null
  ): Promise<SceneObjectCatalogItem | undefined> {
    try {
      const row = await prisma.sceneObjectCatalog.update({
        where: { id },
        data: {
          thumbnailUrl: thumbnailUrl ? thumbnailUrl.trim().slice(0, 500) : null,
        },
      });
      return this.mapRowToDomain(row);
    } catch {
      return undefined;
    }
  }

  public async deleteById(id: string): Promise<boolean> {
    try {
      await prisma.sceneObjectCatalog.delete({
        where: { id },
      });
      return true;
    } catch {
      return false;
    }
  }
}
