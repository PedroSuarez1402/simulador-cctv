/**
 * Capa de Presentación - Layout: PropertiesPanel
 * Responsabilidad Única (SRP): Orquestador del panel lateral de inspección.
 * Despacha la entidad seleccionada a su subcomponente especializado
 * (CameraPropertiesSection, WallPropertiesSection, ObjectPropertiesSection)
 * o muestra el panel de desfase global 3D cuando no hay selección activa.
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
  WallShapeType,
} from "@/domain/types";
import {
  computeFloorplanCenter3D,
  normalizeGlobalOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import {
  ActiveToolMode,
  SelectedEntityRef,
} from "@/presentation/hooks/useCanvasDraw";
import { GlobalOffsetPanel } from "./GlobalOffsetPanel";
import { WallDrawingModePanel } from "./WallDrawingModePanel";
import { CameraPropertiesSection } from "./CameraPropertiesSection";
import { WallPropertiesSection } from "./WallPropertiesSection";
import { ObjectPropertiesSection } from "./ObjectPropertiesSection";

export interface PropertiesPanelProps {
  catalog?: CameraCatalogItem[];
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

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  catalog,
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
  const isDrawingWallTool =
    toolMode === "draw_wall_muro" || toolMode === "draw_wall_vidrio";

  const drawingModeHeader = isDrawingWallTool ? (
    <WallDrawingModePanel
      toolMode={toolMode}
      wallDrawShape={wallDrawShape}
      onChangeWallDrawShape={onChangeWallDrawShape}
    />
  ) : null;

  if (!selected) {
    if (isDrawingWallTool) {
      return (
        <div className="flex flex-col text-xs text-slate-800">
          {drawingModeHeader}
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-slate-500">
            <p className="font-medium text-slate-700">Herramienta lista en el lienzo 2D</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Traza la figura sobre el plano para crear el volumen y editar su altura o medidas aquí.
            </p>
          </div>
        </div>
      );
    }

    const planCenter = computeFloorplanCenter3D(floorPlan);

    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-slate-500 text-xs">
          <p className="font-medium text-slate-600">Ningún elemento seleccionado.</p>
          <p className="mt-1 text-[11px] text-slate-400">
            Haz clic en una cámara, muro u objeto del plano para inspeccionar y ajustar sus propiedades.
          </p>
        </div>

        <GlobalOffsetPanel
          variant="sidebar"
          offset={normalizeGlobalOffset3D(globalOffset3D)}
          planCenter={{ centerX: planCenter.centerX, centerZ: planCenter.centerZ }}
          onChangeOffset={onUpdateGlobalOffset3D}
          onResetOffset={onResetGlobalOffset3D}
        />
      </div>
    );
  }

  if (selectedCamera) {
    return (
      <>
        {drawingModeHeader}
        <CameraPropertiesSection
          camera={selectedCamera}
          catalog={catalog}
          cameraAnalysis={cameraAnalysis}
          onUpdateCamera={onUpdateCamera}
          onDuplicateCamera={onDuplicateCamera}
          onDeleteCamera={onDeleteCamera}
        />
      </>
    );
  }

  if (selectedWall) {
    return (
      <>
        {drawingModeHeader}
        <WallPropertiesSection
          wall={selectedWall}
          onUpdateWall={onUpdateWall}
          onDuplicateWall={onDuplicateWall}
          onDeleteWall={onDeleteWall}
          onDeselect={onDeselect}
        />
      </>
    );
  }

  if (selectedObject) {
    return (
      <>
        {drawingModeHeader}
        <ObjectPropertiesSection
          object={selectedObject}
          onUpdateObject={onUpdateObject}
          onDeleteObject={onDeleteObject}
          onDeselect={onDeselect}
        />
      </>
    );
  }

  return null;
};
