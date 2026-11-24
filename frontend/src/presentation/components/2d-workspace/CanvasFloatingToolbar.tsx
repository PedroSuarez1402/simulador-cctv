"use client";

/**
 * Capa de Presentación - Espacio 2D: CanvasFloatingToolbar
 * Responsabilidad Única (SRP): Barra flotante centrada sobre el lienzo 2D con las
 * herramientas principales de edición (Seleccionar, Mover Plano, Muro, Vidrio, Calibrar)
 * y control de historial (Deshacer / Rehacer) usando átomos Button.
 */
import React from "react";
import {
  BrickWall,
  Eye,
  Hand,
  MousePointer,
  Redo2,
  Ruler,
  Undo2,
} from "lucide-react";
import { ActiveToolMode } from "@/presentation/hooks/useCanvasDraw";
import { Button } from "@/presentation/components/ui";

export interface CanvasFloatingToolbarProps {
  toolMode: ActiveToolMode;
  setToolMode: (mode: ActiveToolMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

export const CanvasFloatingToolbar: React.FC<CanvasFloatingToolbarProps> = ({
  toolMode,
  setToolMode,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
}) => {
  return (
    <div
      role="toolbar"
      aria-label="Herramientas de dibujo y navegación 2D"
      className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-2xl border border-slate-200/95 bg-white/95 px-2 py-1.5 text-xs text-slate-700 shadow-md backdrop-blur-xs select-none max-w-[calc(100%-1.5rem)] overflow-x-auto"
    >
      <Button
        variant={toolMode === "select" ? "primary" : "ghost"}
        size="xs"
        onClick={() => setToolMode("select")}
        icon={<MousePointer className="h-3.5 w-3.5" />}
        title="Modo Selección, Mover y Editar Elementos (V)"
      >
        Seleccionar
      </Button>

      <Button
        variant={toolMode === "pan" ? "primary" : "ghost"}
        size="xs"
        onClick={() => setToolMode("pan")}
        icon={<Hand className="h-3.5 w-3.5" />}
        title="Desplazar vista del plano (H)"
      >
        Mover Plano
      </Button>

      <div className="mx-0.5 h-4 w-px shrink-0 bg-slate-200" />

      <Button
        variant={toolMode === "draw_wall_muro" ? "warning" : "ghost"}
        size="xs"
        onClick={() => setToolMode("draw_wall_muro")}
        icon={
          <BrickWall
            className={`h-3.5 w-3.5 ${
              toolMode === "draw_wall_muro" ? "text-white" : "text-amber-600"
            }`}
          />
        }
        title="Trazar Muro Opaco"
      >
        Muro
      </Button>

      <Button
        variant={toolMode === "draw_wall_vidrio" ? "teal" : "ghost"}
        size="xs"
        onClick={() => setToolMode("draw_wall_vidrio")}
        icon={
          <Eye
            className={`h-3.5 w-3.5 ${
              toolMode === "draw_wall_vidrio" ? "text-white" : "text-teal-600"
            }`}
          />
        }
        title="Trazar Tabique de Vidrio Translúcido"
      >
        Vidrio
      </Button>

      <Button
        variant={toolMode === "calibrate_scale" ? "success" : "ghost"}
        size="xs"
        onClick={() => setToolMode("calibrate_scale")}
        icon={
          <Ruler
            className={`h-3.5 w-3.5 ${
              toolMode === "calibrate_scale" ? "text-white" : "text-emerald-600"
            }`}
          />
        }
        title="Cinta Métrica y Calibrar Escala Real"
      >
        Calibrar
      </Button>

      <div className="mx-0.5 h-4 w-px shrink-0 bg-slate-200" />

      <Button
        variant="ghost"
        size="icon-xs"
        onClick={onUndo}
        disabled={!canUndo}
        icon={<Undo2 className="h-3.5 w-3.5" />}
        title="Deshacer (Ctrl+Z)"
        aria-label="Deshacer"
      />

      <Button
        variant="ghost"
        size="icon-xs"
        onClick={onRedo}
        disabled={!canRedo}
        icon={<Redo2 className="h-3.5 w-3.5" />}
        title="Rehacer (Ctrl+Y)"
        aria-label="Rehacer"
      />
    </div>
  );
};
