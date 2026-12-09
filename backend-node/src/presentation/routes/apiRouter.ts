/**
 * Capa de Presentación: Enrutador Principal de la API REST de Express (Puerto 4000).
 * Mapea las rutas HTTP a sus respectivos controladores y sirve de puente con el Frontend y el Motor Python.
 */
import express, { Router } from "express";
import { CctvSimulationFacade } from "../../application/facades/CctvSimulationFacade";
import { CCTV_PERMISSIONS } from "../../domain/security/CctvPermissions";
import { SystemController } from "../controllers/SystemController";
import { CatalogController } from "../controllers/CatalogController";
import { ProjectController } from "../controllers/ProjectController";
import { SimulationController } from "../controllers/SimulationController";
import { requireAuth } from "../middlewares/authMiddleware";
import { requirePermission } from "../middlewares/requirePermission";
import { createAuthRouter } from "./authRouter";

export function createApiRouter(facade = new CctvSimulationFacade()): Router {
  const router = Router();

  const systemController = new SystemController(facade);
  const catalogController = new CatalogController(facade);
  const projectController = new ProjectController(facade);
  const simulationController = new SimulationController(facade);

  const requireModuleAccess = requirePermission(CCTV_PERMISSIONS.MODULE_ACCESS);
  const requireCamerasManage = requirePermission(CCTV_PERMISSIONS.CAMERAS_MANAGE);
  const requireObjects3DManage = requirePermission(CCTV_PERMISSIONS.OBJECTS3D_MANAGE);
  const requireReportsExport = requirePermission(CCTV_PERMISSIONS.REPORTS_EXPORT);

  // --- Módulo de Autenticación Corporativa (compatibilidad rutas legadas) ---
  const authRouter = createAuthRouter();
  router.use("/auth", authRouter);
  router.use("/v1/auth", authRouter); // compatibilidad retroactiva

  // --- Diagnóstico de Sistema ---
  router.get("/health", systemController.getHealth);

  // --- Catálogo Global de Cámaras (Lectura: cctv.module.access | Gestión: cctv.cameras.manage) ---
  router.get("/catalog", requireAuth, requireModuleAccess, catalogController.list);
  router.get(
    "/catalog/excel-template",
    requireAuth,
    requireCamerasManage,
    catalogController.downloadExcelTemplate
  );
  router.post("/catalog", requireAuth, requireCamerasManage, catalogController.create);
  router.put("/catalog/:id", requireAuth, requireCamerasManage, catalogController.update);
  router.delete("/catalog/:id", requireAuth, requireCamerasManage, catalogController.delete);
  router.post(
    "/catalog/import-csv",
    requireAuth,
    requireCamerasManage,
    catalogController.importCsv
  );
  router.post(
    "/catalog/import-excel",
    requireAuth,
    requireCamerasManage,
    catalogController.importExcel
  );
  router.post(
    "/catalog/parse-datasheet",
    requireAuth,
    requireCamerasManage,
    catalogController.parseDatasheet
  );
  router.post(
    "/optics/parse-datasheet",
    requireAuth,
    requireCamerasManage,
    catalogController.parseDatasheet
  );

  // --- Catálogo Global de Objetos 3D (Lectura: cctv.module.access | Gestión: cctv.objects3d.manage) ---
  router.get("/catalog/objects", requireAuth, requireModuleAccess, catalogController.listObjects);
  router.post(
    "/catalog/objects/upload-glb",
    requireAuth,
    requireObjects3DManage,
    express.raw({
      type: ["model/gltf-binary", "application/octet-stream"],
      limit: "250mb",
    }),
    catalogController.uploadObjectGlb
  );
  router.post(
    "/catalog/objects/upload-thumbnail",
    requireAuth,
    requireObjects3DManage,
    catalogController.uploadObjectThumbnail
  );
  router.patch(
    "/catalog/objects/:id/thumbnail",
    requireAuth,
    requireObjects3DManage,
    catalogController.attachObjectThumbnail
  );
  router.post("/catalog/objects", requireAuth, requireObjects3DManage, catalogController.createObject);
  router.put(
    "/catalog/objects/:id",
    requireAuth,
    requireObjects3DManage,
    catalogController.updateObject
  );
  router.delete(
    "/catalog/objects/:id",
    requireAuth,
    requireObjects3DManage,
    catalogController.deleteObject
  );

  // --- Proyectos CCTV (Protegidos por SSO + cctv.module.access y aislados por user_id) ---
  router.get("/projects", requireAuth, requireModuleAccess, projectController.list);
  router.get("/projects/:id", requireAuth, requireModuleAccess, projectController.getById);
  router.post("/projects", requireAuth, requireModuleAccess, projectController.create);
  router.post(
    "/projects/:id/duplicate",
    requireAuth,
    requireModuleAccess,
    projectController.duplicate
  );
  router.put("/projects/:id", requireAuth, requireModuleAccess, projectController.update);
  router.delete("/projects/:id", requireAuth, requireModuleAccess, projectController.delete);

  // --- Simulación Óptica, Planos y Reportes ---
  router.post("/simulation/analyze", requireAuth, requireModuleAccess, simulationController.analyze);
  router.post(
    "/floorplan/pdf-to-png",
    requireAuth,
    requireModuleAccess,
    simulationController.convertFloorplanPdf
  );
  router.post(
    "/reports/export",
    requireAuth,
    requireReportsExport,
    simulationController.exportReport
  );

  return router;
}
