/**
 * Capa de Presentación: Custom Hook useFloorplanImport
 * Responsabilidad Única (SRP): Gestionar la carga, rasterización y remoción de planos
 * arquitectónicos (PDF, PNG, JPG, JPEG, WEBP) mediante FloorplanLoader y Patrón Command.
 */
import React, { useCallback } from "react";
import { ProjectSceneState } from "@/domain/types";
import { createEmptyProject } from "@/domain/demo/DemoProjectFactory";
import { FloorplanLoader } from "@/infrastructure/floorplan/FloorplanLoader";
import {
  saveProjectToStorage,
  saveRemoteProjectIdToStorage,
  saveRemoteProjectVersionToStorage,
} from "@/presentation/hooks/useProjectStorage";
import { Canvas2DViewportHandle } from "@/presentation/components/Canvas2DViewport";

export interface UseFloorplanImportOptions {
  userId: string | number | null | undefined;
  authorName: string;
  applyMutation: (
    label: string,
    mutator: (draft: ProjectSceneState) => ProjectSceneState
  ) => void;
  onLoadScene: (
    newScene: ProjectSceneState,
    newActiveCameraId?: string | null,
    clearHistory?: boolean
  ) => void;
  setSavedProjectId: (id: string | null) => void;
  setSavedProjectVersion: (version: number | null) => void;
  setIsProjectStarted: (started: boolean) => void;
  setIsStartupModalOpen: (open: boolean) => void;
  canvas2dRef: React.RefObject<Canvas2DViewportHandle | null>;
  notifyToast: (msg: string) => void;
}

export function useFloorplanImport({
  userId,
  authorName,
  applyMutation,
  onLoadScene,
  setSavedProjectId,
  setSavedProjectVersion,
  setIsProjectStarted,
  setIsStartupModalOpen,
  canvas2dRef,
  notifyToast,
}: UseFloorplanImportOptions) {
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
      const clean = createEmptyProject(authorName);
      onLoadScene(clean, null, true);
      setSavedProjectId(null);
      setSavedProjectVersion(null);
      saveRemoteProjectIdToStorage(userId, null);
      saveRemoteProjectVersionToStorage(userId, null);
      setIsProjectStarted(true);
      setIsStartupModalOpen(false);
      saveProjectToStorage(userId, clean, null, false);
      await handleImportFloorplanFile(file);
    },
    [
      userId,
      authorName,
      onLoadScene,
      setSavedProjectId,
      setSavedProjectVersion,
      setIsProjectStarted,
      setIsStartupModalOpen,
      handleImportFloorplanFile,
    ]
  );

  const handleRemoveFloorplan = useCallback(() => {
    applyMutation("Remover plano arquitectónico", (draft) => {
      draft.floorPlan.dataUrl = "";
      draft.floorPlan.name = "Lienzo en Blanco (48m x 30m)";
      return draft;
    });
    notifyToast("Plano arquitectónico removido del proyecto.");
  }, [applyMutation, notifyToast]);

  return {
    handleImportFloorplanFile,
    handleImportFloorplan,
    handleStartupFloorplanFile,
    handleRemoveFloorplan,
    handleImportPdfFloorplan: handleImportFloorplan,
  };
}
