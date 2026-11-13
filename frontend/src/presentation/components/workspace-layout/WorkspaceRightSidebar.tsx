/**
 * Capa de Presentación - Layout: WorkspaceRightSidebar
 * Responsabilidad Única (SRP): Presentar la columna derecha del espacio de trabajo,
 * combinando el visor 3D POV exacto con simulación de entorno Three.js y el lienzo
 * 2D de elevación lateral con perfil vertical y cálculo de punto ciego.
 */
import React from "react";
import {
  CameraAnalysisResult,
  GlobalOffset3D,
  PlacedCamera,
  ProjectSceneState,
} from "@/domain/types";
import { Viewport3DPov, Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";
import { SideElevationCanvas } from "@/presentation/components/SideElevationCanvas";

export interface WorkspaceRightSidebarProps {
  viewport3dRef: React.RefObject<Viewport3DPovHandle | null>;
  scene: ProjectSceneState;
  activeCamera: PlacedCamera | null;
  analyses: Record<string, CameraAnalysisResult>;
  activeAnalysis: CameraAnalysisResult | null;
  onSelectCamera: (cameraId: string) => void;
  onUpdateGlobalOffset3D?: (patch: Partial<GlobalOffset3D>) => void;
  onResetGlobalOffset3D?: () => void;
}

export const WorkspaceRightSidebar: React.FC<WorkspaceRightSidebarProps> = ({
  viewport3dRef,
  scene,
  activeCamera,
  analyses,
  activeAnalysis,
  onSelectCamera,
  onUpdateGlobalOffset3D,
  onResetGlobalOffset3D,
}) => {
  return (
    <section className="col-span-4 flex h-full flex-col overflow-hidden border-l border-slate-200 bg-white">
      {/* Visor 3D POV Exacto de Cámara y Entorno Global Three.js */}
      <div className="h-[64%] border-b border-slate-200">
        <Viewport3DPov
          ref={viewport3dRef}
          scene={scene}
          activeCameraId={activeCamera?.id ?? null}
          analyses={analyses}
          onSelectCamera={onSelectCamera}
          onUpdateGlobalOffset3D={onUpdateGlobalOffset3D}
          onResetGlobalOffset3D={onResetGlobalOffset3D}
        />
      </div>

      {/* Visor 2D de Elevación Lateral y Cono Vertical */}
      <div className="h-[36%]">
        <SideElevationCanvas
          camera={activeCamera}
          analysis={activeAnalysis}
          objects={scene.objects}
        />
      </div>
    </section>
  );
};

