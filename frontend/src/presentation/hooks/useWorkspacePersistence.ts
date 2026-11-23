/**
 * Capa de Presentación: Custom Hook useWorkspacePersistence
 * Responsabilidad Única (SRP): Encapsular la persistencia en almacenamiento local y en servidor,
 * la importación/exportación de archivos (PDF, Word, JSON), la sincronización del catálogo
 * y la comunicación con los microservicios backend (Node.js y Python).
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  ProjectSceneState,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";
import { createEmptyProject, createInitialDemoProject } from "@/domain/demo/DemoProjectFactory";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { FloorplanLoader } from "@/infrastructure/floorplan/FloorplanLoader";
import {
  loadSavedProjectFromStorage,
  saveProjectToStorage,
  saveRemoteProjectIdToStorage,
  saveUnsavedChangesFlag,
  useProjectStorage,
} from "@/presentation/hooks/useProjectStorage";
import { Canvas2DViewportHandle } from "@/presentation/components/Canvas2DViewport";
import { Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";

export type PendingGuardedAction =
  | { kind: "new_project" }
  | { kind: "load_demo" }
  | { kind: "open_saved_projects" }
  | { kind: "import_json"; file: File };

export interface UseWorkspacePersistenceOptions {
  userId: string | number | null | undefined;
  scene: ProjectSceneState;
  setScene: React.Dispatch<React.SetStateAction<ProjectSceneState>>;
  activePovCameraId: string | null;
  hasUnsavedChanges: boolean;
  setHasUnsavedChanges: React.Dispatch<React.SetStateAction<boolean>>;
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
  sceneObjectsCatalog: SceneObjectCatalogItem[];
  setSceneObjectsCatalog: React.Dispatch<React.SetStateAction<SceneObjectCatalogItem[]>>;
  flushDraftBeforeNavigation: () => void;
  isCatalogOpen: boolean;
  setIsCatalogOpen: (isOpen: boolean) => void;
  isStartupModalOpen: boolean;
  setIsStartupModalOpen: (isOpen: boolean) => void;
  isSavedProjectsModalOpen: boolean;
  setIsSavedProjectsModalOpen: (isOpen: boolean) => void;
  isProjectStarted: boolean;
  setIsProjectStarted: (isStarted: boolean) => void;
  savedProjectAvailable: ProjectSceneState | null;
  savedProjectId: string | null;
  isSavingProject: boolean;
  hasUnsavedChanges: boolean;
  pendingGuardedAction: PendingGuardedAction | null;
  backendHealth: { nodeOnline: boolean; pythonOnline: boolean };
  backendAnalyses: Record<string, CameraAnalysisResult> | null;
  setBackendAnalyses: React.Dispatch<
    React.SetStateAction<Record<string, CameraAnalysisResult> | null>
  >;
  activeAnalyses: Record<string, CameraAnalysisResult>;
  exportingFormat: "pdf" | "docx" | null;
  toast: string | null;
  notifyToast: (msg: string) => void;
  requestNewProject: () => void;
  requestSelectDemoProject: () => void;
  requestOpenSavedProjects: () => void;
  handleOpenSavedProjectsFromStartup: () => void;
  handleOpenSavedProjectFromServer: (projectId: string) => Promise<boolean>;
  handleSavedProjectDeleted: (deletedProjectId: string) => void;
  handleSaveAndContinue: () => Promise<void>;
  handleDiscardAndContinue: () => void;
  handleCancelGuardedAction: () => void;
  handleSelectCleanProject: () => void;
  handleSelectDemoProject: () => void;
  handleResumeSavedProject: () => void;
  handleSaveProject: () => Promise<boolean>;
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

export function useWorkspacePersistence({
  userId,
  scene,
  setScene,
  activePovCameraId,
  hasUnsavedChanges,
  setHasUnsavedChanges,
  clientAnalyses,
  canvas2dRef,
  viewport3dRef,
  onLoadScene,
  applyMutation,
  notifyToast: externalNotifyToast,
}: UseWorkspacePersistenceOptions): UseWorkspacePersistenceResult {
  const [mounted, setMounted] = useState(false);
  const [catalog, setCatalog] = useState<CameraCatalogItem[]>(DEFAULT_LOCAL_CATALOG);
  const [sceneObjectsCatalog, setSceneObjectsCatalog] = useState<SceneObjectCatalogItem[]>(
    DEFAULT_LOCAL_SCENE_OBJECT_CATALOG
  );
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);

  // Modal de arranque, gestor de proyectos guardados y estado de proyecto
  const [isStartupModalOpen, setIsStartupModalOpen] = useState(true);
  const [isSavedProjectsModalOpen, setIsSavedProjectsModalOpen] = useState(false);
  const [isProjectStarted, setIsProjectStarted] = useState(false);
  const [savedProjectAvailable, setSavedProjectAvailable] = useState<ProjectSceneState | null>(null);

  // Estado de persistencia remota (MySQL / Node.js) y guardia de cambios sin guardar
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [pendingGuardedAction, setPendingGuardedAction] = useState<PendingGuardedAction | null>(
    null
  );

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

  // Hook de auto-guardado en localStorage aislado por usuario (incluye bandera de cambios pendientes)
  useProjectStorage(userId, scene, activePovCameraId, isProjectStarted, hasUnsavedChanges);

  // Sincronizar inmediatamente la bandera hasUnsavedChanges en localStorage ante recargas (F5)
  useEffect(() => {
    if (!isProjectStarted || !userId) return;
    saveUnsavedChangesFlag(userId, hasUnsavedChanges);
  }, [userId, hasUnsavedChanges, isProjectStarted]);

  // Inicialización de sesión aislada por usuario y conexión con microservicios
  useEffect(() => {
    setMounted(true);
    const stored = loadSavedProjectFromStorage(userId);

    if (stored.hasStarted && stored.scene) {
      const camId = stored.activePovCameraId ?? stored.scene.cameras[0]?.id ?? null;
      onLoadScene(stored.scene, camId, false);
      setSavedProjectId(stored.savedProjectId);
      setHasUnsavedChanges(stored.hasUnsavedChanges);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
    } else {
      setSavedProjectAvailable(stored.scene);
      setSavedProjectId(null);
      setIsStartupModalOpen(true);
      onLoadScene(createEmptyProject(), null, true);
      setHasUnsavedChanges(false);
    }

    (async () => {
      const [health, remoteCatalog, remoteObjectsCatalog] = await Promise.all([
        CctvApiFacade.checkBackendStatus(),
        CctvApiFacade.fetchCatalog(),
        CctvApiFacade.fetchSceneObjectCatalog(),
      ]);
      setBackendHealth(health);
      setCatalog(remoteCatalog);
      setSceneObjectsCatalog(remoteObjectsCatalog);
    })();
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const flushDraftBeforeNavigation = useCallback(() => {
    if (!userId || !isProjectStarted) return;
    saveProjectToStorage(userId, scene, activePovCameraId, hasUnsavedChanges);
  }, [userId, isProjectStarted, scene, activePovCameraId, hasUnsavedChanges]);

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
    setSavedProjectId(null);
    saveRemoteProjectIdToStorage(userId, null);
    setHasUnsavedChanges(false);
    setIsProjectStarted(true);
    setIsStartupModalOpen(false);
    saveProjectToStorage(userId, clean, null, false);
    notifyToast("Proyecto limpio iniciado.");
    setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
  }, [userId, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]);

  const handleSelectDemoProject = useCallback(() => {
    const demo = createInitialDemoProject();
    onLoadScene(demo, "cam-01", true);
    setSavedProjectId(null);
    saveRemoteProjectIdToStorage(userId, null);
    setHasUnsavedChanges(false);
    setIsProjectStarted(true);
    setIsStartupModalOpen(false);
    saveProjectToStorage(userId, demo, "cam-01", false);
    notifyToast("Proyecto de ejemplo cargado.");
    setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
  }, [userId, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]);

  const handleResumeSavedProject = useCallback(() => {
    const stored = loadSavedProjectFromStorage(userId);
    if (stored.scene) {
      const camId = stored.activePovCameraId ?? stored.scene.cameras[0]?.id ?? null;
      onLoadScene(stored.scene, camId, false);
      setSavedProjectId(stored.savedProjectId);
      setHasUnsavedChanges(stored.hasUnsavedChanges);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
      notifyToast("Sesión previa restaurada exitosamente.");
      setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
    }
  }, [userId, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]);

  // Guardado de proyecto en Base de Datos (Node.js API)
  const handleSaveProject = useCallback(async (): Promise<boolean> => {
    try {
      setIsSavingProject(true);
      const projectId = await CctvApiFacade.saveProjectToServer(scene, savedProjectId ?? undefined);
      setSavedProjectId(projectId);
      saveRemoteProjectIdToStorage(userId, projectId);
      setHasUnsavedChanges(false);
      saveUnsavedChangesFlag(userId, false);
      notifyToast(`Proyecto '${scene.projectName}' guardado correctamente en MySQL.`);
      return true;
    } catch (err) {
      notifyToast(`Error al guardar: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    } finally {
      setIsSavingProject(false);
    }
  }, [userId, scene, savedProjectId, setHasUnsavedChanges, notifyToast]);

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

  const loadProjectFromJsonFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target?.result as string) as ProjectSceneState;
          if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.walls)) {
            parsed.globalOffset3D = normalizeGlobalOffset3D(parsed.globalOffset3D);
            const camId = parsed.cameras[0]?.id ?? null;
            onLoadScene(parsed, camId, true);
            setSavedProjectId(null);
            saveRemoteProjectIdToStorage(userId, null);
            setHasUnsavedChanges(false);
            setIsProjectStarted(true);
            setIsStartupModalOpen(false);
            saveProjectToStorage(userId, parsed, camId, false);
            notifyToast("Proyecto cargado exitosamente.");
            setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
          } else {
            notifyToast("El archivo JSON no tiene una estructura de proyecto válida.");
          }
        } catch {
          notifyToast("El archivo JSON no es válido.");
        }
      };
      reader.readAsText(file);
    },
    [userId, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]
  );

  const handleImportJson = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;

      if (hasUnsavedChanges) {
        setPendingGuardedAction({ kind: "import_json", file });
        return;
      }
      loadProjectFromJsonFile(file);
    },
    [hasUnsavedChanges, loadProjectFromJsonFile]
  );

  // Guardia de cambios sin guardar (Unsaved Changes Guard)
  const executeGuardedAction = useCallback(
    (action: PendingGuardedAction) => {
      if (action.kind === "new_project") {
        setIsStartupModalOpen(true);
      } else if (action.kind === "load_demo") {
        handleSelectDemoProject();
      } else if (action.kind === "open_saved_projects") {
        setIsSavedProjectsModalOpen(true);
      } else if (action.kind === "import_json") {
        loadProjectFromJsonFile(action.file);
      }
    },
    [handleSelectDemoProject, loadProjectFromJsonFile]
  );

  const requestNewProject = useCallback(() => {
    if (hasUnsavedChanges) {
      setPendingGuardedAction({ kind: "new_project" });
      return;
    }
    setIsStartupModalOpen(true);
  }, [hasUnsavedChanges]);

  const requestSelectDemoProject = useCallback(() => {
    if (hasUnsavedChanges) {
      setPendingGuardedAction({ kind: "load_demo" });
      return;
    }
    handleSelectDemoProject();
  }, [hasUnsavedChanges, handleSelectDemoProject]);

  const requestOpenSavedProjects = useCallback(() => {
    if (hasUnsavedChanges) {
      setPendingGuardedAction({ kind: "open_saved_projects" });
      return;
    }
    setIsSavedProjectsModalOpen(true);
  }, [hasUnsavedChanges]);

  const handleOpenSavedProjectsFromStartup = useCallback(() => {
    setIsStartupModalOpen(false);
    setIsSavedProjectsModalOpen(true);
  }, []);

  const handleOpenSavedProjectFromServer = useCallback(
    async (projectId: string): Promise<boolean> => {
      try {
        const remote = await CctvApiFacade.fetchProjectById(projectId);
        const loadedScene: ProjectSceneState = {
          projectName: remote.name || "Proyecto CCTV",
          author: remote.author || "",
          organization: remote.organization || "",
          notes: remote.notes || "",
          floorPlan: {
            name: remote.floorPlan?.name ?? "Plano Base",
            dataUrl: remote.floorPlan?.dataUrl ?? null,
            widthPx: remote.floorPlan?.widthPx || 1200,
            heightPx: remote.floorPlan?.heightPx || 750,
            scalePxPerMeter: remote.floorPlan?.scalePxPerMeter || 25,
          },
          globalOffset3D: normalizeGlobalOffset3D(remote.globalOffset3D),
          cameras: Array.isArray(remote.cameras) ? remote.cameras : [],
          walls: Array.isArray(remote.walls) ? remote.walls : [],
          objects: Array.isArray(remote.objects) ? remote.objects : [],
        };

        const firstCamId = loadedScene.cameras[0]?.id ?? null;
        onLoadScene(loadedScene, firstCamId, true);
        setSavedProjectId(remote.id);
        saveRemoteProjectIdToStorage(userId, remote.id);
        setHasUnsavedChanges(false);
        saveUnsavedChangesFlag(userId, false);
        setIsProjectStarted(true);
        setIsStartupModalOpen(false);
        setIsSavedProjectsModalOpen(false);
        saveProjectToStorage(userId, loadedScene, firstCamId, false);
        notifyToast(`Proyecto '${loadedScene.projectName}' cargado desde MySQL.`);
        setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
        return true;
      } catch (err) {
        notifyToast(
          `Error al abrir proyecto: ${err instanceof Error ? err.message : String(err)}`
        );
        return false;
      }
    },
    [userId, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]
  );

  const handleSavedProjectDeleted = useCallback(
    (deletedProjectId: string) => {
      if (savedProjectId === deletedProjectId) {
        setSavedProjectId(null);
        saveRemoteProjectIdToStorage(userId, null);
      }
      notifyToast("Proyecto eliminado correctamente del servidor.");
    },
    [userId, savedProjectId, notifyToast]
  );

  const handleSaveAndContinue = useCallback(async () => {
    if (!pendingGuardedAction) return;
    const savedOk = await handleSaveProject();
    if (!savedOk) return;

    const actionToRun = pendingGuardedAction;
    setPendingGuardedAction(null);
    executeGuardedAction(actionToRun);
  }, [pendingGuardedAction, handleSaveProject, executeGuardedAction]);

  const handleDiscardAndContinue = useCallback(() => {
    if (!pendingGuardedAction) return;
    const actionToRun = pendingGuardedAction;
    setPendingGuardedAction(null);
    setHasUnsavedChanges(false);
    saveUnsavedChangesFlag(userId, false);
    executeGuardedAction(actionToRun);
  }, [userId, pendingGuardedAction, setHasUnsavedChanges, executeGuardedAction]);

  const handleCancelGuardedAction = useCallback(() => {
    setPendingGuardedAction(null);
  }, []);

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
      setSavedProjectId(null);
      saveRemoteProjectIdToStorage(userId, null);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
      saveProjectToStorage(userId, clean, null, false);
      await handleImportFloorplanFile(file);
    },
    [userId, onLoadScene, handleImportFloorplanFile]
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
    catalog,
    setCatalog,
    sceneObjectsCatalog,
    setSceneObjectsCatalog,
    flushDraftBeforeNavigation,
    isCatalogOpen,
    setIsCatalogOpen,
    isStartupModalOpen,
    setIsStartupModalOpen,
    isSavedProjectsModalOpen,
    setIsSavedProjectsModalOpen,
    isProjectStarted,
    setIsProjectStarted,
    savedProjectAvailable,
    savedProjectId,
    isSavingProject,
    hasUnsavedChanges,
    pendingGuardedAction,
    backendHealth,
    backendAnalyses,
    setBackendAnalyses,
    activeAnalyses,
    exportingFormat,
    toast: internalToast,
    notifyToast,
    requestNewProject,
    requestSelectDemoProject,
    requestOpenSavedProjects,
    handleOpenSavedProjectsFromStartup,
    handleOpenSavedProjectFromServer,
    handleSavedProjectDeleted,
    handleSaveAndContinue,
    handleDiscardAndContinue,
    handleCancelGuardedAction,
    handleSelectCleanProject,
    handleSelectDemoProject,
    handleResumeSavedProject,
    handleSaveProject,
    handleExportReport,
    handleExportJson,
    handleImportJson,
    handleImportFloorplan,
    handleImportFloorplanFile,
    handleStartupFloorplanFile,
    handleRemoveFloorplan,
    handleImportPdfFloorplan: handleImportFloorplan,
    handleSaveCatalogItem,
    handleDeleteCatalogItem,
    handleImportCatalogCsv,
  };
}
