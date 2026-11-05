/**
 * Capa de Infraestructura: Repositorio Prisma ORM para el Catálogo de Cámaras.
 * Reemplaza el archivo JSON local con persistencia en MySQL.
 */
import { PrismaClient } from "@prisma/client";
import {
  CameraCatalogItem,
  parseLensSpecification,
} from "../../domain/entities/CameraCatalogItem";

const prisma = new PrismaClient();

export class PrismaCatalogRepository {
  public async findAll(): Promise<CameraCatalogItem[]> {
    const rows = await prisma.cameraCatalog.findMany({
      orderBy: { updatedAt: "desc" },
    });

    return rows.map((r) => ({
      id: r.id,
      brand: r.brand,
      model: r.model,
      category: r.category as CameraCatalogItem["category"],
      megapixels: Number(r.megapixels),
      lensSpec: r.lensSpec,
      defaultFocalMm: Number(r.defaultFocalMm),
      sensorFormatLabel: r.sensorFormatLabel,
      sensorWidthMm: Number(r.sensorWidthMm),
      sensorHeightMm: Number(r.sensorHeightMm),
      defaultReachM: Number(r.defaultReachM),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  public async findById(id: string): Promise<CameraCatalogItem | undefined> {
    const r = await prisma.cameraCatalog.findUnique({
      where: { id },
    });
    if (!r) return undefined;

    return {
      id: r.id,
      brand: r.brand,
      model: r.model,
      category: r.category as CameraCatalogItem["category"],
      megapixels: Number(r.megapixels),
      lensSpec: r.lensSpec,
      defaultFocalMm: Number(r.defaultFocalMm),
      sensorFormatLabel: r.sensorFormatLabel,
      sensorWidthMm: Number(r.sensorWidthMm),
      sensorHeightMm: Number(r.sensorHeightMm),
      defaultReachM: Number(r.defaultReachM),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  public async upsert(item: CameraCatalogItem): Promise<CameraCatalogItem> {
    const parsedLens = parseLensSpecification(item.lensSpec);
    const defaultFocal = item.defaultFocalMm || parsedLens.defaultFocalMm;

    const row = await prisma.cameraCatalog.upsert({
      where: { id: item.id },
      update: {
        brand: item.brand,
        model: item.model,
        category: item.category,
        megapixels: item.megapixels,
        lensSpec: item.lensSpec,
        defaultFocalMm: defaultFocal,
        sensorFormatLabel: item.sensorFormatLabel,
        sensorWidthMm: item.sensorWidthMm,
        sensorHeightMm: item.sensorHeightMm,
        defaultReachM: item.defaultReachM,
      },
      create: {
        id: item.id,
        brand: item.brand,
        model: item.model,
        category: item.category,
        megapixels: item.megapixels,
        lensSpec: item.lensSpec,
        defaultFocalMm: defaultFocal,
        sensorFormatLabel: item.sensorFormatLabel,
        sensorWidthMm: item.sensorWidthMm,
        sensorHeightMm: item.sensorHeightMm,
        defaultReachM: item.defaultReachM,
      },
    });

    return {
      id: row.id,
      brand: row.brand,
      model: row.model,
      category: row.category as CameraCatalogItem["category"],
      megapixels: Number(row.megapixels),
      lensSpec: row.lensSpec,
      defaultFocalMm: Number(row.defaultFocalMm),
      sensorFormatLabel: row.sensorFormatLabel,
      sensorWidthMm: Number(row.sensorWidthMm),
      sensorHeightMm: Number(row.sensorHeightMm),
      defaultReachM: Number(row.defaultReachM),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  public async deleteById(id: string): Promise<boolean> {
    try {
      await prisma.cameraCatalog.delete({
        where: { id },
      });
      return true;
    } catch {
      return false;
    }
  }
}
