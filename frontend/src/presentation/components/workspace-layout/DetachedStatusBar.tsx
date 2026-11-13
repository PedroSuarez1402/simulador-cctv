"use client";

/**
 * Capa de Presentación - Layout: DetachedStatusBar
 * Responsabilidad Única (SRP): Mostrar la barra de estado en la ventana principal
 * cuando el visor 3D se encuentra desacoplado, permitiendo traer la ventana al frente
 * o reacoplar el componente.
 */
import React from "react";
import { ExternalLink, Minimize2, Monitor } from "lucide-react";
import { Button } from "@/presentation/components/ui";

export interface DetachedStatusBarProps {
  onFocusWindow: () => void;
  onReattach: () => void;
}

export const DetachedStatusBar: React.FC<DetachedStatusBarProps> = ({
  onFocusWindow,
  onReattach,
}) => {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-200 bg-sky-50/90 px-4 py-1.5 text-xs text-slate-800">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        <Monitor className="h-3.5 w-3.5 text-[#005BAA]" />
        <span className="font-semibold text-slate-900">
          Visor 3D desacoplado en ventana independiente
        </span>
        <span className="hidden text-[11px] text-slate-500 sm:inline">
          Sincronización en tiempo real activa · Lienzo 2D expandido al 100%
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={onFocusWindow}
          icon={<ExternalLink className="h-3.5 w-3.5" />}
        >
          Traer ventana al frente
        </Button>
        <Button
          type="button"
          variant="primary"
          size="xs"
          onClick={onReattach}
          icon={<Minimize2 className="h-3.5 w-3.5" />}
        >
          Reacoplar / Regresar componente
        </Button>
      </div>
    </div>
  );
};
