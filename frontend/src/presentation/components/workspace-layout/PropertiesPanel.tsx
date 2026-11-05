/**
 * Capa de Presentación - Layout: PropertiesPanel
 * Panel lateral de inspección de propiedades para la entidad seleccionada (cámara, muro u objeto 3D).
 */
import React from "react";
import { Copy, Trash2 } from "lucide-react";
import {
  CameraAnalysisResult,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  WallType,
} from "@/domain/types";
import { SelectedEntityRef } from "@/presentation/hooks/useCanvasDraw";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";

export interface PropertiesPanelProps {
  selected: SelectedEntityRef | null;
  selectedCamera: PlacedCamera | null;
  selectedWall: PlacedWall | null;
  selectedObject: PlacedSceneObject | null;
  cameraAnalysis: CameraAnalysisResult | null;
  onUpdateCamera: (patch: Partial<PlacedCamera>) => void;
  onDuplicateCamera: () => void;
  onDeleteCamera: () => void;
  onUpdateWall: (patch: Partial<PlacedWall>) => void;
  onDeleteWall: () => void;
  onUpdateObject: (patch: Partial<PlacedSceneObject>) => void;
  onDeleteObject: () => void;
  onDeselect: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  selected,
  selectedCamera,
  selectedWall,
  selectedObject,
  cameraAnalysis,
  onUpdateCamera,
  onDuplicateCamera,
  onDeleteCamera,
  onUpdateWall,
  onDeleteWall,
  onUpdateObject,
  onDeleteObject,
  onDeselect,
}) => {
  if (!selected) {
    return (
      <div className="flex h-48 flex-col items-center justify-center p-4 text-center text-slate-500 text-xs">
        <p>Ningún elemento seleccionado.</p>
        <p className="mt-1 text-[11px] text-slate-600">
          Haz clic en una cámara, muro u objeto del plano para inspeccionar y ajustar sus propiedades.
        </p>
      </div>
    );
  }

  // 1. Propiedades de Cámara
  if (selectedCamera) {
    const camLens = parseLensSpec(selectedCamera.lensSpec);
    return (
      <div className="flex flex-col gap-2.5 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <span className="font-bold text-sky-400">Cámara Seleccionada</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onDuplicateCamera}
              className="rounded bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 transition"
              title="Duplicar cámara (Prototype)"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onDeleteCamera}
              className="rounded bg-red-950/70 p-1.5 text-red-400 hover:bg-red-900/70 transition"
              title="Eliminar cámara"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Etiqueta / Identificador</span>
          <input
            value={selectedCamera.name}
            onChange={(e) => onUpdateCamera({ name: e.target.value })}
            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
          />
        </label>

        {/* Control dinámico de lente */}
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-slate-400">Distancia Focal (mm)</span>
            <span className="font-bold text-sky-400">
              {selectedCamera.focalLengthMm.toFixed(1)} mm
            </span>
          </div>
          {camLens.kind === "varifocal" ? (
            <input
              type="range"
              min={camLens.minMm}
              max={camLens.maxMm}
              step={0.1}
              value={selectedCamera.focalLengthMm}
              onChange={(e) => onUpdateCamera({ focalLengthMm: parseFloat(e.target.value) })}
              className="w-full accent-sky-500"
            />
          ) : camLens.kind === "multifocal" ? (
            <div className="flex flex-wrap gap-1">
              {camLens.optionsMm.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onUpdateCamera({ focalLengthMm: opt })}
                  className={`rounded px-2 py-0.5 text-[11px] ${
                    Math.abs(selectedCamera.focalLengthMm - opt) < 0.05
                      ? "bg-sky-600 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {opt} mm
                </button>
              ))}
            </div>
          ) : (
            <input
              type="number"
              step="0.1"
              value={selectedCamera.focalLengthMm}
              onChange={(e) =>
                onUpdateCamera({ focalLengthMm: parseFloat(e.target.value) || 2.8 })
              }
              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
            />
          )}
        </div>

        {/* Sliders y campos numéricos */}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Altura Montaje (m)</span>
            <input
              type="number"
              step="0.1"
              min={0.5}
              max={30}
              value={selectedCamera.mountHeightM}
              onChange={(e) =>
                onUpdateCamera({ mountHeightM: parseFloat(e.target.value) || 3 })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Inclinación Tilt (°)</span>
            <input
              type="number"
              step="1"
              min={0}
              max={89}
              value={selectedCamera.tiltDeg}
              onChange={(e) => onUpdateCamera({ tiltDeg: parseFloat(e.target.value) || 0 })}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Orientación Pan (°)</span>
            <input
              type="number"
              step="1"
              value={selectedCamera.panDeg}
              onChange={(e) => onUpdateCamera({ panDeg: parseFloat(e.target.value) || 0 })}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Alcance Máx (m)</span>
            <input
              type="number"
              step="1"
              min={4}
              max={150}
              value={selectedCamera.maxReachM}
              onChange={(e) =>
                onUpdateCamera({ maxReachM: parseFloat(e.target.value) || 20 })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Megapíxeles (MP)</span>
            <input
              type="number"
              step="0.5"
              min={0.5}
              max={64}
              value={selectedCamera.megapixels}
              onChange={(e) =>
                onUpdateCamera({ megapixels: parseFloat(e.target.value) || 4 })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Sensor Ancho (mm)</span>
            <input
              type="number"
              step="0.05"
              min={1.2}
              max={36}
              value={selectedCamera.sensorWidthMm}
              onChange={(e) =>
                onUpdateCamera({ sensorWidthMm: parseFloat(e.target.value) || 5.37 })
              }
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
        </div>

        {/* Tarjeta de métricas ópticas y DORI */}
        {cameraAnalysis && (
          <div className="mt-1 rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[11px]">
            <div className="mb-1.5 font-semibold text-slate-200">Resultados Ópticos & DORI</div>
            <div className="grid grid-cols-2 gap-y-1 text-slate-400">
              <span>HFOV / VFOV:</span>
              <span className="text-right font-semibold text-white">
                {cameraAnalysis.hfovDeg}° / {cameraAnalysis.vfovDeg}°
              </span>
              <span>Punto Ciego Basal:</span>
              <span className="text-right font-semibold text-red-400">
                {cameraAnalysis.deadZoneM} m
              </span>
              <span>Sombra Obstáculos:</span>
              <span className="text-right font-semibold text-amber-300">
                {(cameraAnalysis.occludedAreaRatio * 100).toFixed(1)}%
              </span>
            </div>
            <div className="mt-2 space-y-1 border-t border-slate-800 pt-2">
              {cameraAnalysis.doriBands.map((b) => (
                <div key={b.level} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: b.colorHex }}
                    />
                    {b.labelEs}
                  </span>
                  <span className="font-mono text-white">
                    {b.startM}–{b.endM} m
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. Propiedades de Muro
  if (selectedWall) {
    return (
      <div className="flex flex-col gap-2.5 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <span className="font-bold text-amber-400">Muro / Cerramiento</span>
          <button
            type="button"
            onClick={onDeleteWall}
            className="rounded bg-red-950/70 p-1.5 text-red-400 hover:bg-red-900/70 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Material Óptico</span>
          <select
            value={selectedWall.wallType}
            onChange={(e) => onUpdateWall({ wallType: e.target.value as WallType })}
            className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
          >
            <option value="muro">Muro Opaco (Genera ángulo ciego)</option>
            <option value="vidrio">División de Vidrio (Transparente)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Altura del Muro (m)</span>
          <input
            type="number"
            step="0.1"
            min={0.3}
            max={15}
            value={selectedWall.heightM}
            onChange={(e) => onUpdateWall({ heightM: parseFloat(e.target.value) || 3.0 })}
            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
          />
        </label>

        <button
          type="button"
          onClick={onDeselect}
          className="mt-2 w-full rounded bg-slate-800 py-1.5 text-slate-300 hover:bg-slate-700"
        >
          Deseleccionar
        </button>
      </div>
    );
  }

  // 3. Propiedades de Objeto 3D
  if (selectedObject) {
    return (
      <div className="flex flex-col gap-2.5 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <span className="font-bold text-emerald-400">Objeto 3D (.glb)</span>
          <button
            type="button"
            onClick={onDeleteObject}
            className="rounded bg-red-950/70 p-1.5 text-red-400 hover:bg-red-900/70 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Etiqueta</span>
          <input
            value={selectedObject.label}
            onChange={(e) => onUpdateObject({ label: e.target.value })}
            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Rotación (°)</span>
            <input
              type="number"
              step="15"
              value={selectedObject.rotationDeg}
              onChange={(e) => onUpdateObject({ rotationDeg: parseFloat(e.target.value) || 0 })}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Altura (m)</span>
            <input
              type="number"
              step="0.1"
              value={selectedObject.heightM}
              onChange={(e) => onUpdateObject({ heightM: parseFloat(e.target.value) || 1.8 })}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
            />
          </label>
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded border border-slate-800 bg-slate-950 p-2 mt-1">
          <input
            type="checkbox"
            checked={selectedObject.blocksVision}
            onChange={(e) => onUpdateObject({ blocksVision: e.target.checked })}
            className="accent-emerald-500"
          />
          <span className="text-slate-300">Bloquea la visión (Oclusor 2D)</span>
        </label>

        <button
          type="button"
          onClick={onDeselect}
          className="mt-2 w-full rounded bg-slate-800 py-1.5 text-slate-300 hover:bg-slate-700"
        >
          Deseleccionar
        </button>
      </div>
    );
  }

  return null;
};

