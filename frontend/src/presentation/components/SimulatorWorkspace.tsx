"use client";

/**
 * Capa de Presentación: Espacio de Trabajo Principal del Simulador CCTV.
 * Responsabilidad Única (SRP): Orquestador superior de 3 columnas (Panel Izquierdo Colapsable |
 * Lienzo 2D Central con Barras Flotantes | Panel Derecho Renderizado 3D & Elevación) junto con
 * la Cabecera Corporativa Única (#005BAA) y modales de ciclo de vida del proyecto.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CameraCatalogItem } from "@/domain/types";
import { CCTV_PERMISSIONS } from "@/domain/authTypes";
import { useAuth } from "@/presentation/context/AuthContext";
import { useToast } from "@/presentation/hooks/useToast";
import { useWorkspaceState } from "@/presentation/hooks/useWorkspaceState";
import { useOpticalMath } from "@/presentation/hooks/useOpticalMath";
import { useWorkspacePersistence } from "@/presentation/hooks/useWorkspacePersistence";
import { useDetachedViewport } from "@/presentation/hooks/useDetachedViewport";
import { useWorkspaceWindowSync } from "@/presentation/hooks/useWorkspaceWindowSync";
import {
  ActiveToolMode,
  Canvas2DViewport,
  Canvas2DViewportHandle,
} from "./Canvas2DViewport";
import { Viewport3DPovHandle } from "./Viewport3DPov";
import { ExportActions } from "./workspace-layout/ExportActions";
import { WorkspaceLeftSidebar } from "./workspace-layout/WorkspaceLeftSidebar";
import { ScaleCalibrationModal } from "./workspace-layout/ScaleCalibrationModal";
import { WorkspaceRightSidebar } from "./workspace-layout/WorkspaceRightSidebar";
import { WorkspaceToast } from "./workspace-layout/WorkspaceToast";
import { ProjectStartupModal } from "./workspace-layout/ProjectStartupModal";
import { SavedProjectsModal } from "./workspace-layout/SavedProjectsModal";
import { SaveProjectModal } from "./workspace-layout/SaveProjectModal";
import { UnsavedChangesModal } from "./workspace-layout/UnsavedChangesModal";
import { CatalogManagerModal } from "./CatalogManagerModal";
import { NvrSizingModal } from "./nvr-sizing/NvrSizingModal";

export function SimulatorWorkspace() {
  const router = useRouter();
  const { user, logout, openChangePasswordModal, hasPermission } = useAuth();
  const { toast, notifyToast } = useToast();
  const canExportReports = hasPermission(CCTV_PERMISSIONS.REPORTS_EXPORT);
  const canManageCameras = hasPermission(CCTV_PERMISSIONS.CAMERAS_MANAGE);

  const canvas2dRef = useRef<Canvas2DViewportHandle | null>(null);
  const viewport3dRef = useRef<Viewport3DPovHandle | null>(null);

  const [leftTab, setLeftTab] = useState<"palette" | "inspector">("palette");
  const [isLeftSidebarCollapsed, setIsLeftSidebarCollapsed] = useState(false);
  const [isNvrSizingOpen, setIsNvrSizingOpen] = useState(false);
  const [catalogForOptics, setCatalogForOptics] = useState<CameraCatalogItem[] | undefined>(
    undefined
  );

  const workspaceState = useWorkspaceState({
    notifyToast,
    onOpenInspectorTab: () => setLeftTab("inspector"),
  });

  const { analyses: clientAnalyses, activeCamera: activePovCamera } = useOpticalMath(
    workspaceState.scene,
    workspaceState.activePovCameraId,
    catalogForOptics
  );

  const {
    isComponentDetached,
    openDetachedWindow,
    focusDetachedWindow,
    reattachComponent,
  } = useDetachedViewport(user?.id ?? null);

  const captureDetachedRef = useRef<() => Promise<Record<string, string>>>(
    async () => ({})
  );

  const effectiveViewport3dRef = useMemo<React.RefObject<Viewport3DPovHandle | null>>(
    () => ({
      get current(): Viewport3DPovHandle | null {
        if (!isComponentDetached) return viewport3dRef.current;
        return { captureAllCameraPovs: () => captureDetachedRef.current() };
      },
    }),
    [isComponentDetached]
  );

  const persistence = useWorkspacePersistence({
    userId: user?.id ?? null,
    userName: user?.nombre ?? null,
    scene: workspaceState.scene,
    setScene: workspaceState.setScene,
    activePovCameraId: workspaceState.activePovCameraId,
    hasUnsavedChanges: workspaceState.hasUnsavedChanges,
    setHasUnsavedChanges: workspaceState.setHasUnsavedChanges,
    clientAnalyses,
    canvas2dRef,
    viewport3dRef: effectiveViewport3dRef,
    onLoadScene: workspaceState.loadSceneDirectly,
    applyMutation: workspaceState.applyMutation,
    notifyToast,
  });

  const { captureDetachedCameraPovs } = useWorkspaceWindowSync({
    userId: user?.id ?? null,
    scene: workspaceState.scene,
    catalog: persistence.catalog,
    activePovCameraId: workspaceState.activePovCameraId,
    isComponentDetached,
    setActivePovCameraId: workspaceState.setActivePovCameraId,
    onUpdateGlobalOffset3D: workspaceState.handleUpdateGlobalOffset3D,
    onResetGlobalOffset3D: workspaceState.handleResetGlobalOffset3D,
  });
  captureDetachedRef.current = captureDetachedCameraPovs;

  useEffect(() => {
    setCatalogForOptics(persistence.catalog);
  }, [persistence.catalog]);

  const activeAnalyses = persistence.activeAnalyses;
  const activePovAnalysis = activePovCamera ? activeAnalyses[activePovCamera.id] ?? null : null;

  const {
    setToolMode: applyWorkspaceToolMode,
    setSelected: applyWorkspaceSelected,
  } = workspaceState;

  const handleSelectToolMode = useCallback(
    (mode: ActiveToolMode) => {
      applyWorkspaceToolMode(mode);
      if (mode === "draw_wall_muro" || mode === "draw_wall_vidrio") {
        applyWorkspaceSelected(null);
        setLeftTab("inspector");
      }
    },
    [applyWorkspaceSelected, applyWorkspaceToolMode]
  );

  const handleNavigateToCatalog = useCallback(() => {
    persistence.flushDraftBeforeNavigation();
    router.push("/catalogo");
  }, [persistence, router]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 font-sans text-slate-800 antialiased">
      {/* 1. Cabecera Corporativa Única (#005BAA) con Título Editable y Estado */}
      <ExportActions
        backendHealth={persistence.backendHealth}
        projectName={workspaceState.scene.projectName}
        isSavedInServer={Boolean(persistence.savedProjectId)}
        onRenameProject={persistence.handleInlineRenameProject}
        catalogCount={persistence.catalog.length}
        onOpenCatalog={handleNavigateToCatalog}
        onOpenNvrSizing={() => setIsNvrSizingOpen(true)}
        onSaveProject={persistence.handleSaveProject}
        onSaveAsProject={persistence.handleRequestSaveAs}
        isSavingProject={persistence.isSavingProject}
        hasUnsavedChanges={workspaceState.hasUnsavedChanges}
        onExportReport={persistence.handleExportReport}
        exportingFormat={persistence.exportingFormat}
        canExportReports={canExportReports}
        onExportJson={persistence.handleExportJson}
        onImportJson={persistence.handleImportJson}
        onImportFloorplan={persistence.handleImportFloorplan}
        onImportPdfFloorplan={persistence.handleImportFloorplan}
        onNewProject={persistence.requestNewProject}
        onOpenSavedProjects={persistence.requestOpenSavedProjects}
        onSelectDemoProject={persistence.requestSelectDemoProject}
        user={user}
        onLogout={logout}
        onOpenChangePasswordModal={openChangePasswordModal}
      />

      {/* 2. Área Principal de Trabajo en 3 Columnas (100% altura vertical útil) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <WorkspaceLeftSidebar
          leftTab={leftTab}
          setLeftTab={setLeftTab}
          isCollapsed={isLeftSidebarCollapsed}
          onToggleCollapse={() => setIsLeftSidebarCollapsed((prev) => !prev)}
          catalog={persistence.catalog}
          objectsCatalog={persistence.sceneObjectsCatalog}
          toolMode={workspaceState.toolMode}
          wallDrawShape={workspaceState.wallDrawShape}
          onChangeWallDrawShape={workspaceState.setWallDrawShape}
          onCustomGlbUpload={workspaceState.handleCustomGlbUpload}
          onQuickAddCamera={(catId) => {
            const planWidthM =
              workspaceState.scene.floorPlan.widthPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            const planHeightM =
              workspaceState.scene.floorPlan.heightPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            const item = persistence.catalog.find((c) => c.id === catId);
            if (item) {
              workspaceState.handleDropCameraItem(
                item,
                Number((planWidthM * 0.5).toFixed(2)),
                Number((planHeightM * 0.5).toFixed(2))
              );
            }
          }}
          onQuickAddObject={(presetOrCatalogId) => {
            const planWidthM =
              workspaceState.scene.floorPlan.widthPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            const planHeightM =
              workspaceState.scene.floorPlan.heightPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            workspaceState.handleDropGlbPreset(
              presetOrCatalogId,
              Number((planWidthM * 0.5).toFixed(2)),
              Number((planHeightM * 0.5).toFixed(2)),
              persistence.sceneObjectsCatalog
            );
          }}
          selected={workspaceState.selected}
          selectedCamera={workspaceState.selectedCamera}
          selectedWall={workspaceState.selectedWall}
          selectedObject={workspaceState.selectedObject}
          cameraAnalysis={
            workspaceState.selectedCamera
              ? activeAnalyses[workspaceState.selectedCamera.id] ?? null
              : null
          }
          onUpdateCamera={workspaceState.handleUpdateCamera}
          onDuplicateCamera={workspaceState.handleDuplicateCamera}
          onDeleteCamera={workspaceState.handleDeleteCamera}
          onUpdateWall={workspaceState.handleUpdateWall}
          onDuplicateWall={workspaceState.handleDuplicateWall}
          onDeleteWall={workspaceState.handleDeleteWall}
          floorPlan={workspaceState.scene.floorPlan}
          globalOffset3D={workspaceState.scene.globalOffset3D}
          onUpdateGlobalOffset3D={workspaceState.handleUpdateGlobalOffset3D}
          onResetGlobalOffset3D={workspaceState.handleResetGlobalOffset3D}
          onUpdateObject={workspaceState.handleUpdateObject}
          onDeleteObject={workspaceState.handleDeleteObject}
          onDeselect={() => workspaceState.setSelected(null)}
        />

        {/* Columna Central: Lienzo Interactivo 2D con Controles Flotantes */}
        <main className="relative h-full min-w-0 flex-1 overflow-hidden bg-slate-100">
          <Canvas2DViewport
            ref={canvas2dRef}
            scene={workspaceState.scene}
            catalog={persistence.catalog}
            analyses={activeAnalyses}
            toolMode={workspaceState.toolMode}
            setToolMode={handleSelectToolMode}
            wallDrawShape={workspaceState.wallDrawShape}
            selected={workspaceState.selected}
            onUndo={workspaceState.handleUndo}
            onRedo={workspaceState.handleRedo}
            canUndo={workspaceState.canUndo}
            canRedo={workspaceState.canRedo}
            isDetached3D={isComponentDetached}
            onFocusDetachedWindow={focusDetachedWindow}
            onReattach3D={reattachComponent}
            onSelect={(sel) => {
              workspaceState.setSelected(sel);
              if (sel?.kind === "camera") {
                workspaceState.setActivePovCameraId(sel.id);
              }
              if (sel) setLeftTab("inspector");
            }}
            onDropCatalogCamera={(catId, x, y) => {
              const item = persistence.catalog.find((c) => c.id === catId);
              if (item) workspaceState.handleDropCameraItem(item, x, y);
            }}
            onDropGlbPreset={(presetOrCatalogId, x, y) =>
              workspaceState.handleDropGlbPreset(
                presetOrCatalogId,
                x,
                y,
                persistence.sceneObjectsCatalog
              )
            }
            onDropWallPreset={workspaceState.handleDropWallPreset}
            onCreateWall={workspaceState.handleCreateWall}
            onLiveScenePreview={workspaceState.handleLiveScenePreview}
            onCommitSceneDrag={workspaceState.handleCommitSceneDrag}
            onFinishCalibrationLine={workspaceState.handleFinishCalibrationLine}
            onDropFloorplanFile={persistence.handleImportFloorplanFile}
            onOpenScaleModal={() => workspaceState.setIsScaleModalOpen(true)}
          />

          <ScaleCalibrationModal
            isOpen={workspaceState.isScaleModalOpen || workspaceState.pendingCalibPx !== null}
            pendingCalibPx={workspaceState.pendingCalibPx}
            calibRealMetersInput={workspaceState.calibRealMetersInput}
            onRealMetersChange={workspaceState.setCalibRealMetersInput}
            currentScale={workspaceState.scene.floorPlan.scalePxPerMeter || 25}
            keepElementsPinned={workspaceState.keepElementsPinnedToFloorplan}
            onToggleKeepElementsPinned={workspaceState.setKeepElementsPinnedToFloorplan}
            onConfirm={workspaceState.confirmScaleCalibration}
            onCancel={workspaceState.cancelScaleCalibration}
            onRealignShiftedElements={workspaceState.handleRealignShiftedElements}
            onStartMeasuring={() => {
              workspaceState.cancelScaleCalibration();
              workspaceState.setToolMode("calibrate_scale");
            }}
            hasElements={
              workspaceState.scene.walls.length > 0 ||
              workspaceState.scene.cameras.length > 0 ||
              workspaceState.scene.objects.length > 0
            }
          />
        </main>

        {/* Columna Derecha: Renderizado 3D & Elevación (intacto) */}
        {!isComponentDetached && (
          <WorkspaceRightSidebar
            viewport3dRef={viewport3dRef}
            scene={workspaceState.scene}
            catalog={persistence.catalog}
            objectsCatalog={persistence.sceneObjectsCatalog}
            activeCamera={activePovCamera}
            analyses={activeAnalyses}
            activeAnalysis={activePovAnalysis}
            onSelectCamera={(camId) => {
              workspaceState.setActivePovCameraId(camId);
              workspaceState.setSelected({ kind: "camera", id: camId });
              setLeftTab("inspector");
            }}
            onUpdateGlobalOffset3D={workspaceState.handleUpdateGlobalOffset3D}
            onResetGlobalOffset3D={workspaceState.handleResetGlobalOffset3D}
            onDetachViewport={() => {
              const opened = openDetachedWindow();
              if (!opened) {
                notifyToast(
                  "El navegador bloqueó la ventana emergente. Habilita los pop-ups para usar el modo multi-monitor."
                );
              }
            }}
          />
        )}
      </div>

      {/* Modales de Ciclo de Vida y Persistencia */}
      <SaveProjectModal
        isOpen={persistence.isSaveProjectModalOpen}
        mode={persistence.saveProjectModalMode}
        initialName={workspaceState.scene.projectName}
        initialNotes={workspaceState.scene.notes}
        authorName={user?.nombre || workspaceState.scene.author}
        cameraCount={workspaceState.scene.cameras.length}
        wallCount={workspaceState.scene.walls.length}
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
        isOpen={persistence.pendingGuardedAction !== null && !persistence.isSaveProjectModalOpen}
        projectName={workspaceState.scene.projectName}
        actionDescription={
          persistence.pendingGuardedAction?.kind === "import_json"
            ? `Cargar proyecto '${persistence.pendingGuardedAction.file.name}'`
            : persistence.pendingGuardedAction?.kind === "load_demo"
              ? "Cargar maqueta de ejemplo"
              : persistence.pendingGuardedAction?.kind === "open_saved_projects"
                ? "Abrir Mis Proyectos Guardados"
                : "Iniciar un nuevo proyecto"
        }
        isSaving={persistence.isSavingProject}
        onSaveAndContinue={persistence.handleSaveAndContinue}
        onDiscardAndContinue={persistence.handleDiscardAndContinue}
        onCancel={persistence.handleCancelGuardedAction}
      />

      <NvrSizingModal
        isOpen={isNvrSizingOpen}
        projectName={workspaceState.scene.projectName}
        cameras={workspaceState.scene.cameras}
        catalog={persistence.catalog}
        config={workspaceState.scene.nvrSizingConfig}
        onChangeConfig={workspaceState.handleUpdateNvrSizingConfig}
        onClose={() => setIsNvrSizingOpen(false)}
      />

      <WorkspaceToast message={toast} />
    </div>
  );
}
