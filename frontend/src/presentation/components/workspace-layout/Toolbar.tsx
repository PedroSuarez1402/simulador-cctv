/**
 * Capa de Presentación - Layout: Toolbar
 * Barra de herramientas principal para selección de modos (selección, mover lienzo, muros, vidrio, calibrar),
 * historial de acciones (Deshacer/Rehacer), ajuste de zoom y catálogo de cámaras.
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
    <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs select-none">
      {/* Modos de Herramienta */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setToolMode("select")}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
            toolMode === "select"
              ? "bg-sky-600 text-white shadow-sm"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
          title="Modo Selección y Edición (V)"
        >
          <MousePointer className="h-3.5 w-3.5" />
          <span>Seleccionar</span>
        </button>

        <button
          type="button"
          onClick={() => setToolMode("pan")}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
            toolMode === "pan"
              ? "bg-sky-600 text-white shadow-sm"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
          title="Mover Plano (H)"
        >
          <Hand className="h-3.5 w-3.5" />
          <span>Mover</span>
        </button>

        <div className="h-4 w-[1px] bg-slate-800 mx-1" />

        <button
          type="button"
          onClick={() => setToolMode("draw_wall_muro")}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
            toolMode === "draw_wall_muro"
              ? "bg-amber-600 text-white shadow-sm"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
          title="Trazar Muro Opaco"
        >
          <BrickWall className="h-3.5 w-3.5 text-amber-400" />
          <span>Muro</span>
        </button>

        <button
          type="button"
          onClick={() => setToolMode("draw_wall_vidrio")}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
            toolMode === "draw_wall_vidrio"
              ? "bg-cyan-600 text-white shadow-sm"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
          title="Trazar Tabique de Vidrio Translúcido"
        >
          <Eye className="h-3.5 w-3.5 text-cyan-400" />
          <span>Vidrio</span>
        </button>

        <button
          type="button"
          onClick={() => setToolMode("calibrate_scale")}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
            toolMode === "calibrate_scale"
              ? "bg-emerald-600 text-white shadow-sm"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
          title="Calibrar Escala Métrica Real"
        >
          <Ruler className="h-3.5 w-3.5 text-emerald-400" />
          <span>Calibrar</span>
        </button>
      </div>

      {/* Acciones de Edición, Zoom y Visualización */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition"
          title="Deshacer (Ctrl+Z)"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition"
          title="Rehacer (Ctrl+Y)"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onFitToScreen}
          className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300 hover:bg-slate-700 transition"
          title="Ajustar Plano a la Pantalla"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Ajustar</span>
        </button>

        <button
          type="button"
          onClick={() => setShowAllDoriCones(!showAllDoriCones)}
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
            showAllDoriCones
              ? "bg-sky-950 text-sky-400 border border-sky-800/60"
              : "bg-slate-800 text-slate-400"
          }`}
          title="Alternar conos DORI de todas las cámaras"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Conos DORI</span>
        </button>

        <div className="h-4 w-[1px] bg-slate-800 mx-1" />

        <button
          type="button"
          onClick={onOpenCatalog}
          className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/60 px-2.5 py-1 text-sky-300 hover:bg-sky-900/60 transition"
        >
          <Database className="h-3.5 w-3.5" />
          <span>Catálogo</span>
        </button>
      </div>
    </div>
  );
};

