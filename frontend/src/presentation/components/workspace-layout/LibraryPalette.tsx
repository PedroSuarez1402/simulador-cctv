/**
 * Capa de Presentación - Layout: LibraryPalette
 * Responsabilidad Única (SRP): Librería compacta con buscador rápido superior y lista
 * desplazable de tarjetas arrastrables (Cámaras CCTV y Objetos 3D .glb) sin duplicar
 * controles desplegables + tarjetas repetidas.
 */
import React, { useMemo, useState } from "react";
import {
  Box,
  Camera,
  FileUp,
  GripVertical,
  Plus,
  Search,
} from "lucide-react";
import {
  CameraCatalogItem,
  DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { Button, Input } from "@/presentation/components/ui";

export interface LibraryPaletteProps {
  catalog: CameraCatalogItem[];
  objectsCatalog?: SceneObjectCatalogItem[];
  onCustomGlbUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onQuickAddCamera?: (catalogId: string) => void;
  onQuickAddObject?: (presetOrCatalogId: string) => void;
}

export const LibraryPalette: React.FC<LibraryPaletteProps> = ({
  catalog,
  objectsCatalog = DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  onCustomGlbUpload,
  onQuickAddCamera,
  onQuickAddObject,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState<"all" | "cameras" | "objects">("all");

  const filteredCameras = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (c) =>
        c.brand.toLowerCase().includes(q) ||
        c.model.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        `${c.megapixels}mp`.includes(q) ||
        c.lensSpec.toLowerCase().includes(q)
    );
  }, [catalog, searchQuery]);

  const filteredObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return objectsCatalog;
    return objectsCatalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.typeKey.toLowerCase().includes(q) ||
        (p.blocksVision ? "ocluye bloquea" : "objetivo persona").includes(q)
    );
  }, [objectsCatalog, searchQuery]);

  const showCameras = sectionFilter === "all" || sectionFilter === "cameras";
  const showObjects = sectionFilter === "all" || sectionFilter === "objects";

  return (
    <div className="flex flex-col gap-3">
      {/* Buscador rápido unificado + filtro compacto */}
      <div className="sticky top-0 z-10 -mx-1 bg-white px-1 pb-2 border-b border-slate-100 space-y-2">
        <Input
          inputSize="sm"
          placeholder="Buscar cámara, marca, MP u objeto 3D..."
          leftIcon={<Search className="h-3.5 w-3.5 text-slate-400" />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />

        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5">
          <Button
            type="button"
            variant={sectionFilter === "all" ? "white" : "ghost"}
            size="xs"
            onClick={() => setSectionFilter("all")}
            className="text-[11px]"
          >
            Todo
          </Button>
          <Button
            type="button"
            variant={sectionFilter === "cameras" ? "white" : "ghost"}
            size="xs"
            onClick={() => setSectionFilter("cameras")}
            className="text-[11px]"
          >
            Cámaras ({filteredCameras.length})
          </Button>
          <Button
            type="button"
            variant={sectionFilter === "objects" ? "white" : "ghost"}
            size="xs"
            onClick={() => setSectionFilter("objects")}
            className="text-[11px]"
          >
            3D ({filteredObjects.length})
          </Button>
        </div>
      </div>

      {/* 1. LISTA COMPACTA DE CÁMARAS ARRASTRABLES */}
      {showCameras && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <Camera className="h-3 w-3 text-[#005BAA]" />
              <span>Cámaras ({filteredCameras.length})</span>
            </span>
            <span className="text-[10px] text-slate-400">Arrastra al plano</span>
          </div>

          {filteredCameras.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-3 text-center text-[11px] text-slate-400">
              Sin cámaras coincidentes
            </div>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
              {filteredCameras.map((cam) => (
                <div
                  key={cam.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-cctv-catalog-id", cam.id);
                  }}
                  className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 transition hover:border-[#005BAA] hover:bg-sky-50/50 cursor-grab active:cursor-grabbing"
                  title="Arrastra al plano o pulsa +"
                >
                  <div className="flex min-w-0 items-center gap-1.5 flex-1">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#005BAA]" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[11.5px] font-semibold text-slate-900">
                          {cam.brand} {cam.model}
                        </span>
                      </div>
                      <div className="truncate text-[10px] text-slate-500 font-mono">
                        {cam.lensSpec}mm · {cam.sensorFormatLabel} · IR {cam.irRangeM}m
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded bg-[#005BAA]/10 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#005BAA]">
                      {cam.megapixels}MP
                    </span>
                    {onQuickAddCamera && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        onClick={() => onQuickAddCamera(cam.id)}
                        icon={<Plus className="h-3 w-3 text-[#005BAA]" />}
                        title="Añadir cámara al centro del plano"
                        aria-label={`Añadir ${cam.brand} ${cam.model}`}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. LISTA COMPACTA DE OBJETOS 3D ARRASTRABLES */}
      {showObjects && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between px-0.5">
            <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <Box className="h-3 w-3 text-emerald-600" />
              <span>Objetos 3D ({filteredObjects.length})</span>
            </span>
            <span className="text-[10px] text-slate-400">Arrastra al plano</span>
          </div>

          {filteredObjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-3 text-center text-[11px] text-slate-400">
              Sin objetos 3D coincidentes
            </div>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
              {filteredObjects.map((obj) => (
                <div
                  key={obj.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("application/x-cctv-preset-type", obj.id);
                  }}
                  className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 transition hover:border-emerald-500 hover:bg-emerald-50/40 cursor-grab active:cursor-grabbing"
                  title="Arrastra al plano o pulsa +"
                >
                  <div className="flex min-w-0 items-center gap-1.5 flex-1">
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-emerald-600" />
                    <Box
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: obj.accentHex || "#10b981" }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-semibold text-slate-900">
                        {obj.name}
                      </div>
                      <div className="truncate text-[10px] text-slate-500 font-mono">
                        {obj.widthM}×{obj.depthM}×{obj.heightM}m ·{" "}
                        {obj.blocksVision ? "Ocluye" : "Objetivo"}
                      </div>
                    </div>
                  </div>

                  {onQuickAddObject && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-xs"
                      onClick={() => onQuickAddObject(obj.id)}
                      icon={<Plus className="h-3 w-3 text-emerald-700" />}
                      title="Añadir objeto al centro del plano"
                      aria-label={`Añadir ${obj.name}`}
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Importación directa de modelo .glb personalizado */}
          <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2 text-[11px] font-semibold text-[#005BAA] transition hover:border-[#005BAA] hover:bg-sky-50/50">
            <FileUp className="h-3.5 w-3.5" />
            <span>Importar modelo .glb</span>
            <input
              type="file"
              accept=".glb"
              onChange={onCustomGlbUpload}
              className="hidden"
            />
          </label>
        </div>
      )}
    </div>
  );
};
