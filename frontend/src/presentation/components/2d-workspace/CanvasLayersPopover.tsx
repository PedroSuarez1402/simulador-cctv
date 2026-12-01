"use client";

/**
 * Capa de Presentación - Espacio 2D: CanvasLayersPopover
 * Responsabilidad Única (SRP): Selector flotante en la esquina superior derecha del
 * lienzo 2D para alternar capas visuales (Conos DORI, Etiquetas de Cámaras, Etiquetas
 * de Objetos 3D, Muros y Vidrios, Objetos 3D) y píldora compacta de Visor 3D desacoplado.
 */
import React, { useState } from "react";
import {
  BrickWall,
  Box,
  Camera,
  ExternalLink,
  EyeOff,
  Layers,
  Minimize2,
  Monitor,
  Radar,
  ScanLine,
  Tag,
} from "lucide-react";
import { CanvasLayerVisibility } from "@/presentation/hooks/useCanvasDraw";
import { Button } from "@/presentation/components/ui";

export interface CanvasLayersPopoverProps {
  layers: CanvasLayerVisibility;
  onToggleLayer: (key: keyof CanvasLayerVisibility) => void;
  isDetached3D?: boolean;
  onFocusDetachedWindow?: () => void;
  onReattach3D?: () => void;
}

const LAYER_ITEMS: Array<{
  key: keyof CanvasLayerVisibility;
  label: string;
  hint?: string;
  icon: React.ReactNode;
}> = [
  {
    key: "doriCones",
    label: "Conos DORI",
    hint: "Oculto: muestra solo cámara activa",
    icon: <Radar className="h-3.5 w-3.5 text-sky-600" />,
  },
  {
    key: "occlusionShadows",
    label: "Sombras de oclusión",
    hint: "Solo cámara seleccionada (área tras muros)",
    icon: <EyeOff className="h-3.5 w-3.5 text-slate-500" />,
  },
  {
    key: "lprZones",
    label: "Zonas LPR",
    hint: "Tramo efectivo de lectura de placas",
    icon: <ScanLine className="h-3.5 w-3.5 text-cyan-600" />,
  },
  {
    key: "cameraLabels",
    label: "Etiquetas de Cámaras",
    icon: <Camera className="h-3.5 w-3.5 text-[#005BAA]" />,
  },
  {
    key: "objectLabels",
    label: "Etiquetas de Objetos 3D",
    hint: "Ocultas: visibles en hover o selección",
    icon: <Tag className="h-3.5 w-3.5 text-slate-600" />,
  },
  {
    key: "wallsAndGlass",
    label: "Muros y Vidrios",
    icon: <BrickWall className="h-3.5 w-3.5 text-amber-600" />,
  },
  {
    key: "objects3D",
    label: "Objetos 3D",
    icon: <Box className="h-3.5 w-3.5 text-emerald-600" />,
  },
];

export const CanvasLayersPopover: React.FC<CanvasLayersPopoverProps> = ({
  layers,
  onToggleLayer,
  isDetached3D = false,
  onFocusDetachedWindow,
  onReattach3D,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="pointer-events-auto flex items-center gap-2 select-none">
      {/* Píldora compacta cuando el Visor 3D está desacoplado en otro monitor */}
      {isDetached3D && (
        <div className="flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white/95 px-2.5 py-1 text-[11px] text-slate-700 shadow-md backdrop-blur-xs">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          <Monitor className="h-3.5 w-3.5 text-[#005BAA]" />
          <span className="hidden xl:inline font-semibold text-slate-800">3D Externo</span>
          {onFocusDetachedWindow && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onFocusDetachedWindow}
              icon={<ExternalLink className="h-3 w-3" />}
              title="Traer ventana 3D desacoplada al frente"
            >
              Traer al frente
            </Button>
          )}
          {onReattach3D && (
            <Button
              type="button"
              variant="primary"
              size="xs"
              onClick={onReattach3D}
              icon={<Minimize2 className="h-3 w-3" />}
              title="Reacoplar visor 3D al panel derecho"
            >
              Reacoplar
            </Button>
          )}
        </div>
      )}

      {/* Botón y Popover de Capas 2D */}
      <div className="relative">
        <Button
          type="button"
          variant={isOpen ? "primary" : "white"}
          size="sm"
          onClick={() => setIsOpen((prev) => !prev)}
          icon={
            <Layers
              className={`h-3.5 w-3.5 ${isOpen ? "text-white" : "text-[#005BAA]"}`}
            />
          }
          className="rounded-xl shadow-md border-slate-200/95"
          title="Controlar capas visibles sobre el plano 2D"
        >
          Capas
        </Button>

        {isOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setIsOpen(false)} />
            <div className="absolute right-0 top-full mt-2 z-30 w-64 rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-800 shadow-xl">
              <div className="mb-2 border-b border-slate-100 pb-1.5 font-bold text-slate-900 flex items-center justify-between">
                <span>Capas del Lienzo 2D</span>
                <span className="text-[10px] font-normal text-slate-400">Vista activa</span>
              </div>

              <div className="space-y-1.5">
                {LAYER_ITEMS.map((item) => {
                  const checked = layers[item.key];
                  return (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 transition hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleLayer(item.key)}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-[#005BAA]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-medium text-slate-800">
                          {item.icon}
                          <span>{item.label}</span>
                        </div>
                        {item.hint && (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {item.hint}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
