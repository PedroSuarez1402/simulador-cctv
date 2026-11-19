/**
 * Patrones Estructurales: Facade y Adapter
 * Centraliza la comunicación REST entre el frontend Next.js y el API Gateway en Node.js (TypeScript),
 * el cual a su vez coordina con el Motor Óptico y de Reportes en Python FastAPI.
 */
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
  RemoteCctvProject,
  SavedProjectSummary,
} from "@/domain/types";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";
import { getStoredAuthToken } from "@/infrastructure/auth/authClient";

const NODE_API_BASE =
  process.env.NEXT_PUBLIC_NODE_API_URL?.replace(/\/+$/, "") || "http://127.0.0.1:4000/api";

export interface ReportCameraSnapshotPayload {
  camera: PlacedCamera;
  analysis: CameraAnalysisResult;
  povSnapshotDataUrl: string | null;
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
        // Respuesta en texto plano o HTML
      }
      return `${fallbackMessage} (HTTP ${res.status}): ${rawText.slice(0, 240)}`;
    } catch {
      return `${fallbackMessage} (HTTP ${res.status})`;
    }
  }

  public static async checkBackendStatus(): Promise<{
    nodeOnline: boolean;
    pythonOnline: boolean;
  }> {
    try {
      const res = await fetch(`${NODE_API_BASE}/health`, { cache: "no-store" });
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
      const res = await fetch(`${NODE_API_BASE}/catalog`, { cache: "no-store" });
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

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Error guardando modelo en catálogo: ${text}`);
    }
    return res.json();
  }

  public static async deleteCatalogItem(id: string): Promise<void> {
    const res = await fetch(`${NODE_API_BASE}/catalog/${id}`, { method: "DELETE" });
    if (!res.ok) {
      throw new Error("No se pudo eliminar el modelo del catálogo");
    }
  }

  public static async importCatalogCsv(csvText: string): Promise<CameraCatalogItem[]> {
    const res = await fetch(`${NODE_API_BASE}/catalog/import-csv`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Error importando CSV: ${text}`);
    }
    const data = await res.json();
    return data.items ?? [];
  }

  public static async analyzeSceneOnBackend(
    cameras: PlacedCamera[],
    walls: PlacedWall[],
    objects: PlacedSceneObject[]
  ): Promise<Record<string, CameraAnalysisResult> | null> {
    try {
      const res = await fetch(`${NODE_API_BASE}/simulation/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cameras, walls, objects }),
      });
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
    const res = await fetch(`${NODE_API_BASE}/floorplan/pdf-to-png`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pdfBase64, pageIndex: 0, scale: 2.0 }),
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`No se pudo rasterizar el PDF en el servidor: ${detail}`);
    }
    return res.json();
  }

  public static async listSavedProjects(): Promise<SavedProjectSummary[]> {
    let res: Response;
    try {
      res = await fetch(`${NODE_API_BASE}/projects`, {
        method: "GET",
        headers: CctvApiFacade.getAuthHeaders(false),
        cache: "no-store",
      });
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
      res = await fetch(`${NODE_API_BASE}/projects/${encodeURIComponent(projectId)}`, {
        method: "GET",
        headers: CctvApiFacade.getAuthHeaders(false),
        cache: "no-store",
      });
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
      res = await fetch(`${NODE_API_BASE}/projects/${encodeURIComponent(projectId)}`, {
        method: "DELETE",
        headers: CctvApiFacade.getAuthHeaders(false),
      });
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
  ): Promise<string> {
    const url = existingId
      ? `${NODE_API_BASE}/projects/${encodeURIComponent(existingId)}`
      : `${NODE_API_BASE}/projects`;
    const method = existingId ? "PUT" : "POST";

    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: CctvApiFacade.getAuthHeaders(true),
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
      });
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

    const data = await res.json();
    return data.project.id as string;
  }

  public static async downloadEngineeringReport(params: {
    format: "pdf" | "docx";
    scene: ProjectSceneState;
    plan2dDataUrl: string | null;
    cameraPayloads: ReportCameraSnapshotPayload[];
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
    };

    const res = await fetch(`${NODE_API_BASE}/reports/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Error generando reporte (${res.status}): ${detail}`);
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
