/**
 * Capa de Presentación: Enrutador Principal de la API REST de Express (Puerto 4000).
 * Mapea las rutas HTTP a sus respectivos controladores y sirve de puente con el Frontend y el Motor Python.
 */
import { Router } from "express";
import { CctvSimulationFacade } from "../../application/facades/CctvSimulationFacade";
import { SystemController } from "../controllers/SystemController";
import { CatalogController } from "../controllers/CatalogController";
import { ProjectController } from "../controllers/ProjectController";
import { SimulationController } from "../controllers/SimulationController";
import { requireAuth } from "../middlewares/authMiddleware";
import { createAuthRouter } from "./authRouter";

export function createApiRouter(facade = new CctvSimulationFacade()): Router {
  const router = Router();

  const systemController = new SystemController(facade);
  const catalogController = new CatalogController(facade);
  const projectController = new ProjectController(facade);
  const simulationController = new SimulationController(facade);

  // --- Módulo de Autenticación Corporativa Híbrida ---
  const authRouter = createAuthRouter();
  router.use("/auth", authRouter);
  router.use("/v1/auth", authRouter); // compatibilidad retroactiva

  // --- Diagnóstico de Sistema ---
  router.get("/health", systemController.getHealth);

  // --- Catálogo de Cámaras ---
  router.get("/catalog", catalogController.list);
  router.post("/catalog", catalogController.create);
  router.put("/catalog/:id", catalogController.update);
  router.delete("/catalog/:id", catalogController.delete);
  router.post("/catalog/import-csv", catalogController.importCsv);

  // --- Proyectos CCTV (Protegidos por JWT y aislados por user_id) ---
  router.get("/projects", requireAuth, projectController.list);
  router.get("/projects/:id", requireAuth, projectController.getById);
  router.post("/projects", requireAuth, projectController.create);
  router.put("/projects/:id", requireAuth, projectController.update);
  router.delete("/projects/:id", requireAuth, projectController.delete);

  // --- Simulación Óptica, Planos y Reportes ---
  router.post("/simulation/analyze", simulationController.analyze);
  router.post("/floorplan/pdf-to-png", simulationController.convertFloorplanPdf);
  router.post("/reports/export", simulationController.exportReport);

  return router;
}
