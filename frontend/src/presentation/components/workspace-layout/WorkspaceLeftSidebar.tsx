/**
 * Capa de Presentación - Layout: WorkspaceLeftSidebar
 * Responsabilidad Única (SRP): Columna izquierda colapsable del simulador CCTV,
 * alternando entre la librería compacta (LibraryPalette) y el inspector (PropertiesPanel),
 * con botón discreto (< / >) para expandir el espacio útil del lienzo 2D.
 */
import React from "react";
import { ChevronLeft, ChevronRight, Database, SlidersHorizontal } from "lucide-react";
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
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  catalog: CameraCatalogItem[];
  objectsCatalog?: SceneObjectCatalogItem[];
  onCustomGlbUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onQuickAddCamera?: (catalogId: string) => void;
  onQuickAddObject?: (presetOrCatalogId: string) => void;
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
  isCollapsed,
  onToggleCollapse,
  catalog,
  objectsCatalog,
  onCustomGlbUpload,
  onQuickAddCamera,
  onQuickAddObject,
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
  if (isCollapsed) {
    return (
      <aside className="flex h-full w-11 shrink-0 flex-col items-center gap-2 border-r border-slate-200 bg-white py-2.5 shadow-2xs select-none">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={onToggleCollapse}
          icon={<ChevronRight className="h-4 w-4 text-slate-700" />}
          title="Expandir panel izquierdo"
          aria-label="Expandir panel izquierdo"
        />
        <div className="my-0.5 h-px w-6 bg-slate-200" />
        <Button
          type="button"
          variant={leftTab === "palette" ? "primary" : "ghost"}
          size="icon-sm"
          onClick={() => {
            setLeftTab("palette");
            onToggleCollapse();
          }}
          icon={<Database className="h-3.5 w-3.5" />}
          title="Abrir Librería de Cámaras y Objetos 3D"
          aria-label="Abrir Librería"
        />
        <Button
          type="button"
          variant={leftTab === "inspector" ? "primary" : "ghost"}
          size="icon-sm"
          onClick={() => {
            setLeftTab("inspector");
            onToggleCollapse();
          }}
          icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
          title="Abrir Inspector de Propiedades"
          aria-label="Abrir Propiedades"
        />
      </aside>
    );
  }

  return (
    <aside className="flex h-full w-72 xl:w-80 shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white shadow-2xs">
      {/* Pestañas Librería vs Propiedades + Botón Colapsar */}
      <div className="flex shrink-0 items-center border-b border-slate-200 bg-slate-50 text-xs font-semibold">
        <div className="grid flex-1 grid-cols-2">
          <Button
            variant={leftTab === "palette" ? "primary" : "ghost"}
            size="sm"
            fullWidth
            onClick={() => setLeftTab("palette")}
            className={`rounded-none border-b-2 py-2 ${
              leftTab === "palette"
                ? "border-[#005BAA] font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Librería
          </Button>
          <Button
            variant={leftTab === "inspector" ? "primary" : "ghost"}
            size="sm"
            fullWidth
            onClick={() => setLeftTab("inspector")}
            className={`rounded-none border-b-2 py-2 ${
              leftTab === "inspector"
                ? "border-[#005BAA] font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Propiedades
          </Button>
        </div>

        <div className="px-1.5 border-l border-slate-200">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onToggleCollapse}
            icon={<ChevronLeft className="h-4 w-4 text-slate-600" />}
            title="Colapsar panel izquierdo para ampliar el lienzo 2D"
            aria-label="Colapsar panel izquierdo"
          />
        </div>
      </div>

      <div
        className={
          leftTab === "palette"
            ? "flex flex-1 flex-col overflow-hidden p-3 text-xs"
            : "flex-1 overflow-y-auto p-3 text-xs"
        }
      >
        {leftTab === "palette" ? (
          <LibraryPalette
            catalog={catalog}
            objectsCatalog={objectsCatalog}
            onCustomGlbUpload={onCustomGlbUpload}
            onQuickAddCamera={onQuickAddCamera}
            onQuickAddObject={onQuickAddObject}
          />
        ) : (
          <PropertiesPanel
            catalog={catalog}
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
