"use client";

/**
 * Capa de Presentación - Espacio 2D: CanvasStatusPill
 * Responsabilidad Única (SRP): Píldora inferior izquierda del lienzo 2D con coordenadas
 * métricas en vivo (X, Y), controles integrados de zoom (- / % / + / Ajustar) y acceso
 * directo al modal de calibración de escala.
 */
import React from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { Button } from "@/presentation/components/ui";

export interface CanvasStatusPillProps {
  cursorX: number;
  cursorY: number;
  zoom: number;
  scalePxPerMeter: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitToScreen: () => void;
  onOpenScaleModal?: () => void;
}

export const CanvasStatusPill: React.FC<CanvasStatusPillProps> = ({
  cursorX,
  cursorY,
  zoom,
  scalePxPerMeter,
  onZoomIn,
  onZoomOut,
  onFitToScreen,
  onOpenScaleModal,
}) => {
  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/95 bg-white/95 px-3 py-1.5 font-mono text-xs text-slate-700 shadow-md backdrop-blur-xs select-none">
      <span>
        X: <strong className="font-semibold text-sky-700">{cursorX.toFixed(2)}m</strong>
      </span>
      <span className="text-slate-300">|</span>
      <span>
        Y: <strong className="font-semibold text-sky-700">{cursorY.toFixed(2)}m</strong>
      </span>
      <span className="text-slate-300">|</span>

      {/* Controles compactos de Zoom (- / % / + / Ajustar) */}
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onZoomOut}
          icon={<Minus className="h-3 w-3" />}
          title="Alejar plano (-)"
          aria-label="Alejar plano"
        />
        <span className="min-w-[42px] text-center font-semibold text-slate-900">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onZoomIn}
          icon={<Plus className="h-3 w-3" />}
          title="Acercar plano (+)"
          aria-label="Acercar plano"
        />
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={onFitToScreen}
          icon={<Maximize2 className="h-3 w-3" />}
          className="ml-0.5 font-sans"
          title="Encuadrar plano completo en pantalla"
        >
          Ajustar
        </Button>
      </div>

      <span className="text-slate-300">|</span>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        onClick={onOpenScaleModal}
        className="gap-1.5 rounded px-1.5 py-0.5 font-mono text-slate-700 hover:bg-slate-100"
        title="Haz clic para calibrar o ajustar la escala del plano"
      >
        <span>Escala:</span>
        <strong className="font-semibold text-emerald-700 underline decoration-dotted">
          {scalePxPerMeter} px/m
        </strong>
      </Button>
    </div>
  );
};
