/**
 * Capa de Presentación - Layout: ObjectPropertiesSection
 * Responsabilidad Única (SRP): Inspeccionar y editar un objeto 3D (.glb) seleccionado:
 * etiqueta, sobrescritura o restauración de malla .glb en caché Flyweight,
 * dimensiones físicas (ancho, fondo, altura), rotación y comportamiento de oclusión 2D.
 */
import React, { useEffect, useState } from "react";
import { Box, FileUp, Link2, RotateCcw, Trash2, Unlink2 } from "lucide-react";
import { GLB_OBJECT_PRESETS, PlacedSceneObject } from "@/domain/types";
import {
  GlbInspectionResult,
  glbFlyweightCache,
} from "@/infrastructure/three/GlbFlyweightCache";
import { glbAssetStorage } from "@/infrastructure/three/GlbAssetStorage";
import { Button, Input } from "@/presentation/components/ui";

export interface ObjectPropertiesSectionProps {
  object: PlacedSceneObject;
  onUpdateObject: (patch: Partial<PlacedSceneObject>) => void;
  onDeleteObject: () => void;
  onDeselect: () => void;
}

export const ObjectPropertiesSection: React.FC<ObjectPropertiesSectionProps> = ({
  object,
  onUpdateObject,
  onDeleteObject,
  onDeselect,
}) => {
  const presetDef = GLB_OBJECT_PRESETS.find((p) => p.type === object.type);
  const [lockAspectRatio, setLockAspectRatio] = useState(true);
  const [naturalBbox, setNaturalBbox] = useState<GlbInspectionResult | null>(null);

  useEffect(() => {
    if (!object.glbUrl) {
      setNaturalBbox(null);
      return;
    }
    let active = true;
    glbFlyweightCache
      .inspectGlb(object.glbUrl)
      .then((bbox) => {
        if (active) setNaturalBbox(bbox);
      })
      .catch(() => {
        if (active) setNaturalBbox(null);
      });
    return () => {
      active = false;
    };
  }, [object.glbUrl]);

  const handleDimensionChange = (
    axis: "widthM" | "depthM" | "heightM",
    rawValue: number
  ) => {
    const val = Math.max(0.1, rawValue);
    if (!lockAspectRatio) {
      onUpdateObject({ [axis]: val });
      return;
    }
    const refW = naturalBbox ? naturalBbox.naturalWidth : Math.max(0.1, object.widthM);
    const refD = naturalBbox ? naturalBbox.naturalDepth : Math.max(0.1, object.depthM);
    const refH = naturalBbox ? naturalBbox.naturalHeight : Math.max(0.1, object.heightM);
    const refAxis = axis === "widthM" ? refW : axis === "depthM" ? refD : refH;
    const ratio = val / Math.max(0.01, refAxis);

    onUpdateObject({
      widthM: Number(Math.max(0.1, refW * ratio).toFixed(2)),
      depthM: Number(Math.max(0.1, refD * ratio).toFixed(2)),
      heightM: Number(Math.max(0.1, refH * ratio).toFixed(2)),
    });
  };

  const handleCustomGlbChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const persistentUrl = await glbAssetStorage.saveGlbFile(file);
    try {
      await glbFlyweightCache.loadPrototype(persistentUrl);
    } catch {
      // El fallback procedimental de GlbFlyweightCache cubrirá errores de carga
    }

    // Preservar las dimensiones físicas actuales del objeto para escalar la nueva malla .glb a escala real
    onUpdateObject({
      glbUrl: persistentUrl,
      label: file.name.replace(/\.glb$/i, ""),
    });
    e.target.value = "";
  };

  const handleRestoreOriginalModel = () => {
    if (!presetDef) return;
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
      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
            Entorno 3D
          </span>
          <span className="font-bold text-slate-900 text-sm">Objeto ({object.label})</span>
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
        value={object.label}
        onChange={(e) => onUpdateObject({ label: e.target.value })}
        className="font-medium"
      />

      {/* Sobrescritura de modelo 3D (.glb) personalizado */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 shadow-2xs flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-700 text-[11px] flex items-center gap-1.5">
            <Box className="h-3.5 w-3.5 text-emerald-600" />
            Malla 3D (.glb)
          </span>
          {presetDef && object.glbUrl !== presetDef.glbUrl && (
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

      {/* Dimensiones físicas y rotación */}
      <div className="flex items-center justify-between pt-0.5">
        <span className="text-[11px] font-semibold text-slate-600">Dimensiones (m)</span>
        <Button
          type="button"
          variant={lockAspectRatio ? "primary" : "outline"}
          size="xs"
          onClick={() => setLockAspectRatio((prev) => !prev)}
          icon={
            lockAspectRatio ? (
              <Link2 className="h-3 w-3" />
            ) : (
              <Unlink2 className="h-3 w-3" />
            )
          }
          title={
            lockAspectRatio
              ? "Escala proporcionalmente los 3 ejes según el modelo .glb"
              : "Edición independiente por eje"
          }
        >
          {lockAspectRatio ? "Proporcional" : "Libre"}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input
          label="Ancho (m)"
          type="number"
          step="0.05"
          min={0.1}
          max={50}
          value={object.widthM}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed > 0) {
              handleDimensionChange("widthM", parsed);
            }
          }}
        />
        <Input
          label="Largo / Fondo (m)"
          type="number"
          step="0.05"
          min={0.1}
          max={50}
          value={object.depthM}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed > 0) {
              handleDimensionChange("depthM", parsed);
            }
          }}
        />
        <Input
          label="Altura (m)"
          type="number"
          step="0.05"
          min={0.1}
          max={50}
          value={object.heightM}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            if (Number.isFinite(parsed) && parsed > 0) {
              handleDimensionChange("heightM", parsed);
            }
          }}
        />
        <Input
          label="Rotación (°)"
          type="number"
          step="15"
          value={object.rotationDeg}
          onChange={(e) => onUpdateObject({ rotationDeg: parseFloat(e.target.value) || 0 })}
        />
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 mt-1 shadow-2xs">
        <input
          type="checkbox"
          checked={object.blocksVision}
          onChange={(e) => onUpdateObject({ blocksVision: e.target.checked })}
          className="accent-emerald-600 rounded"
        />
        <span className="text-slate-700 font-medium text-xs">Bloquea la visión (Oclusor 2D)</span>
      </label>

      <Button variant="secondary" fullWidth onClick={onDeselect} className="mt-2">
        Deseleccionar
      </Button>
    </div>
  );
};
