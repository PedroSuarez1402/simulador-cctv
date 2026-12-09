"use client";

/**
 * Capa de Presentación - Layout: WorkspaceModals
 * Responsabilidad Única (SRP): Agrupar los modales de ciclo de vida del proyecto
 * (Guardado, Arranque, Proyectos Guardados, Conflicto 409, Catálogo, Cambios sin guardar, NVR).
 */
import React from "react";
import { AuthUser } from "@/domain/authTypes";
import { ProjectSceneState } from "@/domain/types";
import { UseWorkspacePersistenceResult } from "@/presentation/hooks/useWorkspacePersistence";
import { CatalogManagerModal } from "@/presentation/components/CatalogManagerModal";
import { NvrSizingModal } from "@/presentation/components/nvr-sizing/NvrSizingModal";
import { ProjectStartupModal } from "./ProjectStartupModal";
import { SaveProjectModal } from "./SaveProjectModal";
import { SavedProjectsModal } from "./SavedProjectsModal";
import { UnsavedChangesModal } from "./UnsavedChangesModal";
import { VersionConflictModal } from "./VersionConflictModal";

export interface WorkspaceModalsProps {
  user: AuthUser | null;
  scene: ProjectSceneState;
  canManageCameras: boolean;
  isNvrSizingOpen: boolean;
  onCloseNvrSizing: () => void;
  onUpdateNvrSizingConfig: (
    config: NonNullable<ProjectSceneState["nvrSizingConfig"]>
  ) => void;
  persistence: UseWorkspacePersistenceResult;
}

export const WorkspaceModals: React.FC<WorkspaceModalsProps> = ({
  user,
  scene,
  canManageCameras,
  isNvrSizingOpen,
  onCloseNvrSizing,
  onUpdateNvrSizingConfig,
  persistence,
}) => {
  const guardedDescription =
    persistence.pendingGuardedAction?.kind === "import_json"
      ? `Cargar proyecto '${persistence.pendingGuardedAction.file.name}'`
      : persistence.pendingGuardedAction?.kind === "load_demo"
        ? "Cargar maqueta de ejemplo"
        : persistence.pendingGuardedAction?.kind === "open_saved_projects"
          ? "Abrir Mis Proyectos Guardados"
          : "Iniciar un nuevo proyecto";

  return (
    <>
      <SaveProjectModal
        isOpen={persistence.isSaveProjectModalOpen}
        mode={persistence.saveProjectModalMode}
        initialName={scene.projectName}
        initialNotes={scene.notes}
        authorName={user?.nombre || scene.author}
        cameraCount={scene.cameras.length}
        wallCount={scene.walls.length}
        isSaving={persistence.isSavingProject}
        onConfirm={persistence.handleConfirmSaveModal}
        onCancel={persistence.closeSaveProjectModal}
      />

      <ProjectStartupModal
        isOpen={persistence.isStartupModalOpen}
        onSelectClean={persistence.handleSelectCleanProject}
        onSelectDemo={persistence.handleSelectDemoProject}
        onOpenSavedProjects={persistence.handleOpenSavedProjectsFromStartup}
        savedProject={persistence.savedProjectAvailable}
        onSelectResume={
          persistence.savedProjectAvailable ? persistence.handleResumeSavedProject : undefined
        }
        onImportFloorplanFile={persistence.handleStartupFloorplanFile}
        canDismiss={persistence.isProjectStarted}
        onDismiss={() => persistence.setIsStartupModalOpen(false)}
      />

      <SavedProjectsModal
        isOpen={persistence.isSavedProjectsModalOpen}
        activeProjectId={persistence.savedProjectId}
        onClose={() => persistence.setIsSavedProjectsModalOpen(false)}
        onOpenProject={persistence.handleOpenSavedProjectFromServer}
        onProjectDeleted={persistence.handleSavedProjectDeleted}
        onProjectDuplicated={persistence.handleSavedProjectDuplicated}
      />

      <VersionConflictModal
        conflict={persistence.versionConflict}
        isBusy={persistence.isSavingProject}
        onSaveAsNewProject={persistence.handleResolveConflictSaveAsCopy}
        onLoadLatestFromCloud={persistence.handleResolveConflictLoadLatest}
        onCancel={persistence.handleDismissVersionConflict}
      />

      <CatalogManagerModal
        isOpen={persistence.isCatalogOpen}
        catalog={persistence.catalog}
        canManageCameras={canManageCameras}
        onClose={() => persistence.setIsCatalogOpen(false)}
        onSaveItem={persistence.handleSaveCatalogItem}
        onDeleteItem={persistence.handleDeleteCatalogItem}
        onImportCsv={persistence.handleImportCatalogCsv}
      />

      <UnsavedChangesModal
        isOpen={
          persistence.pendingGuardedAction !== null &&
          !persistence.isSaveProjectModalOpen &&
          persistence.versionConflict === null
        }
        projectName={scene.projectName}
        actionDescription={guardedDescription}
        isSaving={persistence.isSavingProject}
        onSaveAndContinue={persistence.handleSaveAndContinue}
        onDiscardAndContinue={persistence.handleDiscardAndContinue}
        onCancel={persistence.handleCancelGuardedAction}
      />

      <NvrSizingModal
        isOpen={isNvrSizingOpen}
        projectName={scene.projectName}
        cameras={scene.cameras}
        catalog={persistence.catalog}
        config={scene.nvrSizingConfig}
        onChangeConfig={onUpdateNvrSizingConfig}
        onClose={onCloseNvrSizing}
      />
    </>
  );
};
