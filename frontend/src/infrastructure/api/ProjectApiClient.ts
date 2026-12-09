/**
 * Capa de Infraestructura: ProjectApiClient
 * Responsabilidad Única (SRP): Comunicación HTTP autenticada para proyectos CCTV
 * (listado, lectura, guardado con bloqueo optimista `expectedVersion` y manejo `409`,
 * duplicación en nube y eliminación).
 */
import {
  ProjectSceneState,
  RemoteCctvProject,
  SavedProjectSummary,
} from "@/domain/types";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";
import { getStoredAuthToken } from "@/infrastructure/auth/authClient";
import { resolveFloorplanAssetUrl } from "@/infrastructure/floorplan/FloorplanAssetUtils";

const NODE_API_BASE =
  process.env.NEXT_PUBLIC_NODE_API_URL?.replace(/\/+$/, "") || "http://localhost:4000/api";

export class ProjectVersionConflictError extends Error {
  public readonly statusCode = 409;
  public readonly code = "VERSION_CONFLICT";

  constructor(
    public readonly currentVersion: number,
    public readonly expectedVersion: number,
    message?: string
  ) {
    super(
      message ||
        `Conflicto de versión: el proyecto fue modificado en otra sesión (versión actual ${currentVersion}, esperada ${expectedVersion}).`
    );
    this.name = "ProjectVersionConflictError";
  }
}

export interface SaveProjectServerResult {
  id: string;
  name: string;
  author: string;
  version: number;
  floorPlanDataUrl: string | null;
}

function buildRequestInit(init: RequestInit = {}, includeJson = false): RequestInit {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }
  const token = getStoredAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const customHeaders = (init.headers as Record<string, string> | undefined) ?? {};
  return {
    ...init,
    credentials: "include",
    headers: { ...headers, ...customHeaders },
  };
}

async function extractErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const rawText = await res.text();
    if (!rawText) return `${fallback} (HTTP ${res.status})`;
    try {
      const parsed = JSON.parse(rawText) as {
        error?: string;
        detail?: string;
        message?: string;
      };
      const detail = parsed.error || parsed.detail || parsed.message;
      if (detail) return `${detail} (HTTP ${res.status})`;
    } catch {
      // Respuesta no JSON
    }
    const cleaned = rawText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return `${fallback} (HTTP ${res.status}): ${cleaned.slice(0, 220)}`;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

async function safeFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (networkErr) {
    const detail = networkErr instanceof Error ? networkErr.message : String(networkErr);
    throw new Error(`No se pudo conectar con el servidor Node.js (${NODE_API_BASE}): ${detail}`);
  }
}

export function mapRemoteProjectToSceneState(
  remote: RemoteCctvProject,
  fallbackAuthor: string
): ProjectSceneState {
  const rawAuthor = remote.author?.trim() || "";
  const isPlaceholder = !rawAuthor || /^ingenier[ií]a\s+cctv$/i.test(rawAuthor);
  return {
    projectName: remote.name || "Proyecto CCTV",
    author: isPlaceholder ? fallbackAuthor : remote.author,
    organization: remote.organization || "Grupo ANS",
    notes: remote.notes || "",
    floorPlan: {
      name: remote.floorPlan?.name ?? "Plano Base",
      dataUrl: resolveFloorplanAssetUrl(remote.floorPlan?.dataUrl ?? null),
      widthPx: remote.floorPlan?.widthPx || 1200,
      heightPx: remote.floorPlan?.heightPx || 750,
      scalePxPerMeter: remote.floorPlan?.scalePxPerMeter || 25,
    },
    globalOffset3D: normalizeGlobalOffset3D(remote.globalOffset3D),
    cameras: Array.isArray(remote.cameras) ? remote.cameras : [],
    walls: Array.isArray(remote.walls) ? remote.walls : [],
    objects: Array.isArray(remote.objects) ? remote.objects : [],
  };
}

export class ProjectApiClient {
  public static async listSavedProjects(): Promise<SavedProjectSummary[]> {
    const res = await safeFetch(
      `${NODE_API_BASE}/projects`,
      buildRequestInit({ method: "GET", cache: "no-store" })
    );
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, "No se pudo obtener la lista de proyectos guardados")
      );
    }
    const data = (await res.json()) as { projects?: SavedProjectSummary[] };
    return Array.isArray(data.projects) ? data.projects : [];
  }

  public static async fetchProjectById(projectId: string): Promise<RemoteCctvProject> {
    const res = await safeFetch(
      `${NODE_API_BASE}/projects/${encodeURIComponent(projectId)}`,
      buildRequestInit({ method: "GET", cache: "no-store" })
    );
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, "No se pudo cargar el proyecto solicitado")
      );
    }
    const data = (await res.json()) as { project: RemoteCctvProject };
    return data.project;
  }

  public static async saveProjectToServer(
    scene: ProjectSceneState,
    existingId?: string | null,
    expectedVersion?: number | null
  ): Promise<SaveProjectServerResult> {
    const url = existingId
      ? `${NODE_API_BASE}/projects/${encodeURIComponent(existingId)}`
      : `${NODE_API_BASE}/projects`;
    const method = existingId ? "PUT" : "POST";
    const includeExpectedVersion =
      Boolean(existingId) && typeof expectedVersion === "number" && expectedVersion >= 1;

    const res = await safeFetch(
      url,
      buildRequestInit(
        {
          method,
          body: JSON.stringify({
            id: existingId ?? undefined,
            ...(includeExpectedVersion ? { expectedVersion } : {}),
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

    if (res.status === 409) {
      const rawText = await res.text().catch(() => "");
      try {
        const parsed = JSON.parse(rawText) as {
          code?: string;
          error?: string;
          currentVersion?: number;
          expectedVersion?: number;
        };
        if (parsed.code === "VERSION_CONFLICT") {
          throw new ProjectVersionConflictError(
            Number(parsed.currentVersion ?? 0),
            Number(parsed.expectedVersion ?? expectedVersion ?? 0),
            parsed.error
          );
        }
      } catch (err) {
        if (err instanceof ProjectVersionConflictError) throw err;
      }
    }

    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, "No se pudo guardar el proyecto en el backend Node.js")
      );
    }

    const data = (await res.json()) as {
      project: {
        id: string;
        name?: string;
        author?: string;
        version?: number;
        floorPlan?: { dataUrl?: string | null };
      };
    };

    return {
      id: data.project.id,
      name: data.project.name || scene.projectName,
      author: data.project.author || scene.author,
      version: Number(data.project.version ?? 1),
      floorPlanDataUrl: resolveFloorplanAssetUrl(data.project.floorPlan?.dataUrl ?? null),
    };
  }

  public static async duplicateProjectOnServer(
    projectId: string,
    customName?: string
  ): Promise<RemoteCctvProject> {
    const res = await safeFetch(
      `${NODE_API_BASE}/projects/${encodeURIComponent(projectId)}/duplicate`,
      buildRequestInit(
        {
          method: "POST",
          body: JSON.stringify(customName?.trim() ? { name: customName.trim() } : {}),
        },
        true
      )
    );
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, "No se pudo duplicar el proyecto en el servidor")
      );
    }
    const data = (await res.json()) as { project: RemoteCctvProject };
    return data.project;
  }

  public static async deleteProjectFromServer(projectId: string): Promise<void> {
    const res = await safeFetch(
      `${NODE_API_BASE}/projects/${encodeURIComponent(projectId)}`,
      buildRequestInit({ method: "DELETE" })
    );
    if (!res.ok) {
      throw new Error(
        await extractErrorMessage(res, "No se pudo eliminar el proyecto en el servidor")
      );
    }
  }
}
