/**
 * Capa de Presentación - Layout: LibraryPalette
 * Responsabilidad Única (SRP): Paleta lateral de librería para planos arquitectónicos,
 * cámaras de catálogo y objetos 3D (.glb) delegando los desplegables buscables a
 * SearchablePaletteDropdown y usando exclusivamente átomos UI de @/presentation/components/ui.
 */
import React, { useMemo, useState } from "react";
import {
  GripVertical,
  Plus,
  Box,
  FileUp,
  RotateCcw,
  Camera,
  Check,
} from "lucide-react";
import {
  CameraCatalogItem,
  DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { ActiveToolMode } from "@/presentation/hooks/useCanvasDraw";
import { Button } from "@/presentation/components/ui";
import { FloorplanUploadCard } from "./FloorplanUploadCard";
import { SearchablePaletteDropdown } from "./SearchablePaletteDropdown";

export interface LibraryPaletteProps {
  catalog: CameraCatalogItem[];
  objectsCatalog?: SceneObjectCatalogItem[];
  setToolMode: (mode: ActiveToolMode) => void;
  onCustomGlbUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectDemoProject: () => void;
  onQuickAddCamera?: (catalogId: string) => void;
  onQuickAddObject?: (presetOrCatalogId: string) => void;
  onImportFloorplan?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  hasFloorplan?: boolean;
  onRemoveFloorplan?: () => void;
  floorplanDimensions?: { width: number; height: number } | null;
}

export const LibraryPalette: React.FC<LibraryPaletteProps> = ({
  catalog,
  objectsCatalog = DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  onCustomGlbUpload,
  onSelectDemoProject,
  onQuickAddCamera,
  onQuickAddObject,
  onImportFloorplan,
  hasFloorplan = false,
  onRemoveFloorplan,
  floorplanDimensions,
}) => {
  // Estado para el selector de Cámaras
  const [selectedCameraId, setSelectedCameraId] = useState<string>(catalog[0]?.id || "");
  const [isCameraDropdownOpen, setIsCameraDropdownOpen] = useState(false);
  const [cameraSearchQuery, setCameraSearchQuery] = useState("");

  // Estado para el selector de Objetos 3D
  const [selectedObjectId, setSelectedObjectId] = useState<string>(
    objectsCatalog[0]?.id || DEFAULT_LOCAL_SCENE_OBJECT_CATALOG[0]?.id || ""
  );
  const [isObjectDropdownOpen, setIsObjectDropdownOpen] = useState(false);
  const [objectSearchQuery, setObjectSearchQuery] = useState("");

  const activeCamera = useMemo(
    () => catalog.find((c) => c.id === selectedCameraId) || catalog[0] || null,
    [catalog, selectedCameraId]
  );

  const filteredCameras = useMemo(() => {
    if (!cameraSearchQuery.trim()) return catalog;
    const q = cameraSearchQuery.toLowerCase();
    return catalog.filter(
      (c) =>
        c.brand.toLowerCase().includes(q) ||
        c.model.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        `${c.megapixels}mp`.includes(q) ||
        c.lensSpec.toLowerCase().includes(q)
    );
  }, [catalog, cameraSearchQuery]);

  const activeObject = useMemo<SceneObjectCatalogItem | null>(
    () =>
      objectsCatalog.find((p) => p.id === selectedObjectId) ||
      objectsCatalog[0] ||
      null,
    [objectsCatalog, selectedObjectId]
  );

  const filteredObjects = useMemo(() => {
    if (!objectSearchQuery.trim()) return objectsCatalog;
    const q = objectSearchQuery.toLowerCase();
    return objectsCatalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.typeKey.toLowerCase().includes(q) ||
        (p.blocksVision ? "ocluye bloquea" : "objetivo persona").includes(q)
    );
  }, [objectsCatalog, objectSearchQuery]);

  return (
    <div className="flex flex-col gap-4">
      {/* 0. PLANO ARQUITECTÓNICO DE FONDO (PDF, JPG, PNG, WEBP) */}
      {onImportFloorplan && (
        <FloorplanUploadCard
          hasFloorplan={hasFloorplan}
          floorplanDimensions={floorplanDimensions}
          onImportFloorplan={onImportFloorplan}
          onRemoveFloorplan={onRemoveFloorplan}
        />
      )}

      {/* 1. CÁMARAS DE SEGURIDAD (Desplegable con Buscador) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Camera className="h-3 w-3 text-sky-600" />
            <span>Cámaras ({catalog.length})</span>
          </span>
          <span className="text-[10px] text-slate-400">Arrastrar o añadir</span>
        </div>

        <SearchablePaletteDropdown<CameraCatalogItem>
          items={filteredCameras}
          selectedItem={activeCamera}
          getItemId={(cam) => cam.id}
          isOpen={isCameraDropdownOpen}
          onToggleOpen={() => {
            setIsCameraDropdownOpen((prev) => !prev);
            setIsObjectDropdownOpen(false);
          }}
          onClose={() => setIsCameraDropdownOpen(false)}
          searchQuery={cameraSearchQuery}
          onSearchQueryChange={setCameraSearchQuery}
          searchPlaceholder="Buscar marca, modelo, MP..."
          emptySearchLabel="No se encontraron cámaras con"
          placeholder="Seleccionar cámara..."
          accentTone="sky"
          onSelect={(cam) => setSelectedCameraId(cam.id)}
          onDragStartItem={(e, cam) => {
            e.dataTransfer.setData("application/x-cctv-catalog-id", cam.id);
          }}
          renderTriggerContent={(cam) => (
            <>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 truncate">
                  {cam.brand} {cam.model}
                </span>
                <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-700 shrink-0 ml-1">
                  {cam.megapixels} MP
                </span>
              </div>
              <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                Lente: {cam.lensSpec} mm · Sensor: {cam.sensorFormatLabel}
              </div>
            </>
          )}
          renderOptionContent={(cam, isSelected) => (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold truncate">
                    {cam.brand} {cam.model}
                  </span>
                  {isSelected && <Check className="h-3 w-3 text-sky-600 shrink-0" />}
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  {cam.lensSpec} mm · {cam.sensorFormatLabel} · Alcance {cam.defaultReachM}m
                </div>
              </div>
              <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-800 shrink-0">
                {cam.megapixels} MP
              </span>
            </>
          )}
        />

        {activeCamera && (
          <div
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/x-cctv-catalog-id", activeCamera.id);
            }}
            className="mt-2 flex flex-col gap-2 rounded-xl border border-sky-200 bg-sky-50/40 p-2.5 shadow-2xs transition hover:border-[#005BAA] hover:bg-sky-50/70 cursor-grab active:cursor-grabbing group"
            title="Arrastra esta cámara a cualquier punto del plano"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <GripVertical className="h-4 w-4 text-sky-500 shrink-0 group-hover:text-[#005BAA]" />
                <span className="font-bold text-slate-900 truncate text-xs">
                  {activeCamera.brand} {activeCamera.model}
                </span>
              </div>
              <span className="rounded bg-[#005BAA] px-2 py-0.5 text-[10px] font-bold text-white shrink-0 shadow-2xs">
                {activeCamera.megapixels} MP
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
              <span>Lente: {activeCamera.lensSpec} mm</span>
              <span>Sensor: {activeCamera.sensorFormatLabel}</span>
            </div>

            <div className="flex items-center gap-2 pt-1 border-t border-sky-100">
              <span className="text-[10px] text-sky-700 font-medium flex-1">
                ↔ Arrastra al plano
              </span>
              {onQuickAddCamera && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onQuickAddCamera(activeCamera.id)}
                  icon={<Plus className="h-3 w-3" />}
                  className="border-sky-200 text-[#005BAA] hover:bg-[#005BAA] hover:text-white hover:border-[#005BAA] font-semibold"
                  title="Añadir esta cámara al centro del plano"
                >
                  Añadir
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. OBJETOS 3D (.glb) (Desplegable con Buscador) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Box className="h-3 w-3 text-emerald-600" />
            <span>Objetos 3D ({objectsCatalog.length})</span>
          </span>
          <span className="text-[10px] text-slate-400">Arrastrar o añadir</span>
        </div>

        <SearchablePaletteDropdown<SceneObjectCatalogItem>
          items={filteredObjects}
          selectedItem={activeObject}
          getItemId={(obj) => obj.id}
          isOpen={isObjectDropdownOpen}
          onToggleOpen={() => {
            setIsObjectDropdownOpen((prev) => !prev);
            setIsCameraDropdownOpen(false);
          }}
          onClose={() => setIsObjectDropdownOpen(false)}
          searchQuery={objectSearchQuery}
          onSearchQueryChange={setObjectSearchQuery}
          searchPlaceholder="Buscar persona, vehículo, rack..."
          emptySearchLabel="No se encontraron objetos con"
          placeholder="Seleccionar objeto..."
          accentTone="emerald"
          onSelect={(obj) => setSelectedObjectId(obj.id)}
          onDragStartItem={(e, obj) => {
            e.dataTransfer.setData("application/x-cctv-preset-type", obj.id);
          }}
          renderTriggerContent={(obj) => (
            <div className="flex items-center gap-2 min-w-0">
              <Box className="h-4 w-4 shrink-0" style={{ color: obj.accentHex }} />
              <span className="font-semibold text-slate-900 truncate">{obj.name}</span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500 ml-auto shrink-0">
                {obj.blocksVision ? "Ocluye" : "Objetivo"}
              </span>
            </div>
          )}
          renderOptionContent={(obj, isSelected) => (
            <>
              <div className="flex items-center gap-2 min-w-0">
                <Box className="h-3.5 w-3.5 shrink-0" style={{ color: obj.accentHex }} />
                <span className="truncate">{obj.name}</span>
                {isSelected && <Check className="h-3 w-3 text-emerald-600 shrink-0" />}
              </div>
              <span className="text-[10px] font-medium text-slate-400 shrink-0">
                {obj.blocksVision ? "Ocluye" : "Objetivo"}
              </span>
            </>
          )}
        />

        {activeObject && (
          <div
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/x-cctv-preset-type", activeObject.id);
            }}
            className="mt-2 flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 shadow-2xs transition hover:border-emerald-500 hover:bg-emerald-50/70 cursor-grab active:cursor-grabbing group"
            title="Arrastra este modelo al plano"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <GripVertical className="h-4 w-4 text-emerald-500 shrink-0 group-hover:text-emerald-700" />
                <Box className="h-3.5 w-3.5 shrink-0" style={{ color: activeObject.accentHex }} />
                <span className="font-bold text-slate-900 truncate text-xs">
                  {activeObject.name}
                </span>
              </div>
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 shrink-0">
                {activeObject.blocksVision ? "Ocluye visión" : "Objetivo"}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5 font-mono">
              <span>Altura: {activeObject.heightM}m</span>
              <span>Dim: {activeObject.widthM}×{activeObject.depthM}m</span>
            </div>

            <div className="flex items-center gap-2 pt-1 border-t border-emerald-100">
              <span className="text-[10px] text-emerald-800 font-medium flex-1">
                ↔ Arrastra al plano
              </span>
              {onQuickAddObject && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onQuickAddObject(activeObject.id)}
                  icon={<Plus className="h-3 w-3" />}
                  className="border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-semibold"
                  title="Añadir este objeto al centro del plano"
                >
                  Añadir
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Importación de modelo .glb personalizado */}
        <label className="mt-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2 text-[11px] font-semibold text-sky-700 hover:border-[#005BAA] hover:bg-sky-50/50 transition">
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

      {/* Botón restaurar escena demo */}
      <Button
        variant="secondary"
        size="sm"
        fullWidth
        onClick={onSelectDemoProject}
        icon={<RotateCcw className="h-3.5 w-3.5 text-slate-500" />}
      >
        Restaurar Escena Demo
      </Button>
    </div>
  );
};
