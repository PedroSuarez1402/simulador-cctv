/**
 * Patrones Estructurales: Facade y Adapter
 * Centraliza la comunicación REST entre el frontend Next.js y el API Gateway en Node.js (TypeScript),
 * el cual a su vez coordina con el Motor Óptico y de Reportes en Python FastAPI.
 */
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
  RemoteCctvProject,
  SavedProjectSummary,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";
import { LprCameraReportPayload } from "@/domain/optics/LprAnalysisEngine";
import { NvrSizingSummary } from "@/domain/sizing/NvrSizingCalculator";
import { getStoredAuthToken } from "@/infrastructure/auth/authClient";

const NODE_API_BASE =
  process.env.NEXT_PUBLIC_NODE_API_URL?.replace(/\/+$/, "") || "http://localhost:4000/api";

export interface ReportCameraSnapshotPayload {
  camera: PlacedCamera;
  analysis: CameraAnalysisResult;
  povSnapshotDataUrl: string | null;
}

export interface ExcelRowErrorDto {
  rowNumber: number;
  modelLabel: string;
  reason: string;
}

export interface ExcelCatalogImportSummary {
  createdCount: number;
  updatedCount: number;
  errorCount: number;
  errors: ExcelRowErrorDto[];
  items: CameraCatalogItem[];
}

export interface DatasheetCandidateDto {
  brand: string;
  model: string;
  partNumber: string | null;
  category: CameraCatalogItem["category"];
  megapixels: number;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  sensorFormatLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  lensType: NonNullable<CameraCatalogItem["lensType"]>;
  lensSpec: string;
  minFocalMm: number;
  maxFocalMm: number;
  defaultFocalMm: number;
  officialHfovDeg: number | null;
  officialVfovDeg: number | null;
  irRangeM: number;
  defaultReachM: number;
  wdrDb: number | null;
  ipRating: string | null;
  ikRating: string | null;
  powerSpec: string | null;
  detectedFields: string[];
  attentionFields: string[];
  notes: string[];
}

export type DatasheetParserStrategyName = "dahua" | "hikvision" | "axis" | "hanwha" | "generic";

export interface DatasheetParseSummary {
  vendorDetected: string;
  baseModelDetected: string;
  pageCount: number;
  variantMode: "fixed_variants" | "varifocal_single" | "single_fixed";
  isSupportedBrand: boolean;
  parserStrategy: DatasheetParserStrategyName;
  is_supported_brand: boolean;
  parser_strategy: DatasheetParserStrategyName;
  candidates: DatasheetCandidateDto[];
  warnings: string[];
}

