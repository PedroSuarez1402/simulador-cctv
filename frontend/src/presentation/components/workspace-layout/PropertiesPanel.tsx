/**
 * Capa de Presentación - Layout: PropertiesPanel
 * Panel lateral de inspección de propiedades para la entidad seleccionada (cámara, muro u objeto 3D).
 * Emplea los componentes atómicos Button, Input y Select para garantizar consistencia y modularidad.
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
import { Button, Input, Select } from "@/presentation/components/ui";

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
        <p className="font-medium text-slate-600">Ningún elemento seleccionado.</p>
        <p className="mt-1 text-[11px] text-slate-400">
          Haz clic en una cámara, muro u objeto del plano para inspeccionar y ajustar sus propiedades.
        </p>
      </div>
    );
  }

  // 1. Propiedades de Cámara
  if (selectedCamera) {
    const camLens = parseLensSpec(selectedCamera.lensSpec);
    return (
      <div className="flex flex-col gap-3 text-xs text-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 block">
              Inspección
            </span>
            <span className="font-bold text-slate-900 text-sm">Cámara Seleccionada</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={onDuplicateCamera}
              icon={<Copy className="h-3.5 w-3.5 text-slate-600" />}
              title="Duplicar cámara (Prototype)"
            />
            <Button
              variant="danger-soft"
              size="icon-sm"
              onClick={onDeleteCamera}
              icon={<Trash2 className="h-3.5 w-3.5" />}
              title="Eliminar cámara"
            />
          </div>
        </div>

        <Input
          label="Etiqueta / Identificador"
          value={selectedCamera.name}
          onChange={(e) => onUpdateCamera({ name: e.target.value })}
          className="font-medium"
        />

        {/* Control dinámico de lente */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-2xs">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-slate-600 font-semibold text-[11px]">Distancia Focal (mm)</span>
            <span className="font-bold text-[#005BAA]">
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
              className="w-full accent-[#005BAA]"
            />
          ) : camLens.kind === "multifocal" ? (
            <div className="flex flex-wrap gap-1">
              {camLens.optionsMm.map((opt) => (
                <Button
                  key={opt}
                  variant={Math.abs(selectedCamera.focalLengthMm - opt) < 0.05 ? "primary" : "outline"}
                  size="xs"
                  onClick={() => onUpdateCamera({ focalLengthMm: opt })}
                >
                  {opt} mm
                </Button>
              ))}
            </div>
          ) : (
            <Input
              type="number"
              step="0.1"
              value={selectedCamera.focalLengthMm}
              onChange={(e) =>
                onUpdateCamera({ focalLengthMm: parseFloat(e.target.value) || 2.8 })
              }
            />
          )}
        </div>

        {/* Sliders y campos numéricos */}
        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Altura Montaje (m)"
            type="number"
            step="0.1"
            min={0.5}
            max={30}
            value={selectedCamera.mountHeightM}
            onChange={(e) =>
              onUpdateCamera({ mountHeightM: parseFloat(e.target.value) || 3 })
            }
          />
          <Input
            label="Inclinación Tilt (°)"
            type="number"
            step="1"
            min={0}
            max={89}
            value={selectedCamera.tiltDeg}
            onChange={(e) => onUpdateCamera({ tiltDeg: parseFloat(e.target.value) || 0 })}
          />
          <Input
            label="Orientación Pan (°)"
            type="number"
            step="1"
            value={selectedCamera.panDeg}
            onChange={(e) => onUpdateCamera({ panDeg: parseFloat(e.target.value) || 0 })}
          />
          <Input
            label="Alcance Máx (m)"
            type="number"
            step="1"
            min={4}
            max={150}
            value={selectedCamera.maxReachM}
            onChange={(e) =>
              onUpdateCamera({ maxReachM: parseFloat(e.target.value) || 20 })
            }
          />
          <Input
            label="Megapíxeles (MP)"
            type="number"
            step="0.5"
            min={0.5}
            max={64}
            value={selectedCamera.megapixels}
            onChange={(e) =>
              onUpdateCamera({ megapixels: parseFloat(e.target.value) || 4 })
            }
          />
          <Input
            label="Sensor Ancho (mm)"
            type="number"
            step="0.05"
            min={1.2}
            max={36}
            value={selectedCamera.sensorWidthMm}
            onChange={(e) =>
              onUpdateCamera({ sensorWidthMm: parseFloat(e.target.value) || 5.37 })
            }
          />
        </div>

        {/* Tarjeta de métricas ópticas y DORI */}
        {cameraAnalysis && (
          <div className="mt-1 rounded-xl border border-slate-200 bg-white p-3 text-[11px] shadow-2xs">
            <div className="mb-2 font-bold text-slate-900 border-b border-slate-100 pb-1.5">
              Resultados Ópticos & DORI (IEC 62676-4)
            </div>
            <div className="grid grid-cols-2 gap-y-1.5 text-slate-600">
              <span>HFOV / VFOV:</span>
              <span className="text-right font-semibold text-slate-900">
                {cameraAnalysis.hfovDeg}° / {cameraAnalysis.vfovDeg}°
              </span>
              <span>Punto Ciego Basal:</span>
              <span className="text-right font-bold text-rose-600">
                {cameraAnalysis.deadZoneM} m
              </span>
              <span>Sombra Obstáculos:</span>
              <span className="text-right font-bold text-amber-600">
                {(cameraAnalysis.occludedAreaRatio * 100).toFixed(1)}%
              </span>
            </div>
            <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2">
              {cameraAnalysis.doriBands.map((b) => (
                <div key={b.level} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: b.colorHex }}
                    />
                    <span className="font-medium text-slate-700">{b.labelEs}</span>
                  </span>
                  <span className="font-mono font-semibold text-slate-800">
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
      <div className="flex flex-col gap-3 text-xs text-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">
              Cerramiento
            </span>
            <span className="font-bold text-slate-900 text-sm">Muro Arquitectónico</span>
          </div>
          <Button
            variant="danger-soft"
            size="icon-sm"
            onClick={onDeleteWall}
            icon={<Trash2 className="h-3.5 w-3.5" />}
            title="Eliminar muro"
          />
        </div>

        <Select
          label="Material Óptico"
          value={selectedWall.wallType}
          onChange={(e) => onUpdateWall({ wallType: e.target.value as WallType })}
          options={[
            { value: "muro", label: "Muro Opaco (Genera ángulo ciego)" },
            { value: "vidrio", label: "División de Vidrio (Transparente)" },
          ]}
        />

        <Input
          label="Altura del Muro (m)"
          type="number"
          step="0.1"
          min={0.3}
          max={15}
          value={selectedWall.heightM}
          onChange={(e) => onUpdateWall({ heightM: parseFloat(e.target.value) || 3.0 })}
        />

        <Button
          variant="secondary"
          fullWidth
          onClick={onDeselect}
          className="mt-2"
        >
          Deseleccionar
        </Button>
      </div>
    );
  }

  // 3. Propiedades de Objeto 3D
  if (selectedObject) {
    return (
      <div className="flex flex-col gap-3 text-xs text-slate-800">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
              Entorno 3D
            </span>
            <span className="font-bold text-slate-900 text-sm">Objeto ({selectedObject.label})</span>
          </div>
          <Button
            variant="danger-soft"
            size="icon-sm"
            onClick={onDeleteObject}
            icon={<Trash2 className="h-3.5 w-3.5" />}
            title="Eliminar objeto 3D"
          />
        </div>

        <Input
          label="Etiqueta / Nombre"
          value={selectedObject.label}
          onChange={(e) => onUpdateObject({ label: e.target.value })}
          className="font-medium"
        />

        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Rotación (°)"
            type="number"
            step="15"
            value={selectedObject.rotationDeg}
            onChange={(e) => onUpdateObject({ rotationDeg: parseFloat(e.target.value) || 0 })}
          />
          <Input
            label="Altura (m)"
            type="number"
            step="0.1"
            value={selectedObject.heightM}
            onChange={(e) => onUpdateObject({ heightM: parseFloat(e.target.value) || 1.8 })}
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 mt-1 shadow-2xs">
          <input
            type="checkbox"
            checked={selectedObject.blocksVision}
            onChange={(e) => onUpdateObject({ blocksVision: e.target.checked })}
            className="accent-emerald-600 rounded"
          />
          <span className="text-slate-700 font-medium text-xs">Bloquea la visión (Oclusor 2D)</span>
        </label>

        <Button
          variant="secondary"
          fullWidth
          onClick={onDeselect}
          className="mt-2"
        >
          Deseleccionar
        </Button>
      </div>
    );
  }

  return null;
};
