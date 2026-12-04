"use client";

/**
 * Capa de Presentación - Catálogo: Object3DCatalogForm
 * Responsabilidad Única (SRP): Formulario para registrar o editar modelos 3D (.glb)
 * en el catálogo global, con extracción automática de dimensiones Bounding Box
 * mediante glbFlyweightCache.inspectGlb y visor 3D integrado.
 */
import React, { useEffect, useRef, useState } from "react";
import { Box, Link2, Plus, RotateCcw, Save, Unlink2, Upload } from "lucide-react";
import { SceneObjectCatalogItem, SceneObjectCategory } from "@/domain/types";
import {
  GlbInspectionResult,
  glbFlyweightCache,
} from "@/infrastructure/three/GlbFlyweightCache";
import { Button, Input, Select } from "@/presentation/components/ui";
import { Object3DPreviewCanvas } from "./Object3DPreviewCanvas";

export interface Object3DFormState {
  id?: string;
  name: string;
  category: SceneObjectCategory;
  typeKey: string;
  glbUrl: string;
  pendingFile?: File | null;
  fileNameLabel: string;
  widthM: number;
  depthM: number;
  heightM: number;
  blocksVision: boolean;
  accentHex: string;
}

export const INITIAL_OBJECT_3D_FORM: Object3DFormState = {
  name: "",
  category: "mobiliario",
  typeKey: "custom_glb",
  glbUrl: "/models/desk_workstation.glb",
  pendingFile: null,
  fileNameLabel: "/models/desk_workstation.glb",
  widthM: 1.4,
  depthM: 0.75,
  heightM: 1.15,
  blocksVision: true,
  accentHex: "#005BAA",
};

export function objectItemToFormState(
  item: SceneObjectCatalogItem
): Object3DFormState {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    typeKey: item.typeKey || "custom_glb",
    glbUrl: item.glbUrl,
    pendingFile: null,
    fileNameLabel: item.glbUrl.startsWith("data:")
      ? `${item.name}.glb (Embebido)`
      : item.glbUrl,
    widthM: item.widthM,
    depthM: item.depthM,
    heightM: item.heightM,
    blocksVision: item.blocksVision,
    accentHex: item.accentHex || "#005BAA",
  };
}

interface Props {
  canManageObjects3D?: boolean;
  form: Object3DFormState;
  isSaving: boolean;
  onChange: (patch: Partial<Object3DFormState>) => void;
  onSubmit: () => void;
  onReset: () => void;
  onNotify: (msg: string) => void;
}

