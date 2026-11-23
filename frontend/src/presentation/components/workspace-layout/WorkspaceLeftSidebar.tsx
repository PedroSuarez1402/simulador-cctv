/**
 * Capa de Presentación - Layout: WorkspaceLeftSidebar
 * Responsabilidad Única (SRP): Gestionar la columna izquierda del simulador CCTV,
 * alternando fluidamente entre la paleta de catálogo/modelos (LibraryPalette)
 * y el inspector de propiedades de elementos (PropertiesPanel).
 */
import React from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  FloorPlanMetadata,
  GlobalOffset3D,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  SceneObjectCatalogItem,
  WallShapeType,
} from "@/domain/types";
import { ActiveToolMode, SelectedEntityRef } from "@/presentation/components/Canvas2DViewport";
import { Button } from "@/presentation/components/ui";
import { LibraryPalette } from "./LibraryPalette";
import { PropertiesPanel } from "./PropertiesPanel";

export interface WorkspaceLeftSidebarProps {
  leftTab: "palette" | "inspector";
  setLeftTab: (tab: "palette" | "inspector") => void;
  // Propiedades para LibraryPalette
  catalog: CameraCatalogItem[];
  objectsCatalog?: SceneObjectCatalogItem[];
  setToolMode: (mode: ActiveToolMode) => void;
  onCustomGlbUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectDemoProject: () => void;
  onQuickAddCamera?: (catalogId: string) => void;
  onQuickAddObject?: (presetOrCatalogId: string) => void;
  onImportFloorplan?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  hasFloorplan?: boolean;
  onRemoveFloorplan?: () => void;
  floorplanDimensions?: { width: number; height: number } | null;
  // Propiedades para PropertiesPanel
  toolMode: ActiveToolMode;
  wallDrawShape: WallShapeType;
  onChangeWallDrawShape: (shape: WallShapeType) => void;
  floorPlan: FloorPlanMetadata;
  globalOffset3D?: GlobalOffset3D;
  onUpdateGlobalOffset3D: (patch: Partial<GlobalOffset3D>) => void;
  onResetGlobalOffset3D: () => void;
  selected: SelectedEntityRef | null;
  selectedCamera: PlacedCamera | null;
  selectedWall: PlacedWall | null;
  selectedObject: PlacedSceneObject | null;
  cameraAnalysis: CameraAnalysisResult | null;
  onUpdateCamera: (patch: Partial<PlacedCamera>) => void;
  onDuplicateCamera: () => void;
  onDeleteCamera: () => void;
  onUpdateWall: (patch: Partial<PlacedWall>) => void;
  onDuplicateWall?: () => void;
  onDeleteWall: () => void;
  onUpdateObject: (patch: Partial<PlacedSceneObject>) => void;
  onDeleteObject: () => void;
  onDeselect: () => void;
}

export const WorkspaceLeftSidebar: React.FC<WorkspaceLeftSidebarProps> = ({
  leftTab,
  setLeftTab,
  catalog,
  objectsCatalog,
  setToolMode,
  onCustomGlbUpload,
  onSelectDemoProject,
  onQuickAddCamera,
  onQuickAddObject,
  onImportFloorplan,
  hasFloorplan,
  onRemoveFloorplan,
  floorplanDimensions,
  toolMode,
  wallDrawShape,
  onChangeWallDrawShape,
  floorPlan,
  globalOffset3D,
  onUpdateGlobalOffset3D,
  onResetGlobalOffset3D,
  selected,
  selectedCamera,
  selectedWall,
  selectedObject,
  cameraAnalysis,
  onUpdateCamera,
  onDuplicateCamera,
  onDeleteCamera,
  onUpdateWall,
  onDuplicateWall,
  onDeleteWall,
  onUpdateObject,
  onDeleteObject,
  onDeselect,
}) => {
  return (
    <aside className="col-span-3 flex flex-col overflow-hidden border-r border-slate-200 bg-white shadow-2xs">
      {/* Pestañas Librería vs Propiedades */}
      <div className="grid grid-cols-2 border-b border-slate-200 text-xs font-semibold bg-slate-50">
        <Button
          variant={leftTab === "palette" ? "primary" : "ghost"}
          size="md"
          fullWidth
          onClick={() => setLeftTab("palette")}
          className={`rounded-none border-b-2 py-2.5 ${
            leftTab === "palette"
              ? "border-[#005BAA] font-bold"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Librería
        </Button>
        <Button
          variant={leftTab === "inspector" ? "primary" : "ghost"}
          size="md"
          fullWidth
          onClick={() => setLeftTab("inspector")}
          className={`rounded-none border-b-2 py-2.5 ${
            leftTab === "inspector"
              ? "border-[#005BAA] font-bold"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Propiedades
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 text-xs">
        {leftTab === "palette" ? (
          <LibraryPalette
            catalog={catalog}
            objectsCatalog={objectsCatalog}
            setToolMode={setToolMode}
            onCustomGlbUpload={onCustomGlbUpload}
            onSelectDemoProject={onSelectDemoProject}
            onQuickAddCamera={onQuickAddCamera}
            onQuickAddObject={onQuickAddObject}
            onImportFloorplan={onImportFloorplan}
            hasFloorplan={hasFloorplan}
            onRemoveFloorplan={onRemoveFloorplan}
            floorplanDimensions={floorplanDimensions}
          />
        ) : (
          <PropertiesPanel
            toolMode={toolMode}
            wallDrawShape={wallDrawShape}
            onChangeWallDrawShape={onChangeWallDrawShape}
            floorPlan={floorPlan}
            globalOffset3D={globalOffset3D}
            onUpdateGlobalOffset3D={onUpdateGlobalOffset3D}
            onResetGlobalOffset3D={onResetGlobalOffset3D}
            selected={selected}
            selectedCamera={selectedCamera}
            selectedWall={selectedWall}
            selectedObject={selectedObject}
            cameraAnalysis={cameraAnalysis}
            onUpdateCamera={onUpdateCamera}
            onDuplicateCamera={onDuplicateCamera}
            onDeleteCamera={onDeleteCamera}
            onUpdateWall={onUpdateWall}
            onDuplicateWall={onDuplicateWall}
            onDeleteWall={onDeleteWall}
            onUpdateObject={onUpdateObject}
            onDeleteObject={onDeleteObject}
            onDeselect={onDeselect}
          />
        )}
      </div>
    </aside>
  );
};

