/**
 * Capa de Presentación - Espacio 3D: Viewport3DHud
 * Responsabilidad Única (SRP): Renderizar la barra superior de selección de modo/cámara
 * y las superposiciones HUD flotantes del visor 3D (telemetría POV, objetivos DORI
 * visibles y controles de degradación de sensor / modo nocturno IR / zoom digital).
 */
import React from "react";
import { Eye, EyeOff } from "lucide-react";
import { PlacedCamera } from "@/domain/types";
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
  activeCameraId: string | null;
  onSelectCamera: (cameraId: string) => void;
  showPovHud: boolean;
  onTogglePovHud: () => void;
}

export const Viewport3DToolbar: React.FC<Viewport3DToolbarProps> = ({
  viewMode,
  onChangeViewMode,
  cameras,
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
        <span className="text-[11px] font-medium text-slate-500">Cámara POV:</span>
        <Select
          value={activeCameraId ?? ""}
          onChange={(e) => onSelectCamera(e.target.value)}
          selectSize="sm"
          fullWidth={false}
          className="font-semibold"
          options={cameras.map((c) => ({
            value: c.id,
            label: `${c.name} (${c.megapixels}MP)`,
          }))}
        />
      </div>
    </div>
  );
};

export interface Viewport3DPovOverlayProps {
  activeCamera: PlacedCamera | null;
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
  sensorBadge,
  visibleTargetsHud,
  simulateResolution,
  onToggleSimulateResolution,
  nightIrMode,
  onToggleNightIrMode,
  digitalZoom,
  onChangeDigitalZoom,
}) => {
  return (
    <>
      {activeCamera && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-slate-200/90 bg-white/90 backdrop-blur-xs px-3 py-1.5 text-[11px] text-slate-700 shadow-md">
            <div className="font-bold text-[#005BAA]">
              {activeCamera.name} · {sensorBadge}
              {activeCamera.resolutionWidthPx && activeCamera.resolutionHeightPx
                ? ` (${activeCamera.resolutionWidthPx}×${activeCamera.resolutionHeightPx})`
                : ""}
            </div>
            <div className="text-slate-500 mt-0.5 text-[10.5px] font-mono">
              H: {activeCamera.mountHeightM.toFixed(1)}m · Tilt: {activeCamera.tiltDeg}° · Pan:{" "}
              {activeCamera.panDeg}° · Lente: {activeCamera.focalLengthMm}mm
              {activeCamera.irRangeM ? ` · IR: ${activeCamera.irRangeM}m` : ""}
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
                  <span className="text-slate-500 font-medium">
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
            className="accent-[#005BAA] rounded"
          />
          <span>Degradación real MP</span>
        </label>

        <label className="flex cursor-pointer items-center gap-1.5 font-medium">
          <input
            type="checkbox"
            checked={nightIrMode}
            onChange={(e) => onToggleNightIrMode(e.target.checked)}
            className="accent-emerald-600 rounded"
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