export const Object3DCatalogForm: React.FC<Props> = ({
  canManageObjects3D = true,
  form,
  isSaving,
  onChange,
  onSubmit,
  onReset,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inspectingGlb, setInspectingGlb] = useState(false);
  const [lockAspectRatio, setLockAspectRatio] = useState(true);
  const [naturalBbox, setNaturalBbox] = useState<GlbInspectionResult | null>(null);

  useEffect(() => {
    if (!canManageObjects3D || !form.glbUrl) {
      setNaturalBbox(null);
      return;
    }
    let active = true;
    glbFlyweightCache
      .inspectGlb(form.glbUrl)
      .then((bbox) => {
        if (active) setNaturalBbox(bbox);
      })
      .catch(() => {
        if (active) setNaturalBbox(null);
      });
    return () => {
      active = false;
    };
  }, [canManageObjects3D, form.glbUrl]);

  if (!canManageObjects3D) return null;

  const handleDimensionChange = (
    axis: "widthM" | "depthM" | "heightM",
    rawValue: number
  ) => {
    const val = Math.max(0.1, rawValue);
    if (!lockAspectRatio) {
      onChange({ [axis]: val });
      return;
    }

    // Usar la proporción natural real de la malla .glb (o la actual del formulario si aún no cargó)
    const refW = naturalBbox ? naturalBbox.naturalWidth : Math.max(0.1, form.widthM);
    const refD = naturalBbox ? naturalBbox.naturalDepth : Math.max(0.1, form.depthM);
    const refH = naturalBbox ? naturalBbox.naturalHeight : Math.max(0.1, form.heightM);
    const refAxis = axis === "widthM" ? refW : axis === "depthM" ? refD : refH;
    const ratio = val / Math.max(0.01, refAxis);

    onChange({
      widthM: Number(Math.max(0.1, refW * ratio).toFixed(2)),
      depthM: Number(Math.max(0.1, refD * ratio).toFixed(2)),
      heightM: Number(Math.max(0.1, refH * ratio).toFixed(2)),
    });
  };

  const handleGlbFileUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".glb")) {
      onNotify("Error: por favor selecciona un archivo binario 3D con extensión .glb");
      return;
    }
    const maxBytes = 250 * 1024 * 1024;
    if (file.size > maxBytes) {
      onNotify(
        `Error: el archivo ${file.name} supera el límite máximo permitido de 250 MB.`
      );
      return;
    }

    setInspectingGlb(true);
    // Liberar URL blob y caché Flyweight previa si existía para evitar fuga de memoria
    if (form.glbUrl.startsWith("blob:")) {
      glbFlyweightCache.evict(form.glbUrl);
      URL.revokeObjectURL(form.glbUrl);
    }

    const previewBlobUrl = URL.createObjectURL(file);
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
        : `${(file.size / 1024).toFixed(0)} KB`;
    const cleanName = file.name.replace(/\.glb$/i, "").replace(/[-_]+/g, " ");

    try {
      const bbox = await glbFlyweightCache.inspectGlb(previewBlobUrl);
      onChange({
        name: form.name.trim() || cleanName,
        glbUrl: previewBlobUrl,
        pendingFile: file,
        fileNameLabel: `${file.name} (${sizeLabel})`,
        widthM: bbox.naturalWidth,
        depthM: bbox.naturalDepth,
        heightM: bbox.naturalHeight,
      });
      onNotify(
        `Modelo .glb analizado (${sizeLabel}): Bounding Box detectada (${bbox.naturalWidth}m × ${bbox.naturalDepth}m × ${bbox.naturalHeight}m).`
      );
    } catch {
      onChange({
        name: form.name.trim() || cleanName,
        glbUrl: previewBlobUrl,
        pendingFile: file,
        fileNameLabel: `${file.name} (${sizeLabel})`,
      });
    } finally {
      setInspectingGlb(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#005BAA]">
            {form.id ? "Modo Edición 3D" : "Nuevo Activo 3D Global (.glb)"}
          </span>
          <h3 className="text-base font-bold text-slate-900">
            {form.id
              ? `Editando Objeto 3D: ${form.name}`
              : "Registrar Modelo 3D Compartido en Librería"}
          </h3>
        </div>
        {form.id && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onReset}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Nuevo Objeto 3D
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3.5 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nombre del Objeto 3D *"
              placeholder="Ej: Montacargas Industrial, Cajero ATM"
              value={form.name}
              onChange={(e) => onChange({ name: e.target.value })}
            />
            <Select
              label="Categoría en Librería"
              value={form.category}
              onChange={(e) =>
                onChange({ category: e.target.value as SceneObjectCategory })
              }
              options={[
                { value: "personas", label: "Personas / Objetivos DORI" },
                { value: "vehiculos", label: "Vehículos y Transporte" },
                { value: "mobiliario", label: "Mobiliario y Oficinas" },
                { value: "infraestructura", label: "Infraestructura / Racks CPD" },
                { value: "accesos", label: "Control de Accesos" },
                { value: "arquitectura", label: "Arquitectura / Puertas" },
                { value: "vegetacion", label: "Vegetación y Exterior" },
                { value: "personalizado", label: "Equipamiento Personalizado" },
              ]}
            />
          </div>

          {/* Carga de archivo .glb con detección automática de Bounding Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-bold text-slate-800 block">
                  Archivo de Malla 3D (.glb)
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {form.fileNameLabel}
                </span>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".glb"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleGlbFileUpload(file);
                    e.target.value = "";
                  }}
                />
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={inspectingGlb}
                  onClick={() => fileInputRef.current?.click()}
                  icon={<Upload className="h-3.5 w-3.5 text-[#005BAA]" />}
                >
                  Subir Archivo .GLB
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600">
                Dimensiones físicas (m)
              </span>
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
                    ? "Al editar cualquier eje, los otros dos se ajustan proporcionalmente al modelo .glb"
                    : "Edición libre por eje (la malla 3D se ajusta exactamente a Ancho X, Largo Z y Altura Y)"
                }
              >
                {lockAspectRatio ? "Proporción bloqueada" : "Proporción libre"}
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Ancho X (m)"
                type="number"
                step="0.05"
                min={0.1}
                max={50}
                value={form.widthM}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    handleDimensionChange("widthM", parsed);
                  }
                }}
              />
              <Input
                label="Largo Z (m)"
                type="number"
                step="0.05"
                min={0.1}
                max={50}
                value={form.depthM}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    handleDimensionChange("depthM", parsed);
                  }
                }}
              />
              <Input
                label="Altura Y (m)"
                type="number"
                step="0.05"
                min={0.1}
                max={30}
                value={form.heightM}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    handleDimensionChange("heightM", parsed);
                  }
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={form.blocksVision}
                onChange={(e) => onChange({ blocksVision: e.target.checked })}
                className="accent-[#005BAA] h-4 w-4 rounded"
              />
              <span>
                Bloquea visión de cámara (Genera sombra de oclusión 2D en cono DORI)
              </span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600">
                Color 2D:
              </span>
              <input
                type="color"
                value={form.accentHex}
                onChange={(e) => onChange({ accentHex: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              variant="primary"
              size="md"
              isLoading={isSaving}
              disabled={!form.name.trim() || !form.glbUrl}
              onClick={onSubmit}
              icon={
                form.id ? (
                  <Save className="h-4 w-4" />
                ) : (
                  <Plus className="h-4 w-4" />
                )
              }
            >
              {form.id
                ? "Guardar Cambios del Modelo 3D"
                : "Publicar Objeto 3D en Catálogo Global"}
            </Button>
          </div>
        </div>

        {/* Visor 3D en vivo del modelo .glb */}
        <div className="flex flex-col lg:col-span-5">
          <div className="mb-2 shrink-0 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-slate-800">
              <Box className="h-3.5 w-3.5 text-[#005BAA]" />
              Previsualización 3D &amp; Bounding Box
            </span>
            <span className="text-[11px] text-slate-500">Escala real (m)</span>
          </div>
          <Object3DPreviewCanvas
            glbUrl={form.glbUrl}
            widthM={form.widthM}
            depthM={form.depthM}
            heightM={form.heightM}
            accentHex={form.accentHex}
            className="flex-1 min-h-[300px]"
          />
        </div>
      </div>
    </div>
  );
};
