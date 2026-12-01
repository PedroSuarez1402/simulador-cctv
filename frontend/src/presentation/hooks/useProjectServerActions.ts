/**
 * Capa de Presentación: Custom Hook useProjectServerActions
 * Responsabilidad Única (SRP): Gestionar el guardado remoto en MySQL (`SaveProjectModal`
 * para proyectos nuevos o "Guardar como..."), renombrado inline, carga/eliminación de
 * proyectos del servidor y exportación/importación de informes PDF/DOCX y JSON.
 */
import React, { useCallback, useState } from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  ProjectSceneState,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { buildProjectLprReportSummary } from "@/domain/optics/LprAnalysisEngine";
import { calculateNvrSizing } from "@/domain/sizing/NvrSizingCalculator";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import {
  saveProjectToStorage,
  saveRemoteProjectIdToStorage,
  saveUnsavedChangesFlag,
} from "@/presentation/hooks/useProjectStorage";
import { Canvas2DViewportHandle } from "@/presentation/components/Canvas2DViewport";
import { Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";

export type PendingGuardedAction =
  | { kind: "new_project" }
  | { kind: "load_demo" }
  | { kind: "open_saved_projects" }
  | { kind: "import_json"; file: File };

export const isPlaceholderAuthor = (val?: string | null): boolean =>
  !val || !val.trim() || /^ingenier[ií]a\s+cctv$/i.test(val.trim());

export interface UseProjectServerActionsOptions {
  userId: string | number | null | undefined;
  resolvedAuthor: string;
  scene: ProjectSceneState;
  setScene: React.Dispatch<React.SetStateAction<ProjectSceneState>>;
  savedProjectId: string | null;
  setSavedProjectId: (id: string | null) => void;
  hasUnsavedChanges: boolean;
  setHasUnsavedChanges: React.Dispatch<React.SetStateAction<boolean>>;
  setIsProjectStarted: (started: boolean) => void;
  setIsStartupModalOpen: (open: boolean) => void;
  setIsSavedProjectsModalOpen: (open: boolean) => void;
  onSelectDemoProjectImmediate: () => void;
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
  hasUnsavedChanges,
  setHasUnsavedChanges,
  setIsProjectStarted,
  setIsStartupModalOpen,
  setIsSavedProjectsModalOpen,
  onSelectDemoProjectImmediate,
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
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "docx" | null>(null);

  const persistSceneToMysql = useCallback(
    async (targetScene: ProjectSceneState, targetId?: string | null): Promise<boolean> => {
      try {
        setIsSavingProject(true);
        const sceneWithAuthor: ProjectSceneState = {
          ...targetScene,
          author: isPlaceholderAuthor(targetScene.author) ? resolvedAuthor : targetScene.author,
        };
        const saved = await CctvApiFacade.saveProjectToServer(
          sceneWithAuthor,
          targetId ?? undefined
        );
        setScene((prev) => ({
          ...prev,
          projectName: saved.name,
          author: saved.author || sceneWithAuthor.author,
          notes: sceneWithAuthor.notes,
        }));
        setSavedProjectId(saved.id);
        saveRemoteProjectIdToStorage(userId, saved.id);
        setHasUnsavedChanges(false);
        saveUnsavedChangesFlag(userId, false);
        notifyToast(`Proyecto '${saved.name}' guardado correctamente en MySQL.`);
        return true;
      } catch (err) {
        notifyToast(`Error al guardar: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      } finally {
        setIsSavingProject(false);
      }
    },
    [userId, resolvedAuthor, setScene, setSavedProjectId, setHasUnsavedChanges, notifyToast]
  );

  const loadProjectFromJsonFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target?.result as string) as ProjectSceneState;
          if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.walls)) {
            parsed.globalOffset3D = normalizeGlobalOffset3D(parsed.globalOffset3D);
            if (isPlaceholderAuthor(parsed.author)) parsed.author = resolvedAuthor;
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
    [
      userId,
      resolvedAuthor,
      onLoadScene,
      setSavedProjectId,
      setHasUnsavedChanges,
      setIsProjectStarted,
      setIsStartupModalOpen,
      notifyToast,
      canvas2dRef,
    ]
  );

  const executeGuardedAction = useCallback(
    (action: PendingGuardedAction) => {
      if (action.kind === "new_project") setIsStartupModalOpen(true);
      else if (action.kind === "load_demo") onSelectDemoProjectImmediate();
      else if (action.kind === "open_saved_projects") setIsSavedProjectsModalOpen(true);
      else if (action.kind === "import_json") loadProjectFromJsonFile(action.file);
    },
    [
      setIsStartupModalOpen,
      onSelectDemoProjectImmediate,
      setIsSavedProjectsModalOpen,
      loadProjectFromJsonFile,
    ]
  );

  const handleSaveProject = useCallback(async (): Promise<boolean> => {
    if (!savedProjectId) {
      setSaveProjectModalMode("save_new");
      setResumeGuardedAfterModal(false);
      setIsSaveProjectModalOpen(true);
      return false;
    }
    return persistSceneToMysql(scene, savedProjectId);
  }, [savedProjectId, scene, persistSceneToMysql]);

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
        await persistSceneToMysql({ ...scene, projectName: cleanName }, savedProjectId);
      }
    },
    [scene, savedProjectId, hasUnsavedChanges, applyMutation, persistSceneToMysql]
  );

  const handleConfirmSaveModal = useCallback(
    async ({ projectName, notes }: { projectName: string; notes: string }) => {
      const nextScene: ProjectSceneState = {
        ...scene,
        projectName,
        notes,
        author: isPlaceholderAuthor(scene.author) ? resolvedAuthor : scene.author,
      };
      const targetId = saveProjectModalMode === "save_as" ? null : savedProjectId;
      const ok = await persistSceneToMysql(nextScene, targetId);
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
    const savedOk = await persistSceneToMysql(scene, savedProjectId);
    if (!savedOk) return;
    const actionToRun = pendingGuardedAction;
    setPendingGuardedAction(null);
    executeGuardedAction(actionToRun);
  }, [pendingGuardedAction, savedProjectId, persistSceneToMysql, scene, executeGuardedAction]);

  const handleDiscardAndContinue = useCallback(() => {
    if (!pendingGuardedAction) return;
    const actionToRun = pendingGuardedAction;
    setPendingGuardedAction(null);
    setHasUnsavedChanges(false);
    saveUnsavedChangesFlag(userId, false);
    executeGuardedAction(actionToRun);
  }, [userId, pendingGuardedAction, setHasUnsavedChanges, executeGuardedAction]);

  const handleExportReport = useCallback(
    async (format: "pdf" | "docx") => {
      try {
        setExportingFormat(format);
        notifyToast(
          `Capturando plano 2D general y vistas 3D POV de ${scene.cameras.length} cámaras para informe ${format.toUpperCase()}...`
        );
        const plan2dDataUrl = canvas2dRef.current?.captureFullPlanDataUrl() ?? null;
        const povMap = (await viewport3dRef.current?.captureAllCameraPovs()) ?? {};
        const reportScene: ProjectSceneState = {
          ...scene,
          author: isPlaceholderAuthor(scene.author) ? resolvedAuthor : scene.author,
        };
        const nvrSizing = calculateNvrSizing(
          reportScene.cameras,
          reportScene.nvrSizingConfig,
          catalog
        );
        const lprValidations = buildProjectLprReportSummary(
          reportScene,
          catalog,
          objectsCatalog
        );
        await CctvApiFacade.downloadEngineeringReport({
          format,
          scene: reportScene,
          plan2dDataUrl,
          cameraPayloads: reportScene.cameras.map((cam) => ({
            camera: cam,
            analysis: activeAnalyses[cam.id] ?? clientAnalyses[cam.id],
            povSnapshotDataUrl: povMap[cam.id] ?? null,
          })),
          nvrSizing,
          lprValidations,
        });
        notifyToast(`Informe ${format.toUpperCase()} descargado con éxito.`);
      } catch (err) {
        notifyToast(`Error generando informe: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setExportingFormat(null);
      }
    },
    [
      scene,
      resolvedAuthor,
      catalog,
      objectsCatalog,
      canvas2dRef,
      viewport3dRef,
      activeAnalyses,
      clientAnalyses,
      notifyToast,
    ]
  );

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(scene, null, 2)], { type: "application/json" });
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
    exportingFormat,
    handleSaveProject,
    handleRequestSaveAs,
    handleInlineRenameProject,
    handleConfirmSaveModal,
    handleSaveAndContinue,
    handleDiscardAndContinue,
    handleCancelGuardedAction: () => setPendingGuardedAction(null),
    handleExportReport,
    handleExportJson,
    handleImportJson,
  };
}
