/**
 * Capa de Presentación - Layout: LibraryPalette
 * Paleta de librería lateral con selectores desplegables y buscadores integrados
 * para Cámaras de catálogo y Objetos 3D (.glb).
 * Evita que el menú lateral se vuelva inmenso al gestionar cientos de modelos.
 */
import React, { useMemo, useState } from "react";
import {
  Search,
  ChevronDown,
  GripVertical,
  Plus,
  Box,
  FileUp,
  RotateCcw,
  Camera,
  X,
  Check,
} from "lucide-react";
import {
  CameraCatalogItem,
  GLB_OBJECT_PRESETS,
  GlbObjectType,
  GlbPresetDefinition,
} from "@/domain/types";
import { ActiveToolMode } from "@/presentation/hooks/useCanvasDraw";
import { Button } from "@/presentation/components/ui";

export interface LibraryPaletteProps {
  catalog: CameraCatalogItem[];
  setToolMode: (mode: ActiveToolMode) => void;
  onCustomGlbUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectDemoProject: () => void;
  onQuickAddCamera?: (catalogId: string) => void;
  onQuickAddObject?: (presetType: GlbObjectType) => void;
  onImportFloorplan?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  hasFloorplan?: boolean;
  onRemoveFloorplan?: () => void;
  floorplanDimensions?: { width: number; height: number } | null;
}

