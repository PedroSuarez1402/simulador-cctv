"use client";

import React from "react";
import { Compass, RotateCcw, Crosshair } from "lucide-react";
import { GlobalOffset3D } from "@/domain/types";
import { Button, Input } from "@/presentation/components/ui";

interface GlobalOffsetPanelProps {
  offset: GlobalOffset3D;
  planCenter?: { centerX: number; centerZ: number };
  onChangeOffset: (patch: Partial<GlobalOffset3D>) => void;
  onResetOffset: () => void;
  onCenterOrbitView?: () => void;
  variant?: "sidebar" | "compact";
}

const AXES: ReadonlyArray<{ key: keyof GlobalOffset3D; label: string; shortLabel: string }> = [
  { key: "x", label: "Eje X (m)", shortLabel: "X (m)" },
  { key: "y", label: "Eje Y (m)", shortLabel: "Y (m)" },
  { key: "z", label: "Eje Z (m)", shortLabel: "Z (m)" },
];

/**
 * Panel reutilizable de controles manuales de desfase 3D (Ejes X, Y, Z)
 * sobre la escena auto-centrada en el origen (0,0,0) de Three.js.
 */
export function GlobalOffsetPanel({
  offset,
  planCenter,
  onChangeOffset,
  onResetOffset,
  onCenterOrbitView,
  variant = "sidebar",
}: GlobalOffsetPanelProps) {
  const isZeroOffset = offset.x === 0 && offset.y === 0 && offset.z === 0;

  const handleAxisChange = (axis: keyof GlobalOffset3D, rawValue: string) => {
    const parsed = parseFloat(rawValue);
    onChangeOffset({ [axis]: Number.isFinite(parsed) ? parsed : 0 });
  };

  if (variant === "compact") {
    return (
      <div className="shrink-0 border-t border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-700">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-slate-800">
            <Compass className="h-3.5 w-3.5 text-[#005BAA]" />
            <span>Desfase Global 3D</span>
          </div>
          <div className="flex items-center gap-1.5">
            {onCenterOrbitView && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={onCenterOrbitView}
                icon={<Crosshair className="h-3 w-3" />}
                title="Apuntar OrbitControls al origen (0,0,0)"
              >
                Centrar (0,0,0)
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={isZeroOffset}
              onClick={onResetOffset}
              icon={<RotateCcw className="h-3 w-3" />}
              title="Restablecer desfase manual a 0, 0, 0"
            >
              Reset
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {AXES.map((axis) => (
            <Input
              key={axis.key}
              type="number"
              step="0.1"
              inputSize="sm"
              label={axis.shortLabel}
              value={Number.isFinite(offset[axis.key]) ? offset[axis.key] : 0}
              onChange={(e) => handleAxisChange(axis.key, e.target.value)}
              className="font-mono text-xs"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold tracking-wide text-[#005BAA] uppercase">
            Entorno 3D Global
          </p>
          <h4 className="text-xs font-semibold text-slate-900">
            Centrado y Desfase Manual
          </h4>
        </div>
        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700">
          Origen (0,0,0)
        </span>
      </div>

      {planCenter && (
        <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">
          Centro automático del plano:{" "}
          <span className="font-mono font-medium text-slate-800">
            (-{planCenter.centerX.toFixed(2)}m, 0m, -{planCenter.centerZ.toFixed(2)}m)
          </span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        {AXES.map((axis) => (
          <Input
            key={axis.key}
            type="number"
            step="0.1"
            inputSize="sm"
            label={axis.label}
            value={Number.isFinite(offset[axis.key]) ? offset[axis.key] : 0}
            onChange={(e) => handleAxisChange(axis.key, e.target.value)}
            className="bg-white font-mono text-xs"
          />
        ))}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        Desplaza únicamente el grupo visual 3D sin alterar los cálculos ópticos DORI ni el
        raycasting del plano 2D.
      </p>

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          fullWidth={!onCenterOrbitView}
          disabled={isZeroOffset}
          onClick={onResetOffset}
          icon={<RotateCcw className="h-3 w-3" />}
        >
          Restablecer (0,0,0)
        </Button>
        {onCenterOrbitView && (
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={onCenterOrbitView}
            icon={<Crosshair className="h-3 w-3" />}
          >
            Centrar Vista
          </Button>
        )}
      </div>
    </div>
  );
}
