/**
 * Capa de Presentación: Controlador de Proyectos CCTV.
 * Gestiona endpoints CRUD autenticados y aislados por propietario (user_id) en MySQL.
 */
import { Response } from "express";
import {
  CctvSimulationFacade,
  ProjectAccessError,
} from "../../application/facades/CctvSimulationFacade";
import { AuthenticatedRequest } from "../middlewares/authMiddleware";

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

  private handleControllerError(action: string, res: Response, err: unknown): void {
    if (err instanceof ProjectAccessError) {
      console.warn(`[ProjectController.${action}] HTTP ${err.statusCode}: ${err.message}`);
      res.status(err.statusCode).json({ error: err.message });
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
      res.json({ project: proj });
    } catch (err) {
      this.handleControllerError("getById", res, err);
    }
  };

  public create = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    try {
      const saved = await this.facade.saveProjectForUser(req.body, userId, false);
      console.log(
        `[ProjectController.create] Proyecto persistido en MySQL: id=${saved.id}, userId=${userId}, autor="${saved.author}", nombre="${saved.name}", cámaras=${saved.cameras.length}, muros=${saved.walls.length}, objetos=${saved.objects.length}`
      );
      res.status(201).json({ project: saved });
    } catch (err) {
      this.handleControllerError("create", res, err);
    }
  };

  public update = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const userId = this.resolveAuthenticatedUserId(req, res);
    if (userId === null) return;

    try {
      const projectId = String(req.params.id);
      const saved = await this.facade.saveProjectForUser(
        { ...req.body, id: projectId },
        userId,
        true
      );
      console.log(
        `[ProjectController.update] Proyecto actualizado en MySQL: id=${saved.id}, userId=${userId}, nombre="${saved.name}", cámaras=${saved.cameras.length}, muros=${saved.walls.length}, objetos=${saved.objects.length}`
      );
      res.json({ project: saved });
    } catch (err) {
      this.handleControllerError("update", res, err);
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