export const LibraryPalette: React.FC<LibraryPaletteProps> = ({
  catalog,
  setToolMode,
  onCustomGlbUpload,
  onSelectDemoProject,
  onQuickAddCamera,
  onQuickAddObject,
  onImportFloorplan,
  hasFloorplan = false,
  onRemoveFloorplan,
  floorplanDimensions,
}) => {
  // Estado para la sección de Cámaras
  const [selectedCameraId, setSelectedCameraId] = useState<string>(
    catalog[0]?.id || ""
  );
  const [isCameraDropdownOpen, setIsCameraDropdownOpen] = useState(false);
  const [cameraSearchQuery, setCameraSearchQuery] = useState("");

  // Estado para la sección de Objetos 3D
  const [selectedObjectType, setSelectedObjectType] = useState<GlbObjectType>(
    GLB_OBJECT_PRESETS[0]?.type || "person"
  );
  const [isObjectDropdownOpen, setIsObjectDropdownOpen] = useState(false);
  const [objectSearchQuery, setObjectSearchQuery] = useState("");

  // Cámara seleccionada actualmente
  const activeCamera = useMemo(() => {
    return catalog.find((c) => c.id === selectedCameraId) || catalog[0] || null;
  }, [catalog, selectedCameraId]);

  // Filtrado de cámaras en tiempo real por búsqueda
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

  // Objeto 3D seleccionado actualmente
  const activeObject = useMemo(() => {
    return (
      GLB_OBJECT_PRESETS.find((p) => p.type === selectedObjectType) ||
      GLB_OBJECT_PRESETS[0]
    );
  }, [selectedObjectType]);

  // Filtrado de objetos 3D en tiempo real por búsqueda
  const filteredObjects = useMemo(() => {
    if (!objectSearchQuery.trim()) return GLB_OBJECT_PRESETS;
    const q = objectSearchQuery.toLowerCase();
    return GLB_OBJECT_PRESETS.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        (p.blocksVision ? "ocluye bloquea" : "objetivo persona").includes(q)
    );
  }, [objectSearchQuery]);

  return (
    <div className="flex flex-col gap-4">
      {/* =========================================================================
          0. SECCIÓN: PLANO ARQUITECTÓNICO DE FONDO (PDF, JPG, PNG)
         ========================================================================= */}
      {onImportFloorplan && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <FileUp className="h-3.5 w-3.5 text-amber-600" />
              <span>Plano Arquitectónico</span>
            </span>
            <span className="text-[10px] rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 font-mono">
              PDF / JPG / PNG
            </span>
          </div>

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-2 text-xs font-semibold text-slate-700 hover:border-[#005BAA] hover:bg-sky-50/40 hover:text-[#005BAA] transition cursor-pointer group">
            <FileUp className="h-4 w-4 text-sky-700 group-hover:scale-110 transition" />
            <span>{hasFloorplan ? "Cambiar Plano" : "Cargar Plano (PDF o Imagen)"}</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,image/*"
              onChange={onImportFloorplan}
              className="hidden"
            />
          </label>

          {hasFloorplan && (
            <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-500 pt-1.5 border-t border-slate-100">
              <span className="truncate">
                {floorplanDimensions
                  ? `${floorplanDimensions.width}×${floorplanDimensions.height} px`
                  : "Plano cargado"}
              </span>
              {onRemoveFloorplan && (
                <button
                  type="button"
                  onClick={onRemoveFloorplan}
                  className="text-rose-600 hover:underline font-semibold cursor-pointer shrink-0"
                >
                  Remover
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          1. SECCIÓN: CÁMARAS DE SEGURIDAD (Desplegable con Buscador)
         ========================================================================= */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Camera className="h-3 w-3 text-sky-600" />
            <span>Cámaras ({catalog.length})</span>
          </span>
          <span className="text-[10px] text-slate-400">Arrastrar o añadir</span>
        </div>

        {/* Selector Desplegable de Cámaras */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsCameraDropdownOpen((prev) => !prev);
              setIsObjectDropdownOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left text-xs transition shadow-2xs cursor-pointer ${
              isCameraDropdownOpen
                ? "border-[#005BAA] ring-2 ring-sky-100"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            {activeCamera ? (
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 truncate">
                    {activeCamera.brand} {activeCamera.model}
                  </span>
                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-700 shrink-0 ml-1">
                    {activeCamera.megapixels} MP
                  </span>
                </div>
                <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                  Lente: {activeCamera.lensSpec} mm · Sensor: {activeCamera.sensorFormatLabel}
                </div>
              </div>
            ) : (
              <span className="text-slate-400">Seleccionar cámara...</span>
            )}
            <ChevronDown
              className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                isCameraDropdownOpen ? "rotate-180 text-[#005BAA]" : ""
              }`}
            />
          </button>

          {/* Menú Desplegable Flotante con Buscador */}
          {isCameraDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsCameraDropdownOpen(false)}
              />
              <div className="absolute left-0 top-full mt-1.5 z-40 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl animate-fadeIn text-slate-800">
                {/* Campo de Búsqueda */}
                <div className="relative mb-2 flex items-center">
                  <Search className="absolute left-2.5 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={cameraSearchQuery}
                    onChange={(e) => setCameraSearchQuery(e.target.value)}
                    placeholder="Buscar marca, modelo, MP..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 py-1.5 text-xs text-slate-800 outline-hidden focus:border-[#005BAA] focus:bg-white focus:ring-1 focus:ring-[#005BAA]"
                  />
                  {cameraSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setCameraSearchQuery("")}
                      className="absolute right-2 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Lista de Cámaras con Altura Máxima y Scroll */}
                <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
                  {filteredCameras.length > 0 ? (
                    filteredCameras.map((cam) => {
                      const isSelected = cam.id === activeCamera?.id;
                      return (
                        <div
                          key={cam.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("application/x-cctv-catalog-id", cam.id);
                          }}
                          onClick={() => {
                            setSelectedCameraId(cam.id);
                            setIsCameraDropdownOpen(false);
                          }}
                          className={`flex items-center justify-between gap-2 rounded-xl p-2 text-xs transition cursor-grab active:cursor-grabbing ${
                            isSelected
                              ? "bg-sky-50 border border-sky-200 text-sky-900 font-medium"
                              : "hover:bg-slate-50 border border-transparent"
                          }`}
                          title="Arrastra directamente al plano o haz clic para seleccionar"
                        >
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
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-400">
                      No se encontraron cámaras con &quot;{cameraSearchQuery}&quot;
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Tarjeta Draggable de la Cámara Seleccionada */}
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
                <button
                  type="button"
                  onClick={() => onQuickAddCamera(activeCamera.id)}
                  className="inline-flex items-center gap-1 rounded-md bg-white border border-sky-200 px-2 py-0.5 text-[10.5px] font-semibold text-[#005BAA] hover:bg-[#005BAA] hover:text-white transition shadow-2xs cursor-pointer"
                  title="Añadir esta cámara al centro del plano"
                >
                  <Plus className="h-3 w-3" />
                  <span>Añadir</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          2. SECCIÓN: CERRAMIENTOS (Muro Opaco y Vidrio)
         ========================================================================= */}
      <div>
        <span className="mb-1.5 block font-bold uppercase tracking-wider text-[10px] text-slate-500">
          Cerramientos
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div
            draggable
            onDragStart={(e) => e.dataTransfer.setData("application/x-cctv-wall-type", "muro")}
            onClick={() => setToolMode("draw_wall_muro")}
            className="cursor-grab rounded-xl border border-slate-200 bg-white p-2 text-center shadow-2xs hover:border-amber-500 hover:bg-amber-50/20 transition cursor-pointer"
            title="Arrastra o haz clic para trazar Muro Opaco"
          >
            <div className="font-semibold text-slate-800 text-xs">Muro Opaco</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Genera sombra</div>
          </div>
          <div
            draggable
            onDragStart={(e) => e.dataTransfer.setData("application/x-cctv-wall-type", "vidrio")}
            onClick={() => setToolMode("draw_wall_vidrio")}
            className="cursor-grab rounded-xl border border-slate-200 bg-white p-2 text-center shadow-2xs hover:border-teal-500 hover:bg-teal-50/20 transition cursor-pointer"
            title="Arrastra o haz clic para trazar Vidrio Translúcido"
          >
            <div className="font-semibold text-teal-700 text-xs">Muro Vidrio</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Visión libre</div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          3. SECCIÓN: OBJETOS 3D (.glb) (Desplegable con Buscador)
         ========================================================================= */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Box className="h-3 w-3 text-emerald-600" />
            <span>Objetos 3D ({GLB_OBJECT_PRESETS.length})</span>
          </span>
          <span className="text-[10px] text-slate-400">Arrastrar o añadir</span>
        </div>

        {/* Selector Desplegable de Objetos 3D */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsObjectDropdownOpen((prev) => !prev);
              setIsCameraDropdownOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left text-xs transition shadow-2xs cursor-pointer ${
              isObjectDropdownOpen
                ? "border-emerald-500 ring-2 ring-emerald-100"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            {activeObject ? (
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Box className="h-4 w-4 shrink-0" style={{ color: activeObject.accentHex }} />
                <span className="font-semibold text-slate-900 truncate">
                  {activeObject.label}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500 ml-auto shrink-0">
                  {activeObject.blocksVision ? "Ocluye" : "Objetivo"}
                </span>
              </div>
            ) : (
              <span className="text-slate-400">Seleccionar objeto...</span>
            )}
            <ChevronDown
              className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                isObjectDropdownOpen ? "rotate-180 text-emerald-600" : ""
              }`}
            />
          </button>

          {/* Menú Desplegable Flotante con Buscador */}
          {isObjectDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsObjectDropdownOpen(false)}
              />
              <div className="absolute left-0 top-full mt-1.5 z-40 w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xl animate-fadeIn text-slate-800">
                {/* Campo de Búsqueda */}
                <div className="relative mb-2 flex items-center">
                  <Search className="absolute left-2.5 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={objectSearchQuery}
                    onChange={(e) => setObjectSearchQuery(e.target.value)}
                    placeholder="Buscar persona, vehículo, rack..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-7 py-1.5 text-xs text-slate-800 outline-hidden focus:border-emerald-500 focus:bg-white focus:ring-1 focus:ring-emerald-500"
                  />
                  {objectSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setObjectSearchQuery("")}
                      className="absolute right-2 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Lista de Objetos con Altura Máxima y Scroll */}
                <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
                  {filteredObjects.length > 0 ? (
                    filteredObjects.map((obj) => {
                      const isSelected = obj.type === activeObject?.type;
                      return (
                        <div
                          key={obj.type}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("application/x-cctv-preset-type", obj.type);
                          }}
                          onClick={() => {
                            setSelectedObjectType(obj.type);
                            setIsObjectDropdownOpen(false);
                          }}
                          className={`flex items-center justify-between gap-2 rounded-xl p-2 text-xs transition cursor-grab active:cursor-grabbing ${
                            isSelected
                              ? "bg-emerald-50 border border-emerald-200 text-emerald-950 font-medium"
                              : "hover:bg-slate-50 border border-transparent"
                          }`}
                          title="Arrastra directamente al plano o haz clic para seleccionar"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Box className="h-3.5 w-3.5 shrink-0" style={{ color: obj.accentHex }} />
                            <span className="truncate">{obj.label}</span>
                            {isSelected && <Check className="h-3 w-3 text-emerald-600 shrink-0" />}
                          </div>
                          <span className="text-[10px] font-medium text-slate-400 shrink-0">
                            {obj.blocksVision ? "Ocluye" : "Objetivo"}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-400">
                      No se encontraron objetos con &quot;{objectSearchQuery}&quot;
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Tarjeta Draggable del Objeto Seleccionado */}
        {activeObject && (
          <div
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/x-cctv-preset-type", activeObject.type);
            }}
            className="mt-2 flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 shadow-2xs transition hover:border-emerald-500 hover:bg-emerald-50/70 cursor-grab active:cursor-grabbing group"
            title="Arrastra este modelo al plano"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <GripVertical className="h-4 w-4 text-emerald-500 shrink-0 group-hover:text-emerald-700" />
                <Box className="h-3.5 w-3.5 shrink-0" style={{ color: activeObject.accentHex }} />
                <span className="font-bold text-slate-900 truncate text-xs">
                  {activeObject.label}
                </span>
              </div>
              <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 shrink-0">
                {activeObject.blocksVision ? "Ocluye visión" : "Objetivo"}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
              <span>Altura: {activeObject.heightM}m</span>
              <span>Dimensiones: {activeObject.widthM}×{activeObject.depthM}m</span>
            </div>

            <div className="flex items-center gap-2 pt-1 border-t border-emerald-100">
              <span className="text-[10px] text-emerald-800 font-medium flex-1">
                ↔ Arrastra al plano
              </span>
              {onQuickAddObject && (
                <button
                  type="button"
                  onClick={() => onQuickAddObject(activeObject.type)}
                  className="inline-flex items-center gap-1 rounded-md bg-white border border-emerald-200 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white transition shadow-2xs cursor-pointer"
                  title="Añadir este objeto al centro del plano"
                >
                  <Plus className="h-3 w-3" />
                  <span>Añadir</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Botón de importación .glb personalizado */}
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

