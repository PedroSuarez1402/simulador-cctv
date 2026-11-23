"use client";

/**
 * Capa de Presentación: Espacio de Trabajo Principal del Simulador CCTV.
 * Responsabilidad Única (SRP): Orquestador de alto nivel del espacio de trabajo.
 * Coordina el estado reactivo y mutaciones (useWorkspaceState), la persistencia y exportación
 * (useWorkspacePersistence), el motor óptico (useOpticalMath) y la composición
 * de los subcomponentes visuales.
 */
import React, { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
import { Toolbar } from "./workspace-layout/Toolbar";
import { DetachedStatusBar } from "./workspace-layout/DetachedStatusBar";
import { WorkspaceLeftSidebar } from "./workspace-layout/WorkspaceLeftSidebar";
import { ScaleCalibrationModal } from "./workspace-layout/ScaleCalibrationModal";
import { WorkspaceRightSidebar } from "./workspace-layout/WorkspaceRightSidebar";
import { WorkspaceToast } from "./workspace-layout/WorkspaceToast";
import { ProjectStartupModal } from "./workspace-layout/ProjectStartupModal";
import { SavedProjectsModal } from "./workspace-layout/SavedProjectsModal";
import { UnsavedChangesModal } from "./workspace-layout/UnsavedChangesModal";
import { CatalogManagerModal } from "./CatalogManagerModal";

export function SimulatorWorkspace() {
  const router = useRouter();
  const { user, logout, openChangePasswordModal } = useAuth();
  const { toast, notifyToast } = useToast();

  const canvas2dRef = useRef<Canvas2DViewportHandle | null>(null);
  const viewport3dRef = useRef<Viewport3DPovHandle | null>(null);

  // Pestaña lateral izquierda y visibilidad de conos DORI
  const [leftTab, setLeftTab] = useState<"palette" | "inspector">("palette");
  const [showAllDoriCones, setShowAllDoriCones] = useState(true);

  // Hook 1: Gestión del estado reactivo, mutaciones reversibles (Command Pattern) y atajos
  const workspaceState = useWorkspaceState({
    notifyToast,
    onOpenInspectorTab: () => setLeftTab("inspector"),
  });

  // Hook 2: Motor óptico y telemetría IEC 62676 a 60 fps
  const { analyses: clientAnalyses, activeCamera: activePovCamera } = useOpticalMath(
    workspaceState.scene,
    workspaceState.activePovCameraId
  );

  // Hook 2B: Desacoplamiento multi-monitor del visor 3D y sincronización aislada por usuario
  const {
    isComponentDetached,
    openDetachedWindow,
    focusDetachedWindow,
    reattachComponent,
  } = useDetachedViewport(user?.id ?? null);

  const { captureDetachedCameraPovs } = useWorkspaceWindowSync({
    userId: user?.id ?? null,
    scene: workspaceState.scene,
    activePovCameraId: workspaceState.activePovCameraId,
    isComponentDetached,
    setActivePovCameraId: workspaceState.setActivePovCameraId,
    onUpdateGlobalOffset3D: workspaceState.handleUpdateGlobalOffset3D,
    onResetGlobalOffset3D: workspaceState.handleResetGlobalOffset3D,
  });

  const effectiveViewport3dRef = useMemo<React.RefObject<Viewport3DPovHandle | null>>(
    () => ({
      get current(): Viewport3DPovHandle | null {
        if (!isComponentDetached) return viewport3dRef.current;
        return { captureAllCameraPovs: captureDetachedCameraPovs };
      },
    }),
    [isComponentDetached, captureDetachedCameraPovs]
  );

  // Hook 3: Persistencia aislada por usuario, almacenamiento local/remoto, catálogo y exportación
  const persistence = useWorkspacePersistence({
    userId: user?.id ?? null,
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

  const activeAnalyses = persistence.activeAnalyses;
  const activePovAnalysis = activePovCamera ? activeAnalyses[activePovCamera.id] ?? null : null;

  const {
    setToolMode: applyWorkspaceToolMode,
    setSelected: applyWorkspaceSelected,
  } = workspaceState;

  // Al elegir Muro/Vidrio abrimos Propiedades limpiando selección previa para mostrar "Modo de Trazado"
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

  // Navegación segura hacia la página dedicada /catalogo preservando el borrador local
  const handleNavigateToCatalog = useCallback(() => {
    persistence.flushDraftBeforeNavigation();
    router.push("/catalogo");
  }, [persistence, router]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 font-sans text-slate-800 antialiased">
      {/* 1. Cabecera y Acciones de Exportación */}
      <ExportActions
        backendHealth={persistence.backendHealth}
        catalogCount={persistence.catalog.length}
        onOpenCatalog={handleNavigateToCatalog}
        onSaveProject={persistence.handleSaveProject}
        isSavingProject={persistence.isSavingProject}
        hasUnsavedChanges={workspaceState.hasUnsavedChanges}
        onExportReport={persistence.handleExportReport}
        exportingFormat={persistence.exportingFormat}
        onExportJson={persistence.handleExportJson}
        onImportJson={persistence.handleImportJson}
        onImportFloorplan={persistence.handleImportFloorplan}
        onImportPdfFloorplan={persistence.handleImportFloorplan}
        onNewProject={persistence.requestNewProject}
        onOpenSavedProjects={persistence.requestOpenSavedProjects}
        user={user}
        onLogout={logout}
        onOpenChangePasswordModal={openChangePasswordModal}
      />

      {/* 2. Barra de Herramientas y Modos */}
      <Toolbar
        toolMode={workspaceState.toolMode}
        setToolMode={handleSelectToolMode}
        showAllDoriCones={showAllDoriCones}
        setShowAllDoriCones={setShowAllDoriCones}
        onFitToScreen={() => canvas2dRef.current?.fitToScreen()}
        onUndo={workspaceState.handleUndo}
        onRedo={workspaceState.handleRedo}
        canUndo={workspaceState.canUndo}
        canRedo={workspaceState.canRedo}
        onOpenCatalog={handleNavigateToCatalog}
      />

      {/* 2B. Barra de estado cuando el Visor 3D está desacoplado */}
      {isComponentDetached && (
        <DetachedStatusBar
          onFocusWindow={focusDetachedWindow}
          onReattach={reattachComponent}
        />
      )}

      {/* 3. Área Principal de Trabajo Dividida en Columnas */}
      <div className="grid flex-1 grid-cols-12 overflow-hidden">
        {/* Columna Izquierda: Paleta de Catálogo / Inspector de Propiedades */}
        <WorkspaceLeftSidebar
          leftTab={leftTab}
          setLeftTab={setLeftTab}
          catalog={persistence.catalog}
          objectsCatalog={persistence.sceneObjectsCatalog}
          setToolMode={handleSelectToolMode}
          toolMode={workspaceState.toolMode}
          wallDrawShape={workspaceState.wallDrawShape}
          onChangeWallDrawShape={workspaceState.setWallDrawShape}
          onCustomGlbUpload={workspaceState.handleCustomGlbUpload}
          onSelectDemoProject={persistence.requestSelectDemoProject}
          onImportFloorplan={persistence.handleImportFloorplan}
          hasFloorplan={Boolean(workspaceState.scene.floorPlan.dataUrl)}
          onRemoveFloorplan={persistence.handleRemoveFloorplan}
          floorplanDimensions={
            workspaceState.scene.floorPlan.dataUrl
              ? {
                  width: workspaceState.scene.floorPlan.widthPx,
                  height: workspaceState.scene.floorPlan.heightPx,
                }
              : null
          }
          onQuickAddCamera={(catId) => {
            const planWidthM =
              workspaceState.scene.floorPlan.widthPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            const planHeightM =
              workspaceState.scene.floorPlan.heightPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            const cx = Number((planWidthM * 0.5).toFixed(2));
            const cy = Number((planHeightM * 0.5).toFixed(2));
            const item = persistence.catalog.find((c) => c.id === catId);
            if (item) workspaceState.handleDropCameraItem(item, cx, cy);
          }}
          onQuickAddObject={(presetOrCatalogId) => {
            const planWidthM =
              workspaceState.scene.floorPlan.widthPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            const planHeightM =
              workspaceState.scene.floorPlan.heightPx / workspaceState.scene.floorPlan.scalePxPerMeter;
            const cx = Number((planWidthM * 0.5).toFixed(2));
            const cy = Number((planHeightM * 0.5).toFixed(2));
            workspaceState.handleDropGlbPreset(
              presetOrCatalogId,
              cx,
              cy,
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

        {/* Columna Central: Visor Interactivo 2D en Canvas HTML5 (100% ancho disponible al desacoplar 3D) */}
        <main
          className={`relative h-full overflow-hidden bg-slate-100 ${
            isComponentDetached ? "col-span-9" : "col-span-5"
          }`}
        >
          <Canvas2DViewport
            ref={canvas2dRef}
            scene={workspaceState.scene}
            analyses={activeAnalyses}
            toolMode={workspaceState.toolMode}
            wallDrawShape={workspaceState.wallDrawShape}
            selected={workspaceState.selected}
            showAllDoriCones={showAllDoriCones}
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

          {/* Diálogo Modal de Calibración Métrica Visual */}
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

        {/* Columna Derecha: Desmontada del DOM principal al desacoplar para liberar GPU/RAM */}
        {!isComponentDetached && (
          <WorkspaceRightSidebar
            viewport3dRef={viewport3dRef}
            scene={workspaceState.scene}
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

      {/* Modal de Arranque de Proyecto (Limpio vs Guardado vs Ejemplo) */}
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

      {/* Modal Gestor de Proyectos Guardados en MySQL (Multiusuario) */}
      <SavedProjectsModal
        isOpen={persistence.isSavedProjectsModalOpen}
        activeProjectId={persistence.savedProjectId}
        onClose={() => persistence.setIsSavedProjectsModalOpen(false)}
        onOpenProject={persistence.handleOpenSavedProjectFromServer}
        onProjectDeleted={persistence.handleSavedProjectDeleted}
      />

      {/* Modal CRUD del Catálogo Sincronizado */}
      <CatalogManagerModal
        isOpen={persistence.isCatalogOpen}
        catalog={persistence.catalog}
        onClose={() => persistence.setIsCatalogOpen(false)}
        onSaveItem={persistence.handleSaveCatalogItem}
        onDeleteItem={persistence.handleDeleteCatalogItem}
        onImportCsv={persistence.handleImportCatalogCsv}
      />

      {/* Modal de Protección contra Pérdida de Cambios sin Guardar */}
      <UnsavedChangesModal
        isOpen={persistence.pendingGuardedAction !== null}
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

      {/* Notificación Flotante Toast */}
      <WorkspaceToast message={toast} />
    </div>
  );
}
