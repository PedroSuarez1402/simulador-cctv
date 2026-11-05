/**
 * Capa de Presentación: Controlador de Estado del Sistema.
 * Gestiona el diagnóstico de salud y conectividad de los servicios.
 */
import { Request, Response } from "express";
import { CctvSimulationFacade } from "../../application/facades/CctvSimulationFacade";

export class SystemController {
  constructor(private readonly facade: CctvSimulationFacade) {}

  public getHealth = async (_req: Request, res: Response): Promise<void> => {
    const status = await this.facade.getSystemHealth();
    res.json(status);
  };
}

