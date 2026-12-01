/**
 * Capa de Presentación - Layout: WorkspaceRightSidebar
 * Responsabilidad Única (SRP): Presentar la columna derecha del espacio de trabajo,
 * combinando el visor 3D POV exacto con simulación de entorno Three.js y el lienzo
 * 2D de elevación lateral con perfil vertical y cálculo de punto ciego.
 */
import React from "react";
import { ExternalLink } from "lucide-react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  GlobalOffset3D,
  PlacedCamera,
  ProjectSceneState,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { Viewport3DPov, Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";
import { SideElevationCanvas } from "@/presentation/components/SideElevationCanvas";
import { Button } from "@/presentation/components/ui";

export interface WorkspaceRightSidebarProps {
  viewport3dRef: React.RefObject<Viewport3DPovHandle | null>;
  scene: ProjectSceneState;
  catalog?: CameraCatalogItem[];
  objectsCatalog?: SceneObjectCatalogItem[];
  activeCamera: PlacedCamera | null;
  analyses: Record<string, CameraAnalysisResult>;
  activeAnalysis: CameraAnalysisResult | null;
  onSelectCamera: (cameraId: string) => void;
  onUpdateGlobalOffset3D?: (patch: Partial<GlobalOffset3D>) => void;
  onResetGlobalOffset3D?: () => void;
  onDetachViewport?: () => void;
}

export const WorkspaceRightSidebar: React.FC<WorkspaceRightSidebarProps> = ({
  viewport3dRef,
  scene,
  catalog,
  objectsCatalog,
  activeCamera,
  analyses,
  activeAnalysis,
  onSelectCamera,
  onUpdateGlobalOffset3D,
  onResetGlobalOffset3D,
  onDetachViewport,
}) => {
  return (
    <section className="flex h-full w-[34%] min-w-[330px] max-w-[540px] shrink-0 flex-col overflow-hidden border-l border-slate-200 bg-white">
      {onDetachViewport && (
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5">
          <span className="text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
            Renderizado 3D &amp; Elevación
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onDetachViewport}
            icon={<ExternalLink className="h-3 w-3" />}
            title="Desacoplar panel 3D hacia una ventana independiente (multi-monitor)"
          >
            Desacoplar 3D
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col">
        {/* Visor 3D POV Exacto de Cámara y Entorno Global Three.js */}
        <div className="min-h-0 flex-[2.2_1_0%] border-b border-slate-200">
          <Viewport3DPov
            ref={viewport3dRef}
            scene={scene}
            catalog={catalog}
            objectsCatalog={objectsCatalog}
            activeCameraId={activeCamera?.id ?? null}
            analyses={analyses}
            onSelectCamera={onSelectCamera}
            onUpdateGlobalOffset3D={onUpdateGlobalOffset3D}
            onResetGlobalOffset3D={onResetGlobalOffset3D}
          />
        </div>

        {/* Visor 2D de Elevación Lateral y Cono Vertical */}
        <div className="min-h-0 flex-[1_1_0%]">
          <SideElevationCanvas
            camera={activeCamera}
            analysis={activeAnalysis}
            objects={scene.objects}
          />
        </div>
      </div>
    </section>
  );
};

