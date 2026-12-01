/**
 * Capa de Infraestructura: Repositorio Prisma ORM para el Catálogo Global de Cámaras.
 * Soporta parámetros técnicos IEC 62676-4 completos, datos oficiales de datasheet y auditoría.
 */
import { PrismaClient } from "@prisma/client";
import {
  CameraCatalogItem,
  CameraCategoryType,
  CameraLensType,
  LprProcessingMode,
  getResolutionPixelsFromMp,
  inferLensTypeFromSpec,
  parseLensSpecification,
} from "../../domain/entities/CameraCatalogItem";

const prisma = new PrismaClient();

export interface CatalogAuditActor {
  userId?: bigint | null;
  userName?: string | null;
}

export class PrismaCatalogRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private mapRowToDomain(r: any): CameraCatalogItem {
    const parsedLens = parseLensSpecification(r.lensSpec);
    const mp = Number(r.megapixels);
    const px = getResolutionPixelsFromMp(mp, r.resolutionWidthPx, r.resolutionHeightPx);
    const category = (r.category || "dome") as CameraCategoryType;

    return {
      id: r.id,
      brand: r.brand,
      model: r.model,
      partNumber: r.partNumber ?? null,
      category,
      megapixels: mp,
      resolutionWidthPx: px.horizontalPixels,
      resolutionHeightPx: px.verticalPixels,
      lensType: inferLensTypeFromSpec(r.lensSpec, category, r.lensType as CameraLensType),
      lensSpec: r.lensSpec,
      minFocalMm: r.minFocalMm ? Number(r.minFocalMm) : parsedLens.minFocalMm,
      maxFocalMm: r.maxFocalMm ? Number(r.maxFocalMm) : parsedLens.maxFocalMm,
      defaultFocalMm: Number(r.defaultFocalMm) || parsedLens.defaultFocalMm,
      officialHfovDeg:
        r.officialHfovDeg !== null && r.officialHfovDeg !== undefined
          ? Number(r.officialHfovDeg)
          : null,
      officialVfovDeg:
        r.officialVfovDeg !== null && r.officialVfovDeg !== undefined
          ? Number(r.officialVfovDeg)
          : null,
      sensorFormatLabel: r.sensorFormatLabel,
      sensorWidthMm: Number(r.sensorWidthMm),
      sensorHeightMm: Number(r.sensorHeightMm),
      irRangeM: r.irRangeM !== null && r.irRangeM !== undefined ? Number(r.irRangeM) : 30.0,
      defaultReachM: Number(r.defaultReachM),
      wdrDb: r.wdrDb !== null && r.wdrDb !== undefined ? Number(r.wdrDb) : null,
      maxFps: r.maxFps !== null && r.maxFps !== undefined ? Number(r.maxFps) : null,
      minShutterDenominator:
        r.minShutterDenominator !== null && r.minShutterDenominator !== undefined
          ? Number(r.minShutterDenominator)
          : null,
      supportsHlc:
        r.supportsHlc !== null && r.supportsHlc !== undefined ? Boolean(r.supportsHlc) : null,
      supportsSmartIr:
        r.supportsSmartIr !== null && r.supportsSmartIr !== undefined
          ? Boolean(r.supportsSmartIr)
          : null,
      lprProcessingMode: (r.lprProcessingMode ?? null) as LprProcessingMode | null,
      ipRating: r.ipRating ?? null,
      ikRating: r.ikRating ?? null,
      powerSpec: r.powerSpec ?? null,
      createdByUserId:
        r.createdByUserId !== null && r.createdByUserId !== undefined
          ? String(r.createdByUserId)
          : null,
      createdByName: r.createdByName ?? null,
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  public async findAll(): Promise<CameraCatalogItem[]> {
    const rows = await prisma.cameraCatalog.findMany({
      orderBy: [{ brand: "asc" }, { model: "asc" }],
    });

    return rows.map((r) => this.mapRowToDomain(r));
  }

  public async findById(id: string): Promise<CameraCatalogItem | undefined> {
    const r = await prisma.cameraCatalog.findUnique({
      where: { id },
    });
    if (!r) return undefined;
    return this.mapRowToDomain(r);
  }

  public async upsert(
    item: CameraCatalogItem,
    actor?: CatalogAuditActor
  ): Promise<CameraCatalogItem> {
    const parsedLens = parseLensSpecification(item.lensSpec);
    const defaultFocal = item.defaultFocalMm || parsedLens.defaultFocalMm;
    const minFocal = item.minFocalMm || parsedLens.minFocalMm;
    const maxFocal = item.maxFocalMm || parsedLens.maxFocalMm;
    const px = getResolutionPixelsFromMp(
      item.megapixels,
      item.resolutionWidthPx,
      item.resolutionHeightPx
    );
    const lensType = inferLensTypeFromSpec(item.lensSpec, item.category, item.lensType);

    const commonData = {
      brand: item.brand.trim().slice(0, 80),
      model: item.model.trim().slice(0, 120),
      partNumber: item.partNumber ? item.partNumber.trim().slice(0, 80) : null,
      category: item.category,
      megapixels: item.megapixels,
      resolutionWidthPx: px.horizontalPixels,
      resolutionHeightPx: px.verticalPixels,
      lensType,
      lensSpec: item.lensSpec.trim().slice(0, 60),
      minFocalMm: minFocal,
      maxFocalMm: maxFocal,
      defaultFocalMm: defaultFocal,
      officialHfovDeg:
        typeof item.officialHfovDeg === "number" && item.officialHfovDeg > 0
          ? item.officialHfovDeg
          : null,
      officialVfovDeg:
        typeof item.officialVfovDeg === "number" && item.officialVfovDeg > 0
          ? item.officialVfovDeg
          : null,
      sensorFormatLabel: item.sensorFormatLabel.trim().slice(0, 30),
      sensorWidthMm: item.sensorWidthMm,
      sensorHeightMm: item.sensorHeightMm,
      irRangeM: item.irRangeM > 0 ? item.irRangeM : 30.0,
      defaultReachM: item.defaultReachM,
      wdrDb: typeof item.wdrDb === "number" && item.wdrDb > 0 ? Math.round(item.wdrDb) : null,
      maxFps: typeof item.maxFps === "number" && item.maxFps > 0 ? Math.round(item.maxFps) : null,
      minShutterDenominator:
        typeof item.minShutterDenominator === "number" && item.minShutterDenominator > 0
          ? Math.round(item.minShutterDenominator)
          : null,
      supportsHlc:
        typeof item.supportsHlc === "boolean" ? item.supportsHlc : null,
      supportsSmartIr:
        typeof item.supportsSmartIr === "boolean" ? item.supportsSmartIr : null,
      lprProcessingMode: item.lprProcessingMode ? item.lprProcessingMode.slice(0, 24) : null,
      ipRating: item.ipRating ? item.ipRating.trim().slice(0, 20) : null,
      ikRating: item.ikRating ? item.ikRating.trim().slice(0, 20) : null,
      powerSpec: item.powerSpec ? item.powerSpec.trim().slice(0, 120) : null,
      ...(actor?.userId !== undefined ? { createdByUserId: actor.userId } : {}),
      ...(actor?.userName !== undefined
        ? { createdByName: actor.userName ? actor.userName.slice(0, 150) : null }
        : {}),
    };

    const row = await prisma.cameraCatalog.upsert({
      where: { id: item.id },
      update: commonData,
      create: {
        id: item.id,
        ...commonData,
      },
    });

    return this.mapRowToDomain(row);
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
