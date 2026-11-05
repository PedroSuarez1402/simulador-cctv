/**
 * Capa de Presentación: Controlador de Proyectos CCTV.
 * Gestiona endpoints CRUD y persistencia relacional en base de datos.
 */
import { Request, Response } from "express";
import { CctvSimulationFacade } from "../../application/facades/CctvSimulationFacade";

export class ProjectController {
  constructor(private readonly facade: CctvSimulationFacade) {}

  public list = async (_req: Request, res: Response): Promise<void> => {
    const projects = await this.facade.listProjects();
    res.json({ projects });
  };

  public getById = async (req: Request, res: Response): Promise<void> => {
    const proj = await this.facade.getProject(String(req.params.id));
    if (!proj) {
      res.status(404).json({ error: "Proyecto no encontrado" });
      return;
    }
    res.json({ project: proj });
  };

  public create = async (req: Request, res: Response): Promise<void> => {
    try {
      const saved = await this.facade.saveProject(req.body);
      res.status(201).json({ project: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    try {
      const saved = await this.facade.saveProject({ ...req.body, id: String(req.params.id) });
      res.json({ project: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  };

  public delete = async (req: Request, res: Response): Promise<void> => {
    const ok = await this.facade.deleteProject(String(req.params.id));
    res.json({ deleted: ok });
  };
}

