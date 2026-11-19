/**
 * Capa de Presentación - Layout: Toolbar
 * Barra de herramientas principal para selección de modos (selección, mover lienzo, muros, vidrio, calibrar),
 * historial de acciones (Deshacer/Rehacer), ajuste de zoom y catálogo de cámaras.
 * Implementa el componente atómico Button para consistencia visual y accesibilidad.
 */
import React from "react";
import {
  MousePointer,
  Hand,
  BrickWall,
  Eye,
  Ruler,
  Undo2,
  Redo2,
  Maximize2,
  Layers,
  Database,
} from "lucide-react";
import { ActiveToolMode } from "@/presentation/hooks/useCanvasDraw";
import { Button } from "@/presentation/components/ui";

export interface ToolbarProps {
  toolMode: ActiveToolMode;
  setToolMode: (mode: ActiveToolMode) => void;
  showAllDoriCones: boolean;
  setShowAllDoriCones: (show: boolean) => void;
  onFitToScreen: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onOpenCatalog: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  toolMode,
  setToolMode,
  showAllDoriCones,
  setShowAllDoriCones,
  onFitToScreen,
  onUndo,
  onRedo,
  canUndo = true,
  canRedo = true,
  onOpenCatalog,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-200 bg-white/95 px-3 py-1.5 text-xs select-none shadow-2xs text-slate-700">
      {/* Modos de Herramienta */}
      <div className="flex items-center gap-1">
        <Button
          variant={toolMode === "select" ? "primary" : "secondary"}
          size="sm"
          onClick={() => setToolMode("select")}
          icon={<MousePointer className="h-3.5 w-3.5" />}
          title="Modo Selección, Mover y Editar Elementos (V)"
        >
          Seleccionar
        </Button>

        <Button
          variant={toolMode === "pan" ? "primary" : "secondary"}
          size="sm"
          onClick={() => setToolMode("pan")}
          icon={<Hand className="h-3.5 w-3.5" />}
          title="Desplazar vista del plano (H)"
        >
          Mover Plano
        </Button>

        <div className="h-4 w-[1px] bg-slate-200 mx-1" />

        <Button
          variant={toolMode === "draw_wall_muro" ? "warning" : "secondary"}
          size="sm"
          onClick={() => setToolMode("draw_wall_muro")}
          icon={<BrickWall className={`h-3.5 w-3.5 ${toolMode === "draw_wall_muro" ? "text-white" : "text-amber-600"}`} />}
          title="Trazar Muro Opaco"
        >
          Muro
        </Button>

        <Button
          variant={toolMode === "draw_wall_vidrio" ? "teal" : "secondary"}
          size="sm"
          onClick={() => setToolMode("draw_wall_vidrio")}
          icon={<Eye className={`h-3.5 w-3.5 ${toolMode === "draw_wall_vidrio" ? "text-white" : "text-teal-600"}`} />}
          title="Trazar Tabique de Vidrio Translúcido"
        >
          Vidrio
        </Button>

        <Button
          variant={toolMode === "calibrate_scale" ? "success" : "secondary"}
          size="sm"
          onClick={() => setToolMode("calibrate_scale")}
          icon={<Ruler className={`h-3.5 w-3.5 ${toolMode === "calibrate_scale" ? "text-white" : "text-emerald-600"}`} />}
          title="Cinta Métrica y Calibrar Escala Real"
        >
          Calibrar
        </Button>
      </div>

      {/* Acciones de Edición, Zoom y Visualización */}
      <div className="flex items-center gap-1.5">
        <Button
          variant="secondary"
          size="icon-sm"
          onClick={onUndo}
          disabled={!canUndo}
          icon={<Undo2 className="h-3.5 w-3.5" />}
          title="Deshacer (Ctrl+Z)"
        />

        <Button
          variant="secondary"
          size="icon-sm"
          onClick={onRedo}
          disabled={!canRedo}
          icon={<Redo2 className="h-3.5 w-3.5" />}
          title="Rehacer (Ctrl+Y)"
        />

        <Button
          variant="secondary"
          size="sm"
          onClick={onFitToScreen}
          icon={<Maximize2 className="h-3.5 w-3.5" />}
          title="Ajustar Plano a la Pantalla"
        >
          Ajustar
        </Button>

        <Button
          variant={showAllDoriCones ? "outline" : "secondary"}
          size="sm"
          onClick={() => setShowAllDoriCones(!showAllDoriCones)}
          icon={<Layers className="h-3.5 w-3.5 text-sky-700" />}
          className={showAllDoriCones ? "bg-sky-50 text-sky-800 border-sky-200" : ""}
          title="Alternar conos DORI de todas las cámaras"
        >
          Conos DORI
        </Button>

        <div className="h-4 w-[1px] bg-slate-200 mx-1" />

        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenCatalog}
          icon={<Database className="h-3.5 w-3.5 text-sky-700" />}
          title="Abrir Catálogo de Cámaras"
        >
          Catálogo
        </Button>
      </div>
    </div>
  );
};
