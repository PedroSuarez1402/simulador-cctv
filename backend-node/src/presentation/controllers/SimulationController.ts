/**
 * Capa de Presentación: Controlador de Simulación, Planos y Reportes.
 * Conecta con el motor óptico en Python para cálculos DORI/FOV, conversión de PDF y generación de PDF/DOCX.
 */
import { Request, Response } from "express";
import { CctvSimulationFacade } from "../../application/facades/CctvSimulationFacade";

export class SimulationController {
  constructor(private readonly facade: CctvSimulationFacade) {}

  public analyze = async (req: Request, res: Response): Promise<void> => {
    try {
      const { cameras = [], walls = [], objects = [] } = req.body ?? {};
      const results = await this.facade.analyzeScene(cameras, walls, objects);
      res.json({ results });
    } catch (err) {
      res.status(502).json({
        error: "Error comunicándose con el motor óptico Python",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  public convertFloorplanPdf = async (req: Request, res: Response): Promise<void> => {
    try {
      const { pdfBase64, pageIndex = 0, scale = 2.0 } = req.body ?? {};
      if (!pdfBase64 || typeof pdfBase64 !== "string") {
        res.status(400).json({ error: "pdfBase64 es obligatorio" });
        return;
      }
      const converted = await this.facade.convertFloorplanPdf(pdfBase64, pageIndex, scale);
      res.json(converted);
    } catch (err) {
      res.status(400).json({
        error: "No se pudo convertir el plano PDF",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  public exportReport = async (req: Request, res: Response): Promise<void> => {
    try {
      const { buffer, contentType, contentDisposition } = await this.facade.exportProjectReport(req.body);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", contentDisposition);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: "No se pudo generar el informe técnico",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };
}

