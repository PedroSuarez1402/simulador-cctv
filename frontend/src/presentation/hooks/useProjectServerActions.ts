/**
 * Capa de Presentación: Custom Hook useProjectServerActions
 * Responsabilidad Única (SRP): Gestionar el guardado remoto en MySQL (`SaveProjectModal`),
 * renombrado inline, control de versiones optimista (`expectedVersion` + modal `409`),
 * acciones protegidas por cambios sin guardar y delegación de exportación a `useProjectExportActions`.
 */
import React, { useCallback, useState } from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  ProjectSceneState,
  SceneObjectCatalogItem,
} from "@/domain/types";
import {
  CctvApiFacade,
  ProjectVersionConflictError,
} from "@/infrastructure/api/CctvApiFacade";
import {
  saveRemoteProjectIdToStorage,
  saveRemoteProjectVersionToStorage,
  saveUnsavedChangesFlag,
} from "@/presentation/hooks/useProjectStorage";
import {
  isPlaceholderAuthor,
  useProjectExportActions,
} from "@/presentation/hooks/useProjectExportActions";
import { Canvas2DViewportHandle } from "@/presentation/components/Canvas2DViewport";
import { Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";

export { isPlaceholderAuthor };

export type PendingGuardedAction =
  | { kind: "new_project" }
  | { kind: "load_demo" }
  | { kind: "open_saved_projects" }
  | { kind: "import_json"; file: File };

export interface VersionConflictState {
  projectId: string;
  projectName: string;
  currentVersion: number;
  expectedVersion: number;
}

export interface UseProjectServerActionsOptions {
  userId: string | number | null | undefined;
  resolvedAuthor: string;
  scene: ProjectSceneState;
  setScene: React.Dispatch<React.SetStateAction<ProjectSceneState>>;
  savedProjectId: string | null;
  setSavedProjectId: (id: string | null) => void;
  savedProjectVersion: number | null;
  setSavedProjectVersion: (version: number | null) => void;
  hasUnsavedChanges: boolean;
  setHasUnsavedChanges: React.Dispatch<React.SetStateAction<boolean>>;
  setIsProjectStarted: (started: boolean) => void;
  setIsStartupModalOpen: (open: boolean) => void;
  setIsSavedProjectsModalOpen: (open: boolean) => void;
  onSelectDemoProjectImmediate: () => void;
  onReloadProjectFromServer: (projectId: string) => Promise<boolean>;
  catalog?: CameraCatalogItem[];
  objectsCatalog?: SceneObjectCatalogItem[];
  activeAnalyses: Record<string, CameraAnalysisResult>;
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
  notifyToast: (msg: string) => void;
}

export function useProjectServerActions({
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
  onSelectDemoProjectImmediate,
  onReloadProjectFromServer,
  catalog,
  objectsCatalog,
  activeAnalyses,
  clientAnalyses,
  canvas2dRef,
  viewport3dRef,
  onLoadScene,
  applyMutation,
  notifyToast,
}: UseProjectServerActionsOptions) {
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [isSaveProjectModalOpen, setIsSaveProjectModalOpen] = useState(false);
  const [saveProjectModalMode, setSaveProjectModalMode] = useState<"save_new" | "save_as">(
    "save_new"
  );
  const [resumeGuardedAfterModal, setResumeGuardedAfterModal] = useState(false);
  const [pendingGuardedAction, setPendingGuardedAction] = useState<PendingGuardedAction | null>(
    null
  );
  const [versionConflict, setVersionConflict] = useState<VersionConflictState | null>(null);

  const exportActions = useProjectExportActions({
    userId,
    resolvedAuthor,
    scene,
    hasUnsavedChanges,
    setSavedProjectId,
    setSavedProjectVersion,
    setHasUnsavedChanges,
    setIsProjectStarted,
    setIsStartupModalOpen,
    onRequestImportConfirm: (file) => setPendingGuardedAction({ kind: "import_json", file }),
    catalog,
    objectsCatalog,
    activeAnalyses,
    clientAnalyses,
    canvas2dRef,
    viewport3dRef,
    onLoadScene,
    notifyToast,
  });

  const persistSceneToMysql = useCallback(
    async (
      targetScene: ProjectSceneState,
      targetId?: string | null,
      targetExpectedVersion?: number | null
    ): Promise<boolean> => {
      try {
        setIsSavingProject(true);
        const sceneWithAuthor: ProjectSceneState = {
          ...targetScene,
          author: isPlaceholderAuthor(targetScene.author) ? resolvedAuthor : targetScene.author,
        };
        const saved = await CctvApiFacade.saveProjectToServer(
          sceneWithAuthor,
          targetId ?? undefined,
          targetExpectedVersion ?? undefined
        );
        setScene((prev) => ({
          ...prev,
          projectName: saved.name,
          author: saved.author || sceneWithAuthor.author,
          notes: sceneWithAuthor.notes,
          floorPlan: saved.floorPlanDataUrl
            ? { ...prev.floorPlan, dataUrl: saved.floorPlanDataUrl }
            : prev.floorPlan,
        }));
        setSavedProjectId(saved.id);
        setSavedProjectVersion(saved.version);
        saveRemoteProjectIdToStorage(userId, saved.id);
        saveRemoteProjectVersionToStorage(userId, saved.version);
        setHasUnsavedChanges(false);
        saveUnsavedChangesFlag(userId, false);
        setVersionConflict(null);
        notifyToast(`Proyecto '${saved.name}' (v${saved.version}) guardado en MySQL.`);
        return true;
      } catch (err) {
        if (err instanceof ProjectVersionConflictError && targetId) {
          setIsSaveProjectModalOpen(false);
          setVersionConflict({
            projectId: targetId,
            projectName: targetScene.projectName,
            currentVersion: err.currentVersion,
            expectedVersion: err.expectedVersion,
          });
          return false;
        }
        notifyToast(`Error al guardar: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      } finally {
        setIsSavingProject(false);
      }
    },
    [
      userId,
      resolvedAuthor,
      setScene,
      setSavedProjectId,
      setSavedProjectVersion,
      setHasUnsavedChanges,
      notifyToast,
    ]
  );

  const executeGuardedAction = useCallback(
    (action: PendingGuardedAction) => {
      if (action.kind === "new_project") setIsStartupModalOpen(true);
      else if (action.kind === "load_demo") onSelectDemoProjectImmediate();
      else if (action.kind === "open_saved_projects") setIsSavedProjectsModalOpen(true);
      else if (action.kind === "import_json") exportActions.loadProjectFromJsonFile(action.file);
    },
    [
      setIsStartupModalOpen,
      onSelectDemoProjectImmediate,
      setIsSavedProjectsModalOpen,
      exportActions,
    ]
  );

  const handleSaveProject = useCallback(async (): Promise<boolean> => {
    if (!savedProjectId) {
      setSaveProjectModalMode("save_new");
      setResumeGuardedAfterModal(false);
      setIsSaveProjectModalOpen(true);
      return false;
    }
    return persistSceneToMysql(scene, savedProjectId, savedProjectVersion);
  }, [savedProjectId, savedProjectVersion, scene, persistSceneToMysql]);

  const handleRequestSaveAs = useCallback(() => {
    setSaveProjectModalMode("save_as");
    setResumeGuardedAfterModal(false);
    setIsSaveProjectModalOpen(true);
  }, []);

  const handleInlineRenameProject = useCallback(
    async (newName: string) => {
      const cleanName = newName.trim();
      if (!cleanName || cleanName === scene.projectName.trim()) return;
      const wasCleanSaved = Boolean(savedProjectId) && !hasUnsavedChanges;
      applyMutation(`Renombrar proyecto a '${cleanName}'`, (draft) => {
        draft.projectName = cleanName;
        return draft;
      });
      if (wasCleanSaved && savedProjectId) {
        await persistSceneToMysql(
          { ...scene, projectName: cleanName },
          savedProjectId,
          savedProjectVersion
        );
      }
    },
    [
      scene,
      savedProjectId,
      savedProjectVersion,
      hasUnsavedChanges,
      applyMutation,
      persistSceneToMysql,
    ]
  );

  const handleConfirmSaveModal = useCallback(
    async ({ projectName, notes }: { projectName: string; notes: string }) => {
      const nextScene: ProjectSceneState = {
        ...scene,
        projectName,
        notes,
        author: isPlaceholderAuthor(scene.author) ? resolvedAuthor : scene.author,
      };
      const isSaveAs = saveProjectModalMode === "save_as";
      const targetId = isSaveAs ? null : savedProjectId;
      const targetExpectedVersion = isSaveAs ? null : savedProjectVersion;
      const ok = await persistSceneToMysql(nextScene, targetId, targetExpectedVersion);
      if (!ok) return;

      setIsSaveProjectModalOpen(false);
      if (resumeGuardedAfterModal && pendingGuardedAction) {
        const actionToRun = pendingGuardedAction;
        setPendingGuardedAction(null);
        setResumeGuardedAfterModal(false);
        executeGuardedAction(actionToRun);
      }
    },
    [
      scene,
      resolvedAuthor,
      saveProjectModalMode,
      savedProjectId,
      savedProjectVersion,
      persistSceneToMysql,
      resumeGuardedAfterModal,
      pendingGuardedAction,
      executeGuardedAction,
    ]
  );

  const handleSaveAndContinue = useCallback(async () => {
    if (!pendingGuardedAction) return;
    if (!savedProjectId) {
      setSaveProjectModalMode("save_new");
      setResumeGuardedAfterModal(true);
      setIsSaveProjectModalOpen(true);
      return;
    }
    const savedOk = await persistSceneToMysql(scene, savedProjectId, savedProjectVersion);
    if (!savedOk) return;
    const actionToRun = pendingGuardedAction;
    setPendingGuardedAction(null);
    executeGuardedAction(actionToRun);
  }, [
    pendingGuardedAction,
    savedProjectId,
    savedProjectVersion,
    persistSceneToMysql,
    scene,
    executeGuardedAction,
  ]);

  const handleDiscardAndContinue = useCallback(() => {
    if (!pendingGuardedAction) return;
    const actionToRun = pendingGuardedAction;
    setPendingGuardedAction(null);
    setHasUnsavedChanges(false);
    saveUnsavedChangesFlag(userId, false);
    executeGuardedAction(actionToRun);
  }, [userId, pendingGuardedAction, setHasUnsavedChanges, executeGuardedAction]);

  const handleResolveConflictSaveAsCopy = useCallback(() => {
    setVersionConflict(null);
    setSaveProjectModalMode("save_as");
    setResumeGuardedAfterModal(Boolean(pendingGuardedAction));
    setIsSaveProjectModalOpen(true);
  }, [pendingGuardedAction]);

  const handleResolveConflictLoadLatest = useCallback(async () => {
    if (!versionConflict) return;
    const targetId = versionConflict.projectId;
    const loaded = await onReloadProjectFromServer(targetId);
    if (loaded) {
      setVersionConflict(null);
      setPendingGuardedAction(null);
    }
  }, [versionConflict, onReloadProjectFromServer]);

  return {
    isSavingProject,
    isSaveProjectModalOpen,
    saveProjectModalMode,
    closeSaveProjectModal: () => {
      setIsSaveProjectModalOpen(false);
      setResumeGuardedAfterModal(false);
    },
    pendingGuardedAction,
    setPendingGuardedAction,
    versionConflict,
    handleDismissVersionConflict: () => setVersionConflict(null),
    handleResolveConflictSaveAsCopy,
    handleResolveConflictLoadLatest,
    exportingFormat: exportActions.exportingFormat,
    handleSaveProject,
    handleRequestSaveAs,
    handleInlineRenameProject,
    handleConfirmSaveModal,
    handleSaveAndContinue,
    handleDiscardAndContinue,
    handleCancelGuardedAction: () => setPendingGuardedAction(null),
    handleExportReport: exportActions.handleExportReport,
    handleExportJson: exportActions.handleExportJson,
    handleImportJson: exportActions.handleImportJson,
  };
}
