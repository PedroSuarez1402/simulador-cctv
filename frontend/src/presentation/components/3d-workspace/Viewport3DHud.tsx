/**
 * Capa de Presentación - Espacio 3D: Viewport3DHud
 * Responsabilidad Única (SRP): Renderizar la barra superior de selección de modo/cámara,
 * la barra sólida de telemetría óptica encima del canvas WebGL, el listado desplazable
 * de detecciones DORI/LPR debajo del canvas y la barra inferior de controles del sensor.
 */
import React from "react";
import { CameraCatalogItem, PlacedCamera } from "@/domain/types";
import {
  ResolvedCameraSpecs,
  resolvePlacedCameraSpecs,
} from "@/domain/optics/CameraMetadataResolver";
import { Button, Select } from "@/presentation/components/ui";
import {
  Viewport3DTargetsPanel,
  type Viewport3DTargetsPanelProps,
  type VisibleTargetHudItem,
} from "./Viewport3DTargetsPanel";

export { Viewport3DTargetsPanel };
export type { Viewport3DTargetsPanelProps, VisibleTargetHudItem };

export interface Viewport3DToolbarProps {
  viewMode: "pov" | "orbit";
  onChangeViewMode: (mode: "pov" | "orbit") => void;
  cameras: PlacedCamera[];
  catalog?: CameraCatalogItem[];
  activeCameraId: string | null;
  onSelectCamera: (cameraId: string) => void;
}

export const Viewport3DToolbar: React.FC<Viewport3DToolbarProps> = ({
  viewMode,
  onChangeViewMode,
  cameras,
  catalog,
  activeCameraId,
  onSelectCamera,
}) => {
  return (
    <div className="flex shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 shadow-2xs">
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant={viewMode === "pov" ? "primary" : "secondary"}
          size="xs"
          onClick={() => onChangeViewMode("pov")}
          title="Vista POV exacta de la cámara"
        >
          POV
        </Button>
        <Button
          variant={viewMode === "orbit" ? "primary" : "secondary"}
          size="xs"
          onClick={() => onChangeViewMode("orbit")}
          title="Entorno 3D global interactivo"
        >
          3D Global
        </Button>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-1">
        <span className="shrink-0 text-[11px] font-semibold text-slate-500">Cam:</span>
        <Select
          value={activeCameraId ?? ""}
          onChange={(e) => onSelectCamera(e.target.value)}
          selectSize="sm"
          fullWidth
          className="h-7 py-0 text-[11px] font-semibold"
          options={cameras.map((c) => {
            const specs = resolvePlacedCameraSpecs(c, catalog);
            return {
              value: c.id,
              label: `${c.name} · ${specs.brand} (${c.megapixels}MP)`,
            };
          })}
        />
      </div>
    </div>
  );
};

export interface Viewport3DTelemetryBarProps {
  activeCamera: PlacedCamera;
  activeSpecs: ResolvedCameraSpecs;
  sensorBadge: string;
}

export const Viewport3DTelemetryBar: React.FC<Viewport3DTelemetryBarProps> = ({
  activeCamera,
  activeSpecs,
  sensorBadge,
}) => {
  const modePillLabel =
    activeSpecs.category === "fisheye"
      ? "Fisheye"
      : activeSpecs.category === "multisensor"
        ? "Multisensor"
        : null;

  return (
    <div
      className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-b border-slate-800 bg-slate-900 px-2.5 py-1 text-[10.5px] text-white"
      title={`${sensorBadge} · ${activeSpecs.categoryLabel}`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-bold text-sky-300">
          {activeCamera.name} · {activeSpecs.brand} · {activeSpecs.categoryLabel}
        </span>
        {modePillLabel && (
          <span className="rounded border border-sky-400/40 bg-sky-500/20 px-1 py-0.2 text-[9.5px] font-semibold text-sky-200">
            {modePillLabel}
          </span>
        )}
      </div>
      <div className="font-mono text-[10px] text-slate-200">
        H:{activeCamera.mountHeightM.toFixed(1)}m · T:{activeCamera.tiltDeg}° · P:
        {activeCamera.panDeg}° · {activeCamera.focalLengthMm}mm ·{" "}
        {activeSpecs.resolutionWidthPx}×{activeSpecs.resolutionHeightPx}
        {activeSpecs.irRangeM ? ` · IR:${activeSpecs.irRangeM}m` : ""}
      </div>
    </div>
  );
};

export interface Viewport3DControlsBarProps {
  simulateResolution: boolean;
  onToggleSimulateResolution: (checked: boolean) => void;
  nightIrMode: boolean;
  onToggleNightIrMode: (checked: boolean) => void;
  digitalZoom: number;
  onChangeDigitalZoom: (zoom: number) => void;
}

export const Viewport3DControlsBar: React.FC<Viewport3DControlsBarProps> = ({
  simulateResolution,
  onToggleSimulateResolution,
  nightIrMode,
  onToggleNightIrMode,
  digitalZoom,
  onChangeDigitalZoom,
}) => {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-700">
      <label className="flex cursor-pointer items-center gap-1.5 font-medium">
        <input
          type="checkbox"
          checked={simulateResolution}
          onChange={(e) => onToggleSimulateResolution(e.target.checked)}
          className="rounded accent-[#005BAA]"
        />
        <span>Degradación real MP</span>
      </label>

      <label className="flex cursor-pointer items-center gap-1.5 font-medium">
        <input
          type="checkbox"
          checked={nightIrMode}
          onChange={(e) => onToggleNightIrMode(e.target.checked)}
          className="rounded accent-emerald-600"
        />
        <span>Modo IR Nocturno</span>
      </label>

      <div className="flex items-center gap-1.5 font-medium">
        <span className="font-mono">Zoom Dig: {digitalZoom.toFixed(1)}x</span>
        <input
          type="range"
          min={1}
          max={4}
          step={0.5}
          value={digitalZoom}
          onChange={(e) => onChangeDigitalZoom(parseFloat(e.target.value))}
          className="w-16 accent-[#005BAA]"
        />
      </div>
    </div>
  );
};

export interface Viewport3DOpticalStageProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  isFisheyePov: boolean;
  isMultisensorPov: boolean;
  nightIrMode: boolean;
  frameStyle: React.CSSProperties;
}

export const Viewport3DOpticalStage: React.FC<Viewport3DOpticalStageProps> = ({
  mountRef,
  isFisheyePov,
  isMultisensorPov,
  nightIrMode,
  frameStyle,
}) => {
  return (
    <div
      style={{ containerType: "size" }}
      className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-950"
    >
      <div
        className={`relative flex items-center justify-center ${
          isFisheyePov
            ? "overflow-hidden rounded-full ring-2 ring-sky-400/50 shadow-[0_0_45px_rgba(0,0,0,0.9)]"
            : isMultisensorPov
              ? "overflow-hidden rounded-md border-y border-sky-400/40 shadow-2xl"
              : "overflow-hidden"
        }`}
        style={frameStyle}
      >
        <div
          ref={mountRef}
          className={`h-full w-full ${nightIrMode ? "saturate-50 contrast-125" : ""}`}
        />

        {isFisheyePov && (
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(0,0,0,0) 56%, rgba(2,6,23,0.42) 82%, rgba(2,6,23,0.88) 100%)",
            }}
          />
        )}

        {isMultisensorPov && (
          <div className="pointer-events-none absolute inset-0 flex justify-evenly">
            <span className="h-full w-px bg-sky-300/18" />
            <span className="h-full w-px bg-sky-300/18" />
            <span className="h-full w-px bg-sky-300/18" />
          </div>
        )}
      </div>
    </div>
  );
};