export class CctvApiFacade {
  private static getAuthHeaders(includeJsonContentType = false): Record<string, string> {
    const headers: Record<string, string> = {};
    if (includeJsonContentType) {
      headers["Content-Type"] = "application/json";
    }
    const token = getStoredAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  private static buildRequestInit(init: RequestInit = {}, includeJson = false): RequestInit {
    const baseHeaders = CctvApiFacade.getAuthHeaders(includeJson);
    const customHeaders = (init.headers as Record<string, string> | undefined) ?? {};
    return {
      ...init,
      credentials: "include",
      headers: {
        ...baseHeaders,
        ...customHeaders,
      },
    };
  }

  private static async extractBackendError(
    res: Response,
    fallbackMessage: string
  ): Promise<string> {
    try {
      const rawText = await res.text();
      if (!rawText) {
        return `${fallbackMessage} (HTTP ${res.status})`;
      }
      try {
        const parsed = JSON.parse(rawText) as {
          error?: string;
          detail?: string;
          message?: string;
        };
        const detail = parsed.error || parsed.detail || parsed.message;
        if (detail) {
          return `${detail} (HTTP ${res.status})`;
        }
      } catch {
        // Respuesta en texto plano o HTML (ej. página 404 por defecto de Express)
      }
      const preMatch = rawText.match(/<pre>([\s\S]*?)<\/pre>/i);
      const cleanedText = (preMatch ? preMatch[1] : rawText.replace(/<[^>]+>/g, " "))
        .replace(/\s+/g, " ")
        .trim();

      if (res.status === 404 && /Cannot\s+(GET|POST|PUT|DELETE)\s+\/api\//i.test(cleanedText)) {
        return `${fallbackMessage} (HTTP 404: ${cleanedText}). Reinicia backend-node y backend-python para cargar las nuevas rutas.`;
      }
      return `${fallbackMessage} (HTTP ${res.status}): ${cleanedText.slice(0, 240)}`;
    } catch {
      return `${fallbackMessage} (HTTP ${res.status})`;
    }
  }

  public static async checkBackendStatus(): Promise<{
    nodeOnline: boolean;
    pythonOnline: boolean;
  }> {
    try {
      const res = await fetch(
        `${NODE_API_BASE}/health`,
        CctvApiFacade.buildRequestInit({ cache: "no-store" })
      );
      if (!res.ok) return { nodeOnline: false, pythonOnline: false };
      const data = await res.json();
      return {
        nodeOnline: data.nodeService === "ok",
        pythonOnline: Boolean(data.pythonEngine?.reachable),
      };
    } catch {
      return { nodeOnline: false, pythonOnline: false };
    }
  }

  public static async fetchCatalog(): Promise<CameraCatalogItem[]> {
    try {
      const res = await fetch(
        `${NODE_API_BASE}/catalog`,
        CctvApiFacade.buildRequestInit({ cache: "no-store" })
      );
      if (!res.ok) return DEFAULT_LOCAL_CATALOG;
      const data = await res.json();
      return Array.isArray(data.items) && data.items.length > 0
        ? data.items
        : DEFAULT_LOCAL_CATALOG;
    } catch {
      return DEFAULT_LOCAL_CATALOG;
    }
  }

  public static async saveCatalogItem(
    item: Omit<CameraCatalogItem, "id"> & { id?: string }
  ): Promise<{ item: CameraCatalogItem; syncedCameras: number }> {
    const isUpdate = Boolean(item.id);
    const url = isUpdate ? `${NODE_API_BASE}/catalog/${item.id}` : `${NODE_API_BASE}/catalog`;
    const method = isUpdate ? "PUT" : "POST";

    const res = await fetch(
      url,
      CctvApiFacade.buildRequestInit({ method, body: JSON.stringify(item) }, true)
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "Error guardando modelo en catálogo"
      );
      throw new Error(msg);
    }
    return res.json();
  }

