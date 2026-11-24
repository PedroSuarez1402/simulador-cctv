/**
 * Capa de Presentación - Espacio 3D: Viewport3DHud
 * Responsabilidad Única (SRP): Renderizar la barra superior de selección de modo/cámara
 * y las superposiciones HUD flotantes del visor 3D (Marca + Categoría, badges de modo
 * Fisheye / Multisensor, objetivos DORI visibles y controles de sensor / IR / zoom).
 */
import React from "react";
import { Eye, EyeOff } from "lucide-react";
import { CameraCatalogItem, PlacedCamera } from "@/domain/types";
import {
  ResolvedCameraSpecs,
  resolvePlacedCameraSpecs,
} from "@/domain/optics/CameraMetadataResolver";
import { Button, Select } from "@/presentation/components/ui";

export interface VisibleTargetHudItem {
  id: string;
  label: string;
  distanceM: number;
  ppm: number;
  doriLabel: string;
  doriColor: string;
}

export interface Viewport3DToolbarProps {
  viewMode: "pov" | "orbit";
  onChangeViewMode: (mode: "pov" | "orbit") => void;
  cameras: PlacedCamera[];
  catalog?: CameraCatalogItem[];
  activeCameraId: string | null;
  onSelectCamera: (cameraId: string) => void;
  showPovHud: boolean;
  onTogglePovHud: () => void;
}

export const Viewport3DToolbar: React.FC<Viewport3DToolbarProps> = ({
  viewMode,
  onChangeViewMode,
  cameras,
  catalog,
  activeCameraId,
  onSelectCamera,
  showPovHud,
  onTogglePovHud,
}) => {
  return (
    <div className="flex flex-col gap-1.5 border-b border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            variant={viewMode === "pov" ? "primary" : "secondary"}
            size="sm"
            onClick={() => onChangeViewMode("pov")}
          >
            POV Exacto Cámara
          </Button>
          <Button
            variant={viewMode === "orbit" ? "primary" : "secondary"}
            size="sm"
            onClick={() => onChangeViewMode("orbit")}
          >
            Entorno 3D Global
          </Button>
        </div>

        {viewMode === "pov" && (
          <Button
            type="button"
            variant={showPovHud ? "outline" : "primary"}
            size="icon-sm"
            onClick={onTogglePovHud}
            aria-pressed={!showPovHud}
            aria-label={
              showPovHud
                ? "Ocultar información de reconocimiento y controles sobre el 3D"
                : "Mostrar información de reconocimiento y controles sobre el 3D"
            }
            title={
              showPovHud
                ? "Ocultar información de reconocimiento (vista limpia 3D)"
                : "Mostrar información de reconocimiento y controles"
            }
            icon={
              showPovHud ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )
            }
          />
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <span className="shrink-0 text-[11px] font-medium text-slate-500">Cámara POV:</span>
        <Select
          value={activeCameraId ?? ""}
          onChange={(e) => onSelectCamera(e.target.value)}
          selectSize="sm"
          fullWidth={false}
          className="max-w-full font-semibold"
          options={cameras.map((c) => {
            const specs = resolvePlacedCameraSpecs(c, catalog);
            return {
              value: c.id,
              label: `${c.name} • ${specs.brand} • ${specs.categoryLabel} (${c.megapixels}MP)`,
            };
          })}
        />
      </div>
    </div>
  );
};

export interface Viewport3DPovOverlayProps {
  activeCamera: PlacedCamera | null;
  activeSpecs: ResolvedCameraSpecs | null;
  sensorBadge: string;
  visibleTargetsHud: VisibleTargetHudItem[];
  simulateResolution: boolean;
  onToggleSimulateResolution: (checked: boolean) => void;
  nightIrMode: boolean;
  onToggleNightIrMode: (checked: boolean) => void;
  digitalZoom: number;
  onChangeDigitalZoom: (zoom: number) => void;
}

export const Viewport3DPovOverlay: React.FC<Viewport3DPovOverlayProps> = ({
  activeCamera,
  activeSpecs,
  sensorBadge,
  visibleTargetsHud,
  simulateResolution,
  onToggleSimulateResolution,
  nightIrMode,
  onToggleNightIrMode,
  digitalZoom,
  onChangeDigitalZoom,
}) => {
  const modePillLabel =
    activeSpecs?.category === "fisheye"
      ? "Modo Fisheye 360°/180°"
      : activeSpecs?.category === "multisensor"
        ? "Vista Panorámica Multisensor"
        : null;

  return (
    <>
      {activeCamera && activeSpecs && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-1.5rem)] rounded-xl border border-slate-200/90 bg-white/92 backdrop-blur-xs px-3 py-1.5 text-[11px] text-slate-700 shadow-md">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-[#005BAA]">
                {activeCamera.name} • {activeSpecs.brand} • {activeSpecs.categoryLabel}
              </span>
              {modePillLabel && (
                <span className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold tracking-tight text-[#005BAA]">
                  {modePillLabel}
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[10.5px] font-medium text-slate-600">
              {sensorBadge} ·{" "}
              <span className="font-mono">
                {activeSpecs.resolutionWidthPx}×{activeSpecs.resolutionHeightPx}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-[10.5px] text-slate-500">
              H: {activeCamera.mountHeightM.toFixed(1)}m · Tilt: {activeCamera.tiltDeg}° · Pan:{" "}
              {activeCamera.panDeg}° · Lente: {activeCamera.focalLengthMm}mm
              {activeSpecs.irRangeM ? ` · IR: ${activeSpecs.irRangeM}m` : ""}
            </div>
          </div>

          {visibleTargetsHud.length > 0 && (
            <div className="pointer-events-none absolute bottom-12 left-3 flex flex-col gap-1">
              {visibleTargetsHud.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white/95 backdrop-blur-xs px-2.5 py-1 text-[10.5px] text-slate-700 shadow-sm"
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: t.doriColor }}
                  />
                  <span className="font-semibold text-slate-800">{t.label}:</span>
                  <span className="font-mono">{t.distanceM}m</span>
                  <span className="font-mono font-bold text-slate-900">{t.ppm} PPM</span>
                  <span className="font-medium text-slate-500">
                    ({t.doriLabel.split(" ")[0]})
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Barra inferior de controles de sensor y zoom digital */}
      <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-xs px-3 py-1.5 text-[11px] text-slate-700 shadow-md">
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
    </>
  );
};
