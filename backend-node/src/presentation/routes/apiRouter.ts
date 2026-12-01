/**
 * Capa de Presentación: Enrutador Principal de la API REST de Express (Puerto 4000).
 * Mapea las rutas HTTP a sus respectivos controladores y sirve de puente con el Frontend y el Motor Python.
 */
import express, { Router } from "express";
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

  // --- Catálogo Global de Cámaras y Objetos 3D (Lectura Global, Escritura Auditada) ---
  router.get("/catalog", catalogController.list);
  router.get("/catalog/excel-template", catalogController.downloadExcelTemplate);
  router.post("/catalog", requireAuth, catalogController.create);
  router.put("/catalog/:id", requireAuth, catalogController.update);
  router.delete("/catalog/:id", requireAuth, catalogController.delete);
  router.post("/catalog/import-csv", requireAuth, catalogController.importCsv);
  router.post("/catalog/import-excel", requireAuth, catalogController.importExcel);
  router.post("/catalog/parse-datasheet", requireAuth, catalogController.parseDatasheet);
  router.post("/optics/parse-datasheet", requireAuth, catalogController.parseDatasheet);

  router.get("/catalog/objects", catalogController.listObjects);
  router.post(
    "/catalog/objects/upload-glb",
    requireAuth,
    express.raw({
      type: ["model/gltf-binary", "application/octet-stream"],
      limit: "250mb",
    }),
    catalogController.uploadObjectGlb
  );
  router.post(
    "/catalog/objects/upload-thumbnail",
    requireAuth,
    catalogController.uploadObjectThumbnail
  );
  router.patch(
    "/catalog/objects/:id/thumbnail",
    requireAuth,
    catalogController.attachObjectThumbnail
  );
  router.post("/catalog/objects", requireAuth, catalogController.createObject);
  router.put("/catalog/objects/:id", requireAuth, catalogController.updateObject);
  router.delete("/catalog/objects/:id", requireAuth, catalogController.deleteObject);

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