  public static async deleteCatalogItem(id: string): Promise<void> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/${encodeURIComponent(id)}`,
      CctvApiFacade.buildRequestInit({ method: "DELETE" })
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo eliminar el modelo del catálogo"
      );
      throw new Error(msg);
    }
  }

  public static async importCatalogCsv(csvText: string): Promise<CameraCatalogItem[]> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/import-csv`,
      CctvApiFacade.buildRequestInit(
        { method: "POST", body: JSON.stringify({ csvText }) },
        true
      )
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(res, "Error importando CSV");
      throw new Error(msg);
    }
    const data = await res.json();
    return data.items ?? [];
  }

  public static async downloadCatalogExcelTemplate(): Promise<void> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/excel-template`,
      CctvApiFacade.buildRequestInit({ method: "GET" })
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo descargar la plantilla Excel (.xlsx)"
      );
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Plantilla_Catalogo_Camaras_CCTV.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  public static async importCatalogExcel(
    xlsxBase64: string
  ): Promise<ExcelCatalogImportSummary> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/import-excel`,
      CctvApiFacade.buildRequestInit(
        { method: "POST", body: JSON.stringify({ xlsxBase64 }) },
        true
      )
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "Error importando plantilla Excel (.xlsx)"
      );
      throw new Error(msg);
    }
    return res.json();
  }

  public static async parseCatalogDatasheetPdf(
    pdfBase64: string,
    filename: string
  ): Promise<DatasheetParseSummary> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/parse-datasheet`,
      CctvApiFacade.buildRequestInit(
        { method: "POST", body: JSON.stringify({ pdfBase64, filename }) },
        true
      )
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo analizar el Datasheet PDF"
      );
      throw new Error(msg);
    }
    const raw = (await res.json()) as Partial<DatasheetParseSummary>;
    const parserStrategy: DatasheetParserStrategyName =
      raw.parserStrategy ?? raw.parser_strategy ?? "generic";
    const isSupportedBrand =
      typeof raw.isSupportedBrand === "boolean"
        ? raw.isSupportedBrand
        : typeof raw.is_supported_brand === "boolean"
          ? raw.is_supported_brand
          : parserStrategy !== "generic";

    return {
      vendorDetected: raw.vendorDetected ?? "Genérica",
      baseModelDetected: raw.baseModelDetected ?? "MODELO-SIN-DETECTAR",
      pageCount: raw.pageCount ?? 1,
      variantMode: raw.variantMode ?? "single_fixed",
      isSupportedBrand,
      parserStrategy,
      is_supported_brand: isSupportedBrand,
      parser_strategy: parserStrategy,
      candidates: raw.candidates ?? [],
      warnings: raw.warnings ?? [],
    };
  }

  public static async fetchSceneObjectCatalog(): Promise<SceneObjectCatalogItem[]> {
    try {
      const res = await fetch(
        `${NODE_API_BASE}/catalog/objects`,
        CctvApiFacade.buildRequestInit({ cache: "no-store" })
      );
      if (!res.ok) return DEFAULT_LOCAL_SCENE_OBJECT_CATALOG;
      const data = await res.json();
      return Array.isArray(data.items) && data.items.length > 0
        ? data.items
        : DEFAULT_LOCAL_SCENE_OBJECT_CATALOG;
    } catch {
      return DEFAULT_LOCAL_SCENE_OBJECT_CATALOG;
    }
  }

  public static async uploadSceneObjectGlb(file: File): Promise<{
    glbUrl: string;
    relativeUrl: string;
    fileName: string;
    sizeBytes: number;
    wasOptimized?: boolean;
    originalSizeBytes?: number;
    savedPercent?: number;
    originalTriangles?: number;
    optimizedTriangles?: number;
  }> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/objects/upload-glb?filename=${encodeURIComponent(file.name)}`,
      CctvApiFacade.buildRequestInit({
        method: "POST",
        headers: {
          "Content-Type": "model/gltf-binary",
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: file,
      })
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "Error subiendo archivo binario .glb al servidor"
      );
      throw new Error(msg);
    }
    return res.json();
  }

  public static async uploadSceneObjectThumbnail(
    dataUrl: string,
    filename?: string
  ): Promise<{
    thumbnailUrl: string;
    relativeUrl: string;
    fileName: string;
    sizeBytes: number;
  }> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/objects/upload-thumbnail`,
      CctvApiFacade.buildRequestInit(
        { method: "POST", body: JSON.stringify({ dataUrl, filename }) },
        true
      )
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "Error subiendo miniatura de objeto 3D"
      );
      throw new Error(msg);
    }
    return res.json();
  }

  public static async persistSceneObjectThumbnail(
    objectId: string,
    dataUrl: string
  ): Promise<{ item: SceneObjectCatalogItem; thumbnailUrl: string } | null> {
    try {
      const res = await fetch(
        `${NODE_API_BASE}/catalog/objects/${encodeURIComponent(objectId)}/thumbnail`,
        CctvApiFacade.buildRequestInit(
          { method: "PATCH", body: JSON.stringify({ dataUrl }) },
          true
        )
      );
      if (!res.ok) return null;
      return (await res.json()) as {
        item: SceneObjectCatalogItem;
        thumbnailUrl: string;
      };
    } catch {
      return null;
    }
  }

  public static async saveSceneObjectCatalogItem(
    item: Omit<SceneObjectCatalogItem, "id" | "isBuiltIn"> & {
      id?: string;
      isBuiltIn?: boolean;
    }
  ): Promise<SceneObjectCatalogItem> {
    const isUpdate = Boolean(item.id);
    const url = isUpdate
      ? `${NODE_API_BASE}/catalog/objects/${encodeURIComponent(String(item.id))}`
      : `${NODE_API_BASE}/catalog/objects`;
    const method = isUpdate ? "PUT" : "POST";

    const res = await fetch(
      url,
      CctvApiFacade.buildRequestInit({ method, body: JSON.stringify(item) }, true)
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "Error guardando objeto 3D en catálogo"
      );
      throw new Error(msg);
    }
    const data = (await res.json()) as { item: SceneObjectCatalogItem };
    return data.item;
  }

  public static async deleteSceneObjectCatalogItem(id: string): Promise<void> {
    const res = await fetch(
      `${NODE_API_BASE}/catalog/objects/${encodeURIComponent(id)}`,
      CctvApiFacade.buildRequestInit({ method: "DELETE" })
    );
    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo eliminar el objeto 3D del catálogo"
      );
      throw new Error(msg);
    }
  }

  public static async analyzeSceneOnBackend(
    cameras: PlacedCamera[],
    walls: PlacedWall[],
    objects: PlacedSceneObject[]
  ): Promise<Record<string, CameraAnalysisResult> | null> {
    try {
      const res = await fetch(
        `${NODE_API_BASE}/simulation/analyze`,
        CctvApiFacade.buildRequestInit(
          { method: "POST", body: JSON.stringify({ cameras, walls, objects }) },
          true
        )
      );
      if (!res.ok) return null;
      const raw = await res.json();
      if (!Array.isArray(raw.results)) return null;

      const labelMap: Record<string, string> = {
        identification: "Identificación",
        recognition: "Reconocimiento",
        observation: "Observación",
        detection: "Detección",
      };

      const mapped: Record<string, CameraAnalysisResult> = {};
      for (const r of raw.results) {
        mapped[r.camera_id] = {
          cameraId: r.camera_id,
          hfovDeg: r.hfov_deg,
          vfovDeg: r.vfov_deg,
          deadZoneM: r.dead_zone_m,
          deadZoneWidthM: r.dead_zone_width_m,
          effectiveReachM: r.effective_reach_m,
          fovWidthAtReachM: r.fov_width_at_reach_m,
          doriBands: (r.dori_bands || []).map((b: Record<string, unknown>) => ({
            level: String(b.level),
            labelEs: labelMap[String(b.level)] ?? String(b.level),
            ppmThreshold: Number(b.ppm_threshold),
            startM: Number(b.start_m),
            endM: Number(b.end_m),
            widthAtEndM: Number(b.width_at_end_m),
            colorHex: String(b.color_hex),
          })),
          visibilityPolygonM: r.visibility_polygon_m,
          unoccludedConeM: r.unoccluded_cone_m,
          occludedAreaRatio: r.occluded_area_ratio,
        };
      }
      return mapped;
    } catch {
      return null;
    }
  }

  public static async convertPdfFloorPlan(
    pdfBase64: string
  ): Promise<{ dataUrl: string; width: number; height: number; pageCount: number }> {
    const res = await fetch(
      `${NODE_API_BASE}/floorplan/pdf-to-png`,
      CctvApiFacade.buildRequestInit(
        {
          method: "POST",
          body: JSON.stringify({ pdfBase64, pageIndex: 0, scale: 2.0 }),
        },
        true
      )
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`No se pudo rasterizar el PDF en el servidor: ${detail}`);
    }
    return res.json();
  }

  public static async listSavedProjects(): Promise<SavedProjectSummary[]> {
    let res: Response;
    try {
      res = await fetch(
        `${NODE_API_BASE}/projects`,
        CctvApiFacade.buildRequestInit({ method: "GET", cache: "no-store" })
      );
    } catch (networkErr) {
      const detail =
        networkErr instanceof Error ? networkErr.message : String(networkErr);
      throw new Error(
        `No se pudo conectar con el servidor Node.js (${NODE_API_BASE}): ${detail}`
      );
    }

    if (!res.ok) {
      const backendError = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo obtener la lista de proyectos guardados"
      );
      throw new Error(backendError);
    }

    const data = (await res.json()) as { projects?: SavedProjectSummary[] };
    return Array.isArray(data.projects) ? data.projects : [];
  }

  public static async fetchProjectById(projectId: string): Promise<RemoteCctvProject> {
    let res: Response;
    try {
      res = await fetch(
        `${NODE_API_BASE}/projects/${encodeURIComponent(projectId)}`,
        CctvApiFacade.buildRequestInit({ method: "GET", cache: "no-store" })
      );
    } catch (networkErr) {
      const detail =
        networkErr instanceof Error ? networkErr.message : String(networkErr);
      throw new Error(
        `No se pudo conectar con el servidor Node.js (${NODE_API_BASE}): ${detail}`
      );
    }

    if (!res.ok) {
      const backendError = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo cargar el proyecto solicitado"
      );
      throw new Error(backendError);
    }

    const data = (await res.json()) as { project: RemoteCctvProject };
    return data.project;
  }

  public static async deleteProjectFromServer(projectId: string): Promise<void> {
    let res: Response;
    try {
      res = await fetch(
        `${NODE_API_BASE}/projects/${encodeURIComponent(projectId)}`,
        CctvApiFacade.buildRequestInit({ method: "DELETE" })
      );
    } catch (networkErr) {
      const detail =
        networkErr instanceof Error ? networkErr.message : String(networkErr);
      throw new Error(
        `No se pudo conectar con el servidor Node.js (${NODE_API_BASE}): ${detail}`
      );
    }

    if (!res.ok) {
      const backendError = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo eliminar el proyecto en el servidor"
      );
      throw new Error(backendError);
    }
  }

  public static async saveProjectToServer(
    scene: ProjectSceneState,
    existingId?: string | null
  ): Promise<{ id: string; name: string; author: string }> {
    const url = existingId
      ? `${NODE_API_BASE}/projects/${encodeURIComponent(existingId)}`
      : `${NODE_API_BASE}/projects`;
    const method = existingId ? "PUT" : "POST";

    let res: Response;
    try {
      res = await fetch(
        url,
        CctvApiFacade.buildRequestInit(
          {
            method,
            body: JSON.stringify({
              id: existingId ?? undefined,
              name: scene.projectName,
              author: scene.author,
              organization: scene.organization,
              notes: scene.notes,
              floorPlan: scene.floorPlan,
              globalOffset3D: normalizeGlobalOffset3D(scene.globalOffset3D),
              cameras: scene.cameras,
              walls: scene.walls,
              objects: scene.objects,
            }),
          },
          true
        )
      );
    } catch (networkErr) {
      const detail =
        networkErr instanceof Error ? networkErr.message : String(networkErr);
      throw new Error(
        `No se pudo conectar con el servidor Node.js (${NODE_API_BASE}): ${detail}`
      );
    }

    if (!res.ok) {
      const backendError = await CctvApiFacade.extractBackendError(
        res,
        "No se pudo guardar el proyecto en el backend Node.js"
      );
      throw new Error(backendError);
    }

    const data = (await res.json()) as {
      project: { id: string; name?: string; author?: string };
    };
    return {
      id: data.project.id,
      name: data.project.name || scene.projectName,
      author: data.project.author || scene.author,
    };
  }

  public static async downloadEngineeringReport(params: {
    format: "pdf" | "docx";
    scene: ProjectSceneState;
    plan2dDataUrl: string | null;
    cameraPayloads: ReportCameraSnapshotPayload[];
    nvrSizing?: NvrSizingSummary | null;
    lprValidations?: LprCameraReportPayload[];
  }): Promise<void> {
    const findBand = (a: CameraAnalysisResult, lvl: string) =>
      a.doriBands.find((b) => b.level === lvl)?.endM ?? 0;

    const body = {
      format: params.format,
      projectName: params.scene.projectName,
      author: params.scene.author,
      organization: params.scene.organization,
      notes: params.scene.notes,
      scalePxPerMeter: params.scene.floorPlan.scalePxPerMeter,
      totalWalls: params.scene.walls.length,
      totalObstacles: params.scene.objects.length,
      plan2dDataUrl: params.plan2dDataUrl,
      nvrSizing: params.nvrSizing
        ? {
            retentionDays: params.nvrSizing.config.retentionDays,
            codec: params.nvrSizing.config.codec,
            fps: params.nvrSizing.config.fps,
            hoursPerDay: params.nvrSizing.config.hoursPerDay,
            sceneComplexity: params.nvrSizing.config.sceneComplexity,
            cameraCount: params.nvrSizing.cameraCount,
            totalBitrateMbps: params.nvrSizing.totalBitrateMbps,
            recommendedNvrBandwidthMbps: params.nvrSizing.recommendedNvrBandwidthMbps,
            totalStorageGb: params.nvrSizing.totalStorageGb,
            totalStorageTb: params.nvrSizing.totalStorageTb,
            recommendedDrivesLabel: params.nvrSizing.driveRecommendation.label,
            totalPoeWatts: params.nvrSizing.totalPoeWatts,
            recommendedPoeBudgetWatts: params.nvrSizing.recommendedPoeBudgetWatts,
            recommendedSwitchPorts: params.nvrSizing.recommendedSwitchPorts,
            cameras: params.nvrSizing.cameras.map((c) => ({
              cameraName: c.cameraName,
              displayName: c.displayName,
              resolutionLabel: c.resolutionLabel,
              bitrateMbps: c.bitrateMbps,
              storageGb: c.storageGb,
              effectivePowerWatts: c.effectivePowerWatts,
            })),
          }
        : null,
      cameras: params.cameraPayloads.map(({ camera, analysis, povSnapshotDataUrl }) => ({
        camera,
        hfovDeg: analysis.hfovDeg,
        vfovDeg: analysis.vfovDeg,
        deadZoneM: analysis.deadZoneM,
        identificationM: findBand(analysis, "identification"),
        recognitionM: findBand(analysis, "recognition"),
        observationM: findBand(analysis, "observation"),
        detectionM: findBand(analysis, "detection"),
        occludedPct: Number((analysis.occludedAreaRatio * 100).toFixed(1)),
        povSnapshotDataUrl,
      })),
      lprValidations: (params.lprValidations ?? []).map((v) => ({
        cameraId: v.cameraId,
        cameraName: v.cameraName,
        standardLabel: v.standardLabel,
        plateDimensionsLabel: v.plateDimensionsLabel,
        plateHeightM: v.plateHeightM,
        resolutionWidthPx: v.resolutionWidthPx,
        hfovDeg: v.hfovDeg,
        minDistM: v.minDistM,
        maxDistM: v.maxDistM,
        hasValidWindow: v.hasValidWindow,
        warningMessage: v.warningMessage,
        speedScenarioLabel: v.speedScenarioLabel,
        designSpeedKmh: v.designSpeedKmh,
        lightingLabel: v.lightingLabel,
        capturedFrames: v.capturedFrames,
        transitTimeSec: v.transitTimeSec,
        effectiveFps: v.effectiveFps,
        requiredShutterLabel: v.requiredShutterLabel,
        blurDisplacementMm: v.blurDisplacementMm,
        hardwareStatus: v.hardwareStatus,
        hardwareWarnings: v.hardwareWarnings,
        vehicles: v.vehicles.map((veh) => ({
          vehicleId: veh.vehicleId,
          vehicleLabel: veh.vehicleLabel,
          distanceM: veh.distanceM,
          plateWidthPx: veh.plateWidthPx,
          charHeightPx: veh.charHeightPx,
          verticalAngleDeg: veh.verticalAngleDeg,
          horizontalAngleDeg: veh.horizontalAngleDeg,
          plateSide: veh.plateSide,
          verdict: veh.verdict,
          reasons: veh.reasons,
          shortReason: veh.shortReason,
        })),
      })),
    };

    const res = await fetch(
      `${NODE_API_BASE}/reports/export`,
      CctvApiFacade.buildRequestInit({ method: "POST", body: JSON.stringify(body) }, true)
    );

    if (!res.ok) {
      const msg = await CctvApiFacade.extractBackendError(res, "Error generando reporte");
      throw new Error(msg);
    }

    const blob = await res.blob();
    const safeName =
      params.scene.projectName.replace(/[^a-zA-Z0-9_-]+/g, "_") || "Proyecto_Simulador_CCTV";
    const ext = params.format === "pdf" ? "pdf" : "docx";
    const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    a.download = `${safeName}_Informe_CCTV.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 3000);
  }
}
