/**
 * Capa de Presentación: Custom Hook useWorkspacePersistence
 * Responsabilidad Única (SRP): Coordinar el ciclo de vida de la sesión local por usuario,
 * salud de microservicios, arranque de proyecto y delegación cohesiva a hooks especializados
 * (`useCatalogPersistence`, `useFloorplanImport`, `useProjectServerActions`).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CameraAnalysisResult,
  ProjectSceneState,
  RemoteCctvProject,
} from "@/domain/types";
import { resolveCameraCategory } from "@/domain/optics/CameraMetadataResolver";
import { createEmptyProject, createInitialDemoProject } from "@/domain/demo/DemoProjectFactory";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { mapRemoteProjectToSceneState } from "@/infrastructure/api/ProjectApiClient";
import {
  loadSavedProjectFromStorage,
  saveProjectToStorage,
  saveRemoteProjectIdToStorage,
  saveRemoteProjectVersionToStorage,
  saveUnsavedChangesFlag,
  useProjectStorage,
} from "@/presentation/hooks/useProjectStorage";
import { useCatalogPersistence } from "@/presentation/hooks/useCatalogPersistence";
import { useFloorplanImport } from "@/presentation/hooks/useFloorplanImport";
import {
  isPlaceholderAuthor,
  PendingGuardedAction,
  useProjectServerActions,
} from "@/presentation/hooks/useProjectServerActions";
import { Canvas2DViewportHandle } from "@/presentation/components/Canvas2DViewport";
import { Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";

export type { PendingGuardedAction };

export interface UseWorkspacePersistenceOptions {
  userId: string | number | null | undefined;
  userName?: string | null;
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

export type UseWorkspacePersistenceResult = ReturnType<typeof useWorkspacePersistence>;

export function useWorkspacePersistence({
  userId,
  userName,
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
}: UseWorkspacePersistenceOptions) {
  const resolvedAuthor = userName?.trim() || "Ingeniería CCTV";

  const [mounted, setMounted] = useState(false);
  const [isStartupModalOpen, setIsStartupModalOpen] = useState(true);
  const [isSavedProjectsModalOpen, setIsSavedProjectsModalOpen] = useState(false);
  const [isProjectStarted, setIsProjectStarted] = useState(false);
  const [savedProjectAvailable, setSavedProjectAvailable] = useState<ProjectSceneState | null>(null);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [savedProjectVersion, setSavedProjectVersion] = useState<number | null>(null);

  const [backendHealth, setBackendHealth] = useState({ nodeOnline: false, pythonOnline: false });
  const [backendAnalyses, setBackendAnalyses] = useState<Record<string, CameraAnalysisResult> | null>(null);
  const [internalToast, setInternalToast] = useState<string | null>(null);

  const notifyToast = useCallback(
    (msg: string) => {
      if (externalNotifyToast) {
        externalNotifyToast(msg);
      } else {
        setInternalToast(msg);
        setTimeout(() => setInternalToast((curr) => (curr === msg ? null : curr)), 4200);
      }
    },
    [externalNotifyToast]
  );

  const catalogHooks = useCatalogPersistence({
    nodeOnline: backendHealth.nodeOnline,
    setScene,
    setBackendAnalyses,
  });

  const activeAnalyses = useMemo(() => {
    if (!backendAnalyses) return clientAnalyses;
    const merged: Record<string, CameraAnalysisResult> = { ...backendAnalyses };
    for (const cam of scene.cameras) {
      if (
        resolveCameraCategory(cam, catalogHooks.catalog) === "fisheye" &&
        clientAnalyses[cam.id]
      ) {
        merged[cam.id] = clientAnalyses[cam.id];
      }
    }
    return merged;
  }, [backendAnalyses, clientAnalyses, scene.cameras, catalogHooks.catalog]);

  const floorplanHooks = useFloorplanImport({
    userId,
    authorName: resolvedAuthor,
    applyMutation,
    onLoadScene,
    setSavedProjectId,
    setSavedProjectVersion,
    setIsProjectStarted,
    setIsStartupModalOpen,
    canvas2dRef,
    notifyToast,
  });

  const handleSelectCleanProject = useCallback(() => {
    const clean = createEmptyProject(resolvedAuthor);
    onLoadScene(clean, null, true);
    setSavedProjectId(null);
    setSavedProjectVersion(null);
    saveRemoteProjectIdToStorage(userId, null);
    saveRemoteProjectVersionToStorage(userId, null);
    setHasUnsavedChanges(false);
    setIsProjectStarted(true);
    setIsStartupModalOpen(false);
    saveProjectToStorage(userId, clean, null, false);
    notifyToast("Proyecto limpio iniciado.");
    setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
  }, [userId, resolvedAuthor, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]);

  const handleSelectDemoProject = useCallback(() => {
    const demo = createInitialDemoProject(resolvedAuthor);
    onLoadScene(demo, "cam-01", true);
    setSavedProjectId(null);
    setSavedProjectVersion(null);
    saveRemoteProjectIdToStorage(userId, null);
    saveRemoteProjectVersionToStorage(userId, null);
    setHasUnsavedChanges(false);
    setIsProjectStarted(true);
    setIsStartupModalOpen(false);
    saveProjectToStorage(userId, demo, "cam-01", false);
    notifyToast("Proyecto de ejemplo cargado.");
    setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
  }, [userId, resolvedAuthor, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]);

  const handleResumeSavedProject = useCallback(() => {
    const stored = loadSavedProjectFromStorage(userId);
    if (stored.scene) {
      const synced = isPlaceholderAuthor(stored.scene.author)
        ? { ...stored.scene, author: resolvedAuthor }
        : stored.scene;
      const camId = stored.activePovCameraId ?? synced.cameras[0]?.id ?? null;
      onLoadScene(synced, camId, false);
      setSavedProjectId(stored.savedProjectId);
      setSavedProjectVersion(stored.savedProjectVersion);
      setHasUnsavedChanges(stored.hasUnsavedChanges);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
      notifyToast("Sesión previa restaurada exitosamente.");
      setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
    }
  }, [userId, resolvedAuthor, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]);

  const handleOpenSavedProjectFromServer = useCallback(
    async (projectId: string): Promise<boolean> => {
      try {
        const remote = await CctvApiFacade.fetchProjectById(projectId);
        const loadedScene = mapRemoteProjectToSceneState(remote, resolvedAuthor);
        const remoteVersion = Number(remote.version ?? 1);
        const firstCamId = loadedScene.cameras[0]?.id ?? null;

        onLoadScene(loadedScene, firstCamId, true);
        setSavedProjectId(remote.id);
        setSavedProjectVersion(remoteVersion);
        saveRemoteProjectIdToStorage(userId, remote.id);
        saveRemoteProjectVersionToStorage(userId, remoteVersion);
        setHasUnsavedChanges(false);
        saveUnsavedChangesFlag(userId, false);
        setIsProjectStarted(true);
        setIsStartupModalOpen(false);
        setIsSavedProjectsModalOpen(false);
        saveProjectToStorage(userId, loadedScene, firstCamId, false);
        notifyToast(`Proyecto '${loadedScene.projectName}' (v${remoteVersion}) cargado desde MySQL.`);
        setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
        return true;
      } catch (err) {
        notifyToast(`Error al abrir proyecto: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    },
    [userId, resolvedAuthor, onLoadScene, setHasUnsavedChanges, notifyToast, canvas2dRef]
  );

  const serverActions = useProjectServerActions({
    userId,
    resolvedAuthor,
    scene,
    setScene,
    savedProjectId,
    setSavedProjectId,
    savedProjectVersion,
    setSavedProjectVersion,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    setIsProjectStarted,
    setIsStartupModalOpen,
    setIsSavedProjectsModalOpen,
    onSelectDemoProjectImmediate: handleSelectDemoProject,
    onReloadProjectFromServer: handleOpenSavedProjectFromServer,
    catalog: catalogHooks.catalog,
    objectsCatalog: catalogHooks.sceneObjectsCatalog,
    activeAnalyses,
    clientAnalyses,
    canvas2dRef,
    viewport3dRef,
    onLoadScene,
    applyMutation,
    notifyToast,
  });

  useProjectStorage(userId, scene, activePovCameraId, isProjectStarted, hasUnsavedChanges);

  useEffect(() => {
    if (!isProjectStarted || !userId) return;
    saveUnsavedChangesFlag(userId, hasUnsavedChanges);
  }, [userId, hasUnsavedChanges, isProjectStarted]);

  useEffect(() => {
    const realName = userName?.trim();
    if (!realName) return;
    setScene((prev) => (isPlaceholderAuthor(prev.author) ? { ...prev, author: realName } : prev));
  }, [userName, setScene]);

  useEffect(() => {
    setMounted(true);
    if (!userId) {
      setSavedProjectAvailable(null);
      setSavedProjectId(null);
      setSavedProjectVersion(null);
      setIsProjectStarted(false);
      setIsStartupModalOpen(true);
      onLoadScene(createEmptyProject(resolvedAuthor), null, true);
      setHasUnsavedChanges(false);
      return;
    }

    const stored = loadSavedProjectFromStorage(userId);
    if (stored.hasStarted && stored.scene) {
      const synced = isPlaceholderAuthor(stored.scene.author)
        ? { ...stored.scene, author: resolvedAuthor }
        : stored.scene;
      onLoadScene(synced, stored.activePovCameraId ?? synced.cameras[0]?.id ?? null, false);
      setSavedProjectId(stored.savedProjectId);
      setSavedProjectVersion(stored.savedProjectVersion);
      setHasUnsavedChanges(stored.hasUnsavedChanges);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
    } else {
      setSavedProjectAvailable(stored.scene);
      setSavedProjectId(null);
      setSavedProjectVersion(null);
      setIsProjectStarted(false);
      setIsStartupModalOpen(true);
      onLoadScene(createEmptyProject(resolvedAuthor), null, true);
      setHasUnsavedChanges(false);
    }

    (async () => {
      const [health, remoteCatalog, remoteObjectsCatalog] = await Promise.all([
        CctvApiFacade.checkBackendStatus(),
        CctvApiFacade.fetchCatalog(),
        CctvApiFacade.fetchSceneObjectCatalog(),
      ]);
      setBackendHealth(health);
      catalogHooks.setCatalog(remoteCatalog);
      catalogHooks.setSceneObjectsCatalog(remoteObjectsCatalog);
    })();
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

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
      if (remote) setBackendAnalyses(remote);
    }, 240);
    return () => clearTimeout(timer);
  }, [mounted, backendHealth.pythonOnline, scene.cameras, scene.walls, scene.objects]);

  return {
    ...catalogHooks,
    ...floorplanHooks,
    ...serverActions,
    flushDraftBeforeNavigation: () => {
      if (userId && isProjectStarted) {
        saveProjectToStorage(userId, scene, activePovCameraId, hasUnsavedChanges);
      }
    },
    isStartupModalOpen,
    setIsStartupModalOpen,
    isSavedProjectsModalOpen,
    setIsSavedProjectsModalOpen,
    isProjectStarted,
    setIsProjectStarted,
    savedProjectAvailable,
    savedProjectId,
    savedProjectVersion,
    hasUnsavedChanges,
    backendHealth,
    backendAnalyses,
    setBackendAnalyses,
    activeAnalyses,
    toast: internalToast,
    notifyToast,
    requestNewProject: () =>
      hasUnsavedChanges
        ? serverActions.setPendingGuardedAction({ kind: "new_project" })
        : setIsStartupModalOpen(true),
    requestSelectDemoProject: () =>
      hasUnsavedChanges
        ? serverActions.setPendingGuardedAction({ kind: "load_demo" })
        : handleSelectDemoProject(),
    requestOpenSavedProjects: () =>
      hasUnsavedChanges
        ? serverActions.setPendingGuardedAction({ kind: "open_saved_projects" })
        : setIsSavedProjectsModalOpen(true),
    handleOpenSavedProjectsFromStartup: () => {
      setIsStartupModalOpen(false);
      setIsSavedProjectsModalOpen(true);
    },
    handleOpenSavedProjectFromServer,
    handleSavedProjectDeleted: (deletedProjectId: string) => {
      if (savedProjectId === deletedProjectId) {
        setSavedProjectId(null);
        setSavedProjectVersion(null);
        saveRemoteProjectIdToStorage(userId, null);
        saveRemoteProjectVersionToStorage(userId, null);
      }
      notifyToast("Proyecto eliminado correctamente del servidor.");
    },
    handleSavedProjectDuplicated: (duplicated: RemoteCctvProject) => {
      notifyToast(`Proyecto duplicado como '${duplicated.name}' (v${duplicated.version ?? 1}).`);
    },
    handleSelectCleanProject,
    handleSelectDemoProject,
    handleResumeSavedProject,
  };
}
