/**
 * Capa de Presentación: Custom Hook useProjectExportActions
 * Responsabilidad Única (SRP): Gestionar la exportación de informes PDF/DOCX,
 * la exportación portátil `.json` (incrustando planos URL como DataURL autocontenido)
 * y la importación `.json` desvinculando ID/versión previos.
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
  convertFloorplanUrlToDataUrl,
  isRemoteFloorplanUrl,
} from "@/infrastructure/floorplan/FloorplanAssetUtils";
import {
  saveProjectToStorage,
  saveRemoteProjectIdToStorage,
  saveRemoteProjectVersionToStorage,
} from "@/presentation/hooks/useProjectStorage";
import { Canvas2DViewportHandle } from "@/presentation/components/Canvas2DViewport";
import { Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";

export const isPlaceholderAuthor = (val?: string | null): boolean =>
  !val || !val.trim() || /^ingenier[ií]a\s+cctv$/i.test(val.trim());

export interface UseProjectExportActionsOptions {
  userId: string | number | null | undefined;
  resolvedAuthor: string;
  scene: ProjectSceneState;
  hasUnsavedChanges: boolean;
  setSavedProjectId: (id: string | null) => void;
  setSavedProjectVersion: (version: number | null) => void;
  setHasUnsavedChanges: React.Dispatch<React.SetStateAction<boolean>>;
  setIsProjectStarted: (started: boolean) => void;
  setIsStartupModalOpen: (open: boolean) => void;
  onRequestImportConfirm: (file: File) => void;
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
  notifyToast: (msg: string) => void;
}

export function useProjectExportActions({
  userId,
  resolvedAuthor,
  scene,
  hasUnsavedChanges,
  setSavedProjectId,
  setSavedProjectVersion,
  setHasUnsavedChanges,
  setIsProjectStarted,
  setIsStartupModalOpen,
  onRequestImportConfirm,
  catalog,
  objectsCatalog,
  activeAnalyses,
  clientAnalyses,
  canvas2dRef,
  viewport3dRef,
  onLoadScene,
  notifyToast,
}: UseProjectExportActionsOptions) {
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "docx" | null>(null);

  const loadProjectFromJsonFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target?.result as string) as ProjectSceneState & {
            id?: unknown;
            version?: unknown;
            savedProjectId?: unknown;
            savedProjectVersion?: unknown;
          };
          if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.walls)) {
            const cleanScene: ProjectSceneState = {
              projectName: parsed.projectName || "Proyecto Importado",
              author: isPlaceholderAuthor(parsed.author) ? resolvedAuthor : parsed.author,
              organization: parsed.organization || "Grupo ANS",
              notes: parsed.notes || "",
              floorPlan: parsed.floorPlan,
              globalOffset3D: normalizeGlobalOffset3D(parsed.globalOffset3D),
              nvrSizingConfig: parsed.nvrSizingConfig,
              cameras: parsed.cameras,
              walls: parsed.walls,
              objects: Array.isArray(parsed.objects) ? parsed.objects : [],
            };
            const camId = cleanScene.cameras[0]?.id ?? null;
            onLoadScene(cleanScene, camId, true);
            setSavedProjectId(null);
            setSavedProjectVersion(null);
            saveRemoteProjectIdToStorage(userId, null);
            saveRemoteProjectVersionToStorage(userId, null);
            setHasUnsavedChanges(false);
            setIsProjectStarted(true);
            setIsStartupModalOpen(false);
            saveProjectToStorage(userId, cleanScene, camId, false);
            notifyToast("Proyecto JSON importado como borrador nuevo.");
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
      setSavedProjectVersion,
      setHasUnsavedChanges,
      setIsProjectStarted,
      setIsStartupModalOpen,
      notifyToast,
      canvas2dRef,
    ]
  );

  const handleExportReport = useCallback(
    async (format: "pdf" | "docx") => {
      try {
        setExportingFormat(format);
        notifyToast(
          `Capturando plano 2D general y vistas 3D POV de ${scene.cameras.length} cámaras para informe ${format.toUpperCase()}...`
        );
        const plan2dDataUrl =
          (await canvas2dRef.current?.captureFullPlanDataUrlAsync()) ??
          canvas2dRef.current?.captureFullPlanDataUrl() ??
          null;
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

  const handleExportJson = useCallback(async () => {
    try {
      const exportScene: ProjectSceneState = {
        ...scene,
        floorPlan: { ...scene.floorPlan },
      };

      if (isRemoteFloorplanUrl(exportScene.floorPlan.dataUrl)) {
        notifyToast("Empaquetando plano arquitectónico para archivo JSON portátil...");
        exportScene.floorPlan.dataUrl = await convertFloorplanUrlToDataUrl(
          exportScene.floorPlan.dataUrl as string
        );
      }

      const blob = new Blob([JSON.stringify(exportScene, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${exportScene.projectName.toLowerCase().replace(/\s+/g, "_") || "proyecto_cctv"}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notifyToast("Proyecto descargado en formato JSON autocontenido.");
    } catch (err) {
      notifyToast(
        `No se pudo exportar JSON portátil: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }, [scene, notifyToast]);

  const handleImportJson = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (hasUnsavedChanges) {
        onRequestImportConfirm(file);
        return;
      }
      loadProjectFromJsonFile(file);
    },
    [hasUnsavedChanges, onRequestImportConfirm, loadProjectFromJsonFile]
  );

  return {
    exportingFormat,
    loadProjectFromJsonFile,
    handleExportReport,
    handleExportJson,
    handleImportJson,
  };
}
