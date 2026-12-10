/**
 * Capa de Presentación: Controlador de Proyectos CCTV.
 * Gestiona endpoints CRUD autenticados, aislamiento SaaS (404 uniforme),
 * bloqueo optimista (409 VERSION_CONFLICT), duplicación y URLs públicas de planos.
 */
import { Request, Response } from "express";
import {
  CctvSimulationFacade,
  ProjectAccessError,
  ProjectVersionConflictError,
} from "../../application/facades/CctvSimulationFacade";
import { CctvProject } from "../../domain/entities/ProjectModel";
import { FloorplanValidationError } from "../../infrastructure/storage/FloorplanStorageAdapter";
import { AuthenticatedRequest } from "../middlewares/authMiddleware";
import { resolvePublicUploadUrl } from "../utils/publicUploadUrl";

export class ProjectController {
  constructor(private readonly facade: CctvSimulationFacade) {}

  private resolveAuthenticatedUserId(req: AuthenticatedRequest, res: Response): bigint | null {
    if (!req.user?.id) {
      res.status(401).json({
        error: "No autenticado. Inicia sesión para gestionar tus proyectos.",
      });
      return null;
    }
    return req.user.id;
  }

  private parseExpectedVersion(raw: unknown): { ok: true; value?: number } | { ok: false } {
    if (raw === undefined || raw === null) {
      return { ok: true, value: undefined };
    }
    if (typeof raw === "number") {
      return Number.isInteger(raw) && raw >= 1 ? { ok: true, value: raw } : { ok: false };
    }
    if (typeof raw === "string" && /^\d+$/.test(raw.trim())) {
      const parsed = Number(raw.trim());
      return Number.isInteger(parsed) && parsed >= 1
        ? { ok: true, value: parsed }
        : { ok: false };
    }
    return { ok: false };
  }

  private toPublicProjectResponse(project: CctvProject, req: Request): CctvProject {
    const rawUrl = project.floorPlan?.dataUrl;
    const normalizedFloorPlanUrl = resolvePublicUploadUrl(rawUrl, req) ?? null;
    const normalizedObjects = Array.isArray(project.objects)
      ? project.objects.map((obj) => ({
          ...obj,
          glbUrl: resolvePublicUploadUrl(obj.glbUrl, req),
        }))
      : project.objects;

    return {
      ...project,
      floorPlan: project.floorPlan
        ? {
            ...project.floorPlan,
            dataUrl: normalizedFloorPlanUrl,
          }
        : project.floorPlan,
      objects: normalizedObjects,
    };
  }

  private handleControllerError(action: string, res: Response, err: unknown): void {
    if (err instanceof ProjectVersionConflictError) {
      console.warn(`[ProjectController.${action}] HTTP 409: ${err.message}`);
      res.status(409).json({
        error: err.message,
        code: err.code,
        currentVersion: err.currentVersion,
        expectedVersion: err.expectedVersion,
      });
      return;
    }
    if (err instanceof ProjectAccessError) {
      console.warn(`[ProjectController.${action}] HTTP ${err.statusCode}: ${err.message}`);
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    if (err instanceof FloorplanValidationError) {
      console.warn(`[ProjectController.${action}] HTTP 400: ${err.message}`);
      res.status(400).json({ error: err.message });
      return;
    }
    console.error(`[ProjectController.${action}] Error inesperado:`, err);
    res.status(500).json({
      error: err instanceof Error ? err.message : String(err),
    });
  }

  public list = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    try {
      const projects = await this.facade.listProjectsForUser(userId);
      res.json({ projects });
    } catch (err) {
      this.handleControllerError("list", res, err);
    }
  };

  public getById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    try {
      const proj = await this.facade.getProjectForUser(String(req.params.id), userId);
      res.json({ project: this.toPublicProjectResponse(proj, req) });
    } catch (err) {
      this.handleControllerError("getById", res, err);
    }
  };

  public create = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    const parsedVersion = this.parseExpectedVersion(req.body?.expectedVersion);
    if (!parsedVersion.ok) {
      res.status(400).json({ error: "expectedVersion debe ser un entero positivo (>= 1)." });
      return;
    }

    try {
      const saved = await this.facade.saveProjectForUser(req.body, userId, {
        isUpdate: false,
        expectedVersion: parsedVersion.value,
      });
      console.log(
        `[ProjectController.create] Proyecto persistido en MySQL: id=${saved.id}, v=${saved.version}, userId=${userId}, nombre="${saved.name}"`
      );
      res.status(201).json({ project: this.toPublicProjectResponse(saved, req) });
    } catch (err) {
      this.handleControllerError("create", res, err);
    }
  };

  public update = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    const parsedVersion = this.parseExpectedVersion(req.body?.expectedVersion);
    if (!parsedVersion.ok) {
      res.status(400).json({ error: "expectedVersion debe ser un entero positivo (>= 1)." });
      return;
    }

    try {
      const projectId = String(req.params.id);
      const saved = await this.facade.saveProjectForUser(
        { ...req.body, id: projectId },
        userId,
        { isUpdate: true, expectedVersion: parsedVersion.value }
      );
      console.log(
        `[ProjectController.update] Proyecto actualizado en MySQL: id=${saved.id}, v=${saved.version}, userId=${userId}, nombre="${saved.name}"`
      );
      res.json({ project: this.toPublicProjectResponse(saved, req) });
    } catch (err) {
      this.handleControllerError("update", res, err);
    }
  };

  public duplicate = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    try {
      const customName = typeof req.body?.name === "string" ? req.body.name : undefined;
      const duplicated = await this.facade.duplicateProjectForUser(
        String(req.params.id),
        userId,
        customName
      );
      console.log(
        `[ProjectController.duplicate] Proyecto duplicado: source=${req.params.id} -> id=${duplicated.id}, userId=${userId}`
      );
      res.status(201).json({ project: this.toPublicProjectResponse(duplicated, req) });
    } catch (err) {
      this.handleControllerError("duplicate", res, err);
    }
  };

  public delete = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    try {
      const ok = await this.facade.deleteProjectForUser(String(req.params.id), userId);
      console.log(
        `[ProjectController.delete] Proyecto eliminado de MySQL: id=${req.params.id}, userId=${userId}`
      );
      res.json({ deleted: ok });
    } catch (err) {
      this.handleControllerError("delete", res, err);
    }
  };
}
