/**
 * Capa de Infraestructura: Mapeador puro entre registros Prisma y entidades de dominio CctvProject.
 * Extraído para mantener SRP y tamaño acotado en PrismaProjectRepository.
 */
import { Prisma } from "@prisma/client";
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

export function safeNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function safeStr(value: unknown, maxLen: number, fallback = ""): string {
  const str = typeof value === "string" ? value.trim() : "";
  const effective = str.length > 0 ? str : fallback;
  return effective.slice(0, maxLen);
}

function optPositiveNum(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function optPositiveInt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null;
}

export function toScopedChildId(projectId: string, entityId: string, index: number): string {
  const cleanEntityId = (entityId || `item-${index}`).trim();
  const prefix = `${projectId}:`;
  const scoped = cleanEntityId.startsWith(prefix) ? cleanEntityId : `${prefix}${cleanEntityId}`;
  return scoped.slice(0, 64);
}

export function fromScopedChildId(projectId: string, dbId: string): string {
  const prefix = `${projectId}:`;
  return dbId.startsWith(prefix) ? dbId.slice(prefix.length) : dbId;
}

export function buildCameraCreateInputs(projectId: string, cameras: PlacedCamera[]) {
  return cameras.map((c, idx) => ({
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
    officialHfovDeg: optPositiveNum(c.officialHfovDeg),
    officialVfovDeg: optPositiveNum(c.officialVfovDeg),
    irRangeM: optPositiveNum(c.irRangeM),
    maxReachM: safeNum(c.maxReachM, 25.0),
    colorHex: safeStr(c.colorHex, 10, "#0ea5e9"),
    lprEnabled: Boolean(c.lprEnabled),
    lprPlateStandard: c.lprPlateStandard ? safeStr(c.lprPlateStandard, 30) : null,
    lprCustomPlateWidthMm: optPositiveNum(c.lprCustomPlateWidthMm),
    lprCustomPlateHeightMm: optPositiveNum(c.lprCustomPlateHeightMm),
    lprPlateHeightM: optPositiveNum(c.lprPlateHeightM),
    lprSpeedScenario: c.lprSpeedScenario ? safeStr(c.lprSpeedScenario, 30) : null,
    lprDesignSpeedKmh: optPositiveNum(c.lprDesignSpeedKmh),
    lprLightingCondition: c.lprLightingCondition ? safeStr(c.lprLightingCondition, 20) : null,
    maxFps: optPositiveInt(c.maxFps),
    minShutterDenominator: optPositiveInt(c.minShutterDenominator),
    supportsHlc: typeof c.supportsHlc === "boolean" ? c.supportsHlc : null,
    supportsSmartIr: typeof c.supportsSmartIr === "boolean" ? c.supportsSmartIr : null,
    lprProcessingMode: c.lprProcessingMode ? safeStr(c.lprProcessingMode, 24) : null,
  }));
}

export function buildWallCreateInputs(projectId: string, walls: PlacedWall[]) {
  return walls.map((w, idx) => ({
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
    geometry: w.geometry ? (w.geometry as Prisma.InputJsonValue) : Prisma.DbNull,
  }));
}

export function buildObjectCreateInputs(projectId: string, objects: PlacedSceneObject[]) {
  return objects.map((o, idx) => ({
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
  }));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapProjectSummaryRecord(r: any): ProjectSummary {
  return {
    id: r.id,
    userId: r.userId !== null && r.userId !== undefined ? String(r.userId) : null,
    organizationId: r.organizationId ?? null,
    version: Number(r.version ?? 1),
    name: r.name,
    author: r.author ?? "",
    organization: r.organization ?? "",
    floorPlanName: r.floorPlanName ?? "",
    cameraCount: r._count.cameras,
    wallCount: r._count.walls,
    objectCount: r._count.objects,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapProjectRecordToDomain(record: any): CctvProject {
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
    resolutionWidthPx: c.resolutionWidthPx != null ? Number(c.resolutionWidthPx) : null,
    resolutionHeightPx: c.resolutionHeightPx != null ? Number(c.resolutionHeightPx) : null,
    officialHfovDeg: c.officialHfovDeg != null ? Number(c.officialHfovDeg) : null,
    officialVfovDeg: c.officialVfovDeg != null ? Number(c.officialVfovDeg) : null,
    irRangeM: c.irRangeM != null ? Number(c.irRangeM) : null,
    maxReachM: Number(c.maxReachM),
    colorHex: c.colorHex,
    lprEnabled: Boolean(c.lprEnabled),
    lprPlateStandard: c.lprPlateStandard ?? null,
    lprCustomPlateWidthMm: c.lprCustomPlateWidthMm != null ? Number(c.lprCustomPlateWidthMm) : null,
    lprCustomPlateHeightMm: c.lprCustomPlateHeightMm != null ? Number(c.lprCustomPlateHeightMm) : null,
    lprPlateHeightM: c.lprPlateHeightM != null ? Number(c.lprPlateHeightM) : null,
    lprSpeedScenario: c.lprSpeedScenario ?? null,
    lprDesignSpeedKmh: c.lprDesignSpeedKmh != null ? Number(c.lprDesignSpeedKmh) : null,
    lprLightingCondition: c.lprLightingCondition ?? null,
    maxFps: c.maxFps != null ? Number(c.maxFps) : null,
    minShutterDenominator: c.minShutterDenominator != null ? Number(c.minShutterDenominator) : null,
    supportsHlc: c.supportsHlc != null ? Boolean(c.supportsHlc) : null,
    supportsSmartIr: c.supportsSmartIr != null ? Boolean(c.supportsSmartIr) : null,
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
    userId: record.userId !== null && record.userId !== undefined ? String(record.userId) : null,
    organizationId: record.organizationId ?? null,
    version: Number(record.version ?? 1),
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
