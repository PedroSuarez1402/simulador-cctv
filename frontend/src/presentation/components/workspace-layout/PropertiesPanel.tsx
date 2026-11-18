/**
 * Capa de Presentación - Layout: PropertiesPanel
 * Panel lateral de inspección de propiedades para la entidad seleccionada (cámara, muro u objeto 3D).
 * Emplea los componentes atómicos Button, Input y Select para garantizar consistencia y modularidad.
 */
import React from "react";
import { Copy, Trash2, FileUp, RotateCcw, Box } from "lucide-react";
import {
  CameraAnalysisResult,
  FloorPlanMetadata,
  GLB_OBJECT_PRESETS,
  GlobalOffset3D,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  WallShapeType,
} from "@/domain/types";
import {
  computeFloorplanCenter3D,
  normalizeGlobalOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import {
  ActiveToolMode,
  SelectedEntityRef,
} from "@/presentation/hooks/useCanvasDraw";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { Button, Input, Select } from "@/presentation/components/ui";
import { glbFlyweightCache } from "@/infrastructure/three/GlbFlyweightCache";
import { glbAssetStorage } from "@/infrastructure/three/GlbAssetStorage";
import { GlobalOffsetPanel } from "./GlobalOffsetPanel";
import { WallDrawingModePanel } from "./WallDrawingModePanel";
import { WallPropertiesSection } from "./WallPropertiesSection";

export interface PropertiesPanelProps {
  toolMode: ActiveToolMode;
  wallDrawShape: WallShapeType;
  onChangeWallDrawShape: (shape: WallShapeType) => void;
  floorPlan: FloorPlanMetadata;
  globalOffset3D?: GlobalOffset3D;
  onUpdateGlobalOffset3D: (patch: Partial<GlobalOffset3D>) => void;
  onResetGlobalOffset3D: () => void;
  selected: SelectedEntityRef | null;
  selectedCamera: PlacedCamera | null;
  selectedWall: PlacedWall | null;
  selectedObject: PlacedSceneObject | null;
  cameraAnalysis: CameraAnalysisResult | null;
  onUpdateCamera: (patch: Partial<PlacedCamera>) => void;
  onDuplicateCamera: () => void;
  onDeleteCamera: () => void;
  onUpdateWall: (patch: Partial<PlacedWall>) => void;
  onDuplicateWall?: () => void;
  onDeleteWall: () => void;
  onUpdateObject: (patch: Partial<PlacedSceneObject>) => void;
  onDeleteObject: () => void;
  onDeselect: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  toolMode,
  wallDrawShape,
  onChangeWallDrawShape,
  floorPlan,
  globalOffset3D,
  onUpdateGlobalOffset3D,
  onResetGlobalOffset3D,
  selected,
  selectedCamera,
  selectedWall,
  selectedObject,
  cameraAnalysis,
  onUpdateCamera,
  onDuplicateCamera,
  onDeleteCamera,
  onUpdateWall,
  onDuplicateWall,
  onDeleteWall,
  onUpdateObject,
  onDeleteObject,
  onDeselect,
}) => {
  const isDrawingWallTool =
    toolMode === "draw_wall_muro" || toolMode === "draw_wall_vidrio";

  const drawingModeHeader = isDrawingWallTool ? (
    <WallDrawingModePanel
      toolMode={toolMode}
      wallDrawShape={wallDrawShape}
      onChangeWallDrawShape={onChangeWallDrawShape}
    />
  ) : null;

  if (!selected) {
    if (isDrawingWallTool) {
      return (
        <div className="flex flex-col text-xs text-slate-800">
          {drawingModeHeader}
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center text-slate-500">
            <p className="font-medium text-slate-700">
              Herramienta lista en el lienzo 2D
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Traza la figura sobre el plano para crear el volumen y editar su altura o medidas aquí.
            </p>
          </div>
        </div>
      );
    }

    const planCenter = computeFloorplanCenter3D(floorPlan);

    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-slate-500 text-xs">
          <p className="font-medium text-slate-600">Ningún elemento seleccionado.</p>
          <p className="mt-1 text-[11px] text-slate-400">
            Haz clic en una cámara, muro u objeto del plano para inspeccionar y ajustar sus propiedades.
          </p>
        </div>

        <GlobalOffsetPanel
          variant="sidebar"
          offset={normalizeGlobalOffset3D(globalOffset3D)}
          planCenter={{ centerX: planCenter.centerX, centerZ: planCenter.centerZ }}
          onChangeOffset={onUpdateGlobalOffset3D}
          onResetOffset={onResetGlobalOffset3D}
        />
      </div>
    );
  }

  // 1. Propiedades de Cámara
  if (selectedCamera) {
    const camLens = parseLensSpec(selectedCamera.lensSpec);
    return (
      <div className="flex flex-col gap-3 text-xs text-slate-800">
        {drawingModeHeader}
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

  // 2. Propiedades de Muro / Volumen Geométrico
  if (selectedWall) {
    return (
      <>
        {drawingModeHeader}
        <WallPropertiesSection
          wall={selectedWall}
          onUpdateWall={onUpdateWall}
          onDuplicateWall={onDuplicateWall}
          onDeleteWall={onDeleteWall}
          onDeselect={onDeselect}
        />
      </>
    );
  }

  // 3. Propiedades de Objeto 3D
  if (selectedObject) {
    const presetDef = GLB_OBJECT_PRESETS.find((p) => p.type === selectedObject.type);

    const handleCustomGlbChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !selectedObject) return;

      const persistentUrl = await glbAssetStorage.saveGlbFile(file);
      try {
        await glbFlyweightCache.loadPrototype(persistentUrl);
      } catch {
        // El fallback procedimental de GlbFlyweightCache cubrirá errores de carga
      }

      // Preservar las dimensiones físicas actuales del objeto (ej. 1.85m x 4.5m x 1.48m del Sedán)
      // para que GlbFlyweightCache escale la nueva malla .glb proporcionalmente a escala real.
      onUpdateObject({
        glbUrl: persistentUrl,
        label: file.name.replace(/\.glb$/i, ""),
      });
      e.target.value = "";
    };

    const handleRestoreOriginalModel = () => {
      if (!presetDef || !selectedObject) return;
      onUpdateObject({
        glbUrl: presetDef.glbUrl,
        label: presetDef.label,
        widthM: presetDef.widthM,
        depthM: presetDef.depthM,
        heightM: presetDef.heightM,
        blocksVision: presetDef.blocksVision,
      });
    };

    return (
      <div className="flex flex-col gap-3 text-xs text-slate-800">
        {drawingModeHeader}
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

        {/* Sección: Sobrescritura de modelo 3D (.glb) personalizado */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 shadow-2xs flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 text-[11px] flex items-center gap-1.5">
              <Box className="h-3.5 w-3.5 text-emerald-600" />
              Malla 3D (.glb)
            </span>
            {presetDef && selectedObject.glbUrl !== presetDef.glbUrl && (
              <Button
                variant="ghost"
                size="xs"
                onClick={handleRestoreOriginalModel}
                icon={<RotateCcw className="h-3 w-3 text-slate-500" />}
                className="text-[10px] h-6 px-1.5 text-slate-600 hover:text-slate-900"
                title="Restaurar modelo original del preset"
              >
                Restaurar
              </Button>
            )}
          </div>

          <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg cursor-pointer bg-white hover:bg-slate-100 hover:border-emerald-500 transition-colors text-slate-700 font-medium text-xs">
            <FileUp className="h-4 w-4 text-emerald-600" />
            <span>Subir modelo .glb personalizado</span>
            <input
              type="file"
              accept=".glb"
              onChange={handleCustomGlbChange}
              className="hidden"
            />
          </label>
        </div>

        {/* Controles Completos de Dimensiones Físicas y Rotación */}
        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Ancho (m)"
            type="number"
            step="0.05"
            min={0.1}
            max={50}
            value={selectedObject.widthM}
            onChange={(e) =>
              onUpdateObject({ widthM: Math.max(0.1, parseFloat(e.target.value) || 0.1) })
            }
          />
          <Input
            label="Largo / Fondo (m)"
            type="number"
            step="0.05"
            min={0.1}
            max={50}
            value={selectedObject.depthM}
            onChange={(e) =>
              onUpdateObject({ depthM: Math.max(0.1, parseFloat(e.target.value) || 0.1) })
            }
          />
          <Input
            label="Altura (m)"
            type="number"
            step="0.05"
            min={0.1}
            max={50}
            value={selectedObject.heightM}
            onChange={(e) =>
              onUpdateObject({ heightM: Math.max(0.1, parseFloat(e.target.value) || 0.1) })
            }
          />
          <Input
            label="Rotación (°)"
            type="number"
            step="15"
            value={selectedObject.rotationDeg}
            onChange={(e) => onUpdateObject({ rotationDeg: parseFloat(e.target.value) || 0 })}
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
