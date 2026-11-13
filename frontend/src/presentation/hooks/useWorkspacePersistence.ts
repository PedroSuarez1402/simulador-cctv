/**
 * Capa de Presentación: Custom Hook useWorkspacePersistence
 * Responsabilidad Única (SRP): Encapsular la persistencia en almacenamiento local y en servidor,
 * la importación/exportación de archivos (PDF, Word, JSON), la sincronización del catálogo
 * y la comunicación con los microservicios backend (Node.js y Python).
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  CameraAnalysisResult, CameraCatalogItem, DEFAULT_LOCAL_CATALOG, ProjectSceneState,
} from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";
import { createEmptyProject, createInitialDemoProject } from "@/domain/demo/DemoProjectFactory";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { FloorplanLoader } from "@/infrastructure/floorplan/FloorplanLoader";
import {
  loadSavedProjectFromStorage, saveProjectToStorage, useProjectStorage,
} from "@/presentation/hooks/useProjectStorage";
import { Canvas2DViewportHandle } from "@/presentation/components/Canvas2DViewport";
import { Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";

export interface UseWorkspacePersistenceOptions {
  scene: ProjectSceneState;
  setScene: React.Dispatch<React.SetStateAction<ProjectSceneState>>;
  activePovCameraId: string | null;
  clientAnalyses: Record<string, CameraAnalysisResult>;
  canvas2dRef: React.RefObject<Canvas2DViewportHandle | null>;
  viewport3dRef: React.RefObject<Viewport3DPovHandle | null>;
  onLoadScene: (
    newScene: ProjectSceneState,
    newActiveCameraId?: string | null,
    clearHistory?: boolean
  ) => void;
  applyMutation: (
    label: string,
    mutator: (draft: ProjectSceneState) => ProjectSceneState
  ) => void;
  notifyToast?: (message: string) => void;
}

export interface UseWorkspacePersistenceResult {
  catalog: CameraCatalogItem[];
  setCatalog: React.Dispatch<React.SetStateAction<CameraCatalogItem[]>>;
  isCatalogOpen: boolean;
  setIsCatalogOpen: (isOpen: boolean) => void;
  isStartupModalOpen: boolean;
  setIsStartupModalOpen: (isOpen: boolean) => void;
  isProjectStarted: boolean;
  setIsProjectStarted: (isStarted: boolean) => void;
  savedProjectAvailable: ProjectSceneState | null;
  savedProjectId: string | null;
  isSavingProject: boolean;
  backendHealth: { nodeOnline: boolean; pythonOnline: boolean };
  backendAnalyses: Record<string, CameraAnalysisResult> | null;
  setBackendAnalyses: React.Dispatch<
    React.SetStateAction<Record<string, CameraAnalysisResult> | null>
  >;
  activeAnalyses: Record<string, CameraAnalysisResult>;
  exportingFormat: "pdf" | "docx" | null;
  toast: string | null;
  notifyToast: (msg: string) => void;
  handleSelectCleanProject: () => void;
  handleSelectDemoProject: () => void;
  handleResumeSavedProject: () => void;
  handleSaveProject: () => Promise<void>;
  handleExportReport: (format: "pdf" | "docx") => Promise<void>;
  handleExportJson: () => void;
  handleImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleImportFloorplan: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleImportFloorplanFile: (file: File) => Promise<void>;
  handleStartupFloorplanFile: (file: File) => Promise<void>;
  handleRemoveFloorplan: () => void;
  handleImportPdfFloorplan: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleSaveCatalogItem: (payload: Omit<CameraCatalogItem, "id"> & { id?: string }) => Promise<void>;
  handleDeleteCatalogItem: (id: string) => Promise<void>;
  handleImportCatalogCsv: (csvText: string) => Promise<void>;
}

export function useWorkspacePersistence({ scene, setScene, activePovCameraId, clientAnalyses, canvas2dRef, viewport3dRef, onLoadScene, applyMutation, notifyToast: externalNotifyToast,
}: UseWorkspacePersistenceOptions): UseWorkspacePersistenceResult {
  const [mounted, setMounted] = useState(false);
  const [catalog, setCatalog] = useState<CameraCatalogItem[]>(DEFAULT_LOCAL_CATALOG);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);

  // Modal de arranque y estado de proyecto
  const [isStartupModalOpen, setIsStartupModalOpen] = useState(true);
  const [isProjectStarted, setIsProjectStarted] = useState(false);
  const [savedProjectAvailable, setSavedProjectAvailable] = useState<ProjectSceneState | null>(null);

  // Estado de persistencia remota (MySQL / Node.js)
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);

  // Estado de salud de los microservicios backend y análisis autoritativo
  const [backendHealth, setBackendHealth] = useState<{
    nodeOnline: boolean;
    pythonOnline: boolean;
  }>({ nodeOnline: false, pythonOnline: false });
  const [backendAnalyses, setBackendAnalyses] = useState<
    Record<string, CameraAnalysisResult> | null
  >(null);

  const activeAnalyses = backendAnalyses ?? clientAnalyses;

  // Formato de exportación activo y sistema de toasts
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "docx" | null>(null);
  const [internalToast, setInternalToast] = useState<string | null>(null);

  const notifyToast = useCallback(
    (msg: string) => {
      if (externalNotifyToast) {
        externalNotifyToast(msg);
      } else {
        setInternalToast(msg);
        setTimeout(() => {
          setInternalToast((curr) => (curr === msg ? null : curr));
        }, 4200);
      }
    },
    [externalNotifyToast]
  );

  // Hook de auto-guardado en localStorage con debounce
  useProjectStorage(scene, activePovCameraId, isProjectStarted);

  // Inicialización de sesión y conexión con microservicios
  useEffect(() => {
    setMounted(true);
    const stored = loadSavedProjectFromStorage();

    if (stored.hasStarted && stored.scene) {
      const camId = stored.activePovCameraId ?? stored.scene.cameras[0]?.id ?? null;
      onLoadScene(stored.scene, camId, false);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
    } else {
      setSavedProjectAvailable(stored.scene);
      setIsStartupModalOpen(true);
      onLoadScene(createEmptyProject(), null, true);
    }

    (async () => {
      const [health, remoteCatalog] = await Promise.all([
        CctvApiFacade.checkBackendStatus(),
        CctvApiFacade.fetchCatalog(),
      ]);
      setBackendHealth(health);
      setCatalog(remoteCatalog);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Verificación autoritativa periódica con backend-python
  useEffect(() => {
    if (!mounted || !backendHealth.pythonOnline || scene.cameras.length === 0) {
      setBackendAnalyses(null);
      return;
    }

    const timer = setTimeout(async () => {
      const remote = await CctvApiFacade.analyzeSceneOnBackend(
        scene.cameras,
        scene.walls,
        scene.objects
      );
      if (remote) {
        setBackendAnalyses(remote);
      }
    }, 240);

    return () => clearTimeout(timer);
  }, [mounted, backendHealth.pythonOnline, scene.cameras, scene.walls, scene.objects]);

  // Manejadores de inicialización de proyecto
  const handleSelectCleanProject = useCallback(() => {
    const clean = createEmptyProject();
    onLoadScene(clean, null, true);
    setIsProjectStarted(true);
    setIsStartupModalOpen(false);
    saveProjectToStorage(clean, null);
    notifyToast("Proyecto limpio iniciado.");
    setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
  }, [onLoadScene, notifyToast, canvas2dRef]);

  const handleSelectDemoProject = useCallback(() => {
    const demo = createInitialDemoProject();
    onLoadScene(demo, "cam-01", true);
    setIsProjectStarted(true);
    setIsStartupModalOpen(false);
    saveProjectToStorage(demo, "cam-01");
    notifyToast("Proyecto de ejemplo cargado.");
    setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
  }, [onLoadScene, notifyToast, canvas2dRef]);

  const handleResumeSavedProject = useCallback(() => {
    const stored = loadSavedProjectFromStorage();
    if (stored.scene) {
      const camId = stored.activePovCameraId ?? stored.scene.cameras[0]?.id ?? null;
      onLoadScene(stored.scene, camId, false);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
      notifyToast("Sesión previa restaurada exitosamente.");
      setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
    }
  }, [onLoadScene, notifyToast, canvas2dRef]);

  // Guardado de proyecto en Base de Datos (Node.js API)
  const handleSaveProject = useCallback(async () => {
    try {
      setIsSavingProject(true);
      const projectId = await CctvApiFacade.saveProjectToServer(scene, savedProjectId ?? undefined);
      setSavedProjectId(projectId);
      notifyToast(`Proyecto '${scene.projectName}' guardado correctamente en MySQL.`);
    } catch (err) {
      notifyToast(`Error al guardar: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSavingProject(false);
    }
  }, [scene, savedProjectId, notifyToast]);

  // Exportación de informes técnicos (PDF / Word)
  const handleExportReport = useCallback(
    async (format: "pdf" | "docx") => {
      try {
        setExportingFormat(format);
        notifyToast(
          `Capturando plano 2D general y vistas 3D POV de ${scene.cameras.length} cámaras para informe ${format.toUpperCase()}...`
        );
        const plan2dDataUrl = canvas2dRef.current?.captureFullPlanDataUrl() ?? null;
        const povMap = (await viewport3dRef.current?.captureAllCameraPovs()) ?? {};

        await CctvApiFacade.downloadEngineeringReport({
          format,
          scene,
          plan2dDataUrl,
          cameraPayloads: scene.cameras.map((cam) => ({
            camera: cam,
            analysis: activeAnalyses[cam.id] ?? clientAnalyses[cam.id],
            povSnapshotDataUrl: povMap[cam.id] ?? null,
          })),
        });
        notifyToast(`Informe ${format.toUpperCase()} descargado con éxito.`);
      } catch (err) {
        notifyToast(
          `Error generando informe: ${err instanceof Error ? err.message : String(err)}`
        );
      } finally {
        setExportingFormat(null);
      }
    },
    [scene, canvas2dRef, viewport3dRef, activeAnalyses, clientAnalyses, notifyToast]
  );

  // Exportación e Importación de proyectos en JSON
  const handleExportJson = useCallback(() => {
    const jsonStr = JSON.stringify(scene, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${scene.projectName.toLowerCase().replace(/\s+/g, "_") || "proyecto_cctv"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notifyToast("Proyecto descargado en formato JSON.");
  }, [scene, notifyToast]);

  const handleImportJson = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target?.result as string) as ProjectSceneState;
          if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.walls)) {
            parsed.globalOffset3D = normalizeGlobalOffset3D(parsed.globalOffset3D);
            applyMutation(
              `Importar proyecto '${parsed.projectName ?? file.name}'`,
              () => parsed
            );
            notifyToast("Proyecto cargado exitosamente.");
            setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
          }
        } catch {
          notifyToast("El archivo JSON no es válido.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [applyMutation, notifyToast, canvas2dRef]
  );

  // Carga e Importación de plano arquitectónico multi-formato (PDF, PNG, JPG, JPEG, WEBP, BMP)
  const handleImportFloorplanFile = useCallback(
    async (file: File) => {
      if (!FloorplanLoader.isSupportedFile(file)) {
        notifyToast(
          `Formato '${file.name}' no compatible. Sube un documento PDF o imagen (PNG, JPG, WEBP).`
        );
        return;
      }

      try {
        const isPdf =
          file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        notifyToast(
          isPdf
            ? "Rasterizando plano arquitectónico PDF mediante motor Python..."
            : `Cargando imagen de plano arquitectónico '${file.name}'...`
        );

        const res = await FloorplanLoader.loadFromFile(file);
        applyMutation(
          `Cargar plano arquitectónico (${res.format.toUpperCase()}): ${res.filename}`,
          (draft) => {
            draft.floorPlan.dataUrl = res.dataUrl;
            draft.floorPlan.widthPx = res.width;
            draft.floorPlan.heightPx = res.height;
            draft.floorPlan.name = res.filename;
            return draft;
          }
        );

        notifyToast(
          `Plano ${res.format === "pdf" ? "PDF" : "imagen"} cargado con éxito (${res.width}x${res.height} px).`
        );
        setTimeout(() => canvas2dRef.current?.fitToScreen(), 100);
      } catch (err) {
        notifyToast(
          `Error cargando plano: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    },
    [applyMutation, notifyToast, canvas2dRef]
  );

  const handleImportFloorplan = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await handleImportFloorplanFile(file);
      e.target.value = "";
    },
    [handleImportFloorplanFile]
  );

  const handleStartupFloorplanFile = useCallback(
    async (file: File) => {
      const clean = createEmptyProject();
      onLoadScene(clean, null, true);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
      saveProjectToStorage(clean, null);
      await handleImportFloorplanFile(file);
    },
    [onLoadScene, handleImportFloorplanFile]
  );

  const handleRemoveFloorplan = useCallback(() => {
    applyMutation("Remover plano arquitectónico", (draft) => {
      draft.floorPlan.dataUrl = "";
      draft.floorPlan.name = "Lienzo en Blanco (48m x 30m)";
      return draft;
    });
    notifyToast("Plano arquitectónico removido del proyecto.");
  }, [applyMutation, notifyToast]);

  // Sincronización del catálogo
  const handleSaveCatalogItem = useCallback(
    async (payload: Omit<CameraCatalogItem, "id"> & { id?: string }) => {
      let savedItem: CameraCatalogItem;
      if (backendHealth.nodeOnline) {
        const res = await CctvApiFacade.saveCatalogItem(payload);
        savedItem = res.item;
        const refreshed = await CctvApiFacade.fetchCatalog();
        setCatalog(refreshed);
      } else {
        savedItem = {
          ...payload,
          id: payload.id ?? `cat-${Date.now().toString(36)}`,
        };
        setCatalog((prev) => {
          const exists = prev.some((x) => x.id === savedItem.id);
          return exists
            ? prev.map((x) => (x.id === savedItem.id ? savedItem : x))
            : [...prev, savedItem];
        });
      }

      const parsedLens = parseLensSpec(savedItem.lensSpec);
      setBackendAnalyses(null);
      setScene((prev) => {
        const next = structuredClone(prev);
        for (const cam of next.cameras) {
          if (cam.catalogId === savedItem.id) {
            cam.brand = savedItem.brand;
            cam.model = savedItem.model;
            cam.megapixels = savedItem.megapixels;
            cam.sensorWidthMm = savedItem.sensorWidthMm;
            cam.sensorHeightMm = savedItem.sensorHeightMm;
            cam.lensSpec = savedItem.lensSpec;
            if (cam.focalLengthMm < parsedLens.minMm || cam.focalLengthMm > parsedLens.maxMm) {
              cam.focalLengthMm = savedItem.defaultFocalMm || parsedLens.minMm;
            }
          }
        }
        return next;
      });
    },
    [backendHealth.nodeOnline, setScene]
  );

  const handleDeleteCatalogItem = useCallback(
    async (id: string) => {
      if (backendHealth.nodeOnline) {
        await CctvApiFacade.deleteCatalogItem(id);
        setCatalog(await CctvApiFacade.fetchCatalog());
      } else {
        setCatalog((prev) => prev.filter((x) => x.id !== id));
      }
    },
    [backendHealth.nodeOnline]
  );

  const handleImportCatalogCsv = useCallback(
    async (csvText: string) => {
      if (backendHealth.nodeOnline) {
        await CctvApiFacade.importCatalogCsv(csvText);
        setCatalog(await CctvApiFacade.fetchCatalog());
      }
    },
    [backendHealth.nodeOnline]
  );

  return {
    catalog, setCatalog, isCatalogOpen, setIsCatalogOpen, isStartupModalOpen, setIsStartupModalOpen, isProjectStarted, setIsProjectStarted, savedProjectAvailable, savedProjectId, isSavingProject, backendHealth, backendAnalyses, setBackendAnalyses, activeAnalyses, exportingFormat, toast: internalToast, notifyToast, handleSelectCleanProject, handleSelectDemoProject, handleResumeSavedProject, handleSaveProject, handleExportReport, handleExportJson, handleImportJson, handleImportFloorplan, handleImportFloorplanFile, handleStartupFloorplanFile, handleRemoveFloorplan, handleImportPdfFloorplan: handleImportFloorplan, handleSaveCatalogItem, handleDeleteCatalogItem, handleImportCatalogCsv,
  };
}
