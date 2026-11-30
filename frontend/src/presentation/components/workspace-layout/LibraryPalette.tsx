/**
 * Capa de Presentación - Layout: LibraryPalette
 * Responsabilidad Única (SRP): Librería organizada por pestañas principales
 * (Cámaras vs Objetos 3D), sub-pestañas por categoría con conteo en vivo,
 * buscador transversal y filas arrastrables con miniatura 3D.
 */
import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  FileUp,
  GripVertical,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  CameraCatalogItem,
  DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  SceneObjectCatalogItem,
} from "@/domain/types";
import {
  CAMERA_CATEGORIES,
  CAMERA_CATEGORY_LABELS,
  SCENE_OBJECT_CATEGORIES,
  SCENE_OBJECT_CATEGORY_LABELS,
} from "@/domain/catalogCategories";
import { Button, Input } from "@/presentation/components/ui";
import { LibraryObjectRow } from "./LibraryObjectRow";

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
  const [activeSection, setActiveSection] = useState<"cameras" | "objects">("cameras");
  const [activeCamCategory, setActiveCamCategory] = useState<string>("dome");
  const [activeObjCategory, setActiveObjCategory] = useState<string>("personas");

  const isSearching = searchQuery.trim().length > 0;

  const camCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of catalog) {
      counts[c.category] = (counts[c.category] ?? 0) + 1;
    }
    return counts;
  }, [catalog]);

  const objCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const o of objectsCatalog) {
      counts[o.category] = (counts[o.category] ?? 0) + 1;
    }
    return counts;
  }, [objectsCatalog]);

  const camTabs = useMemo(() => {
    const known = new Set<string>(CAMERA_CATEGORIES.map((c) => c.key));
    const extras = Object.keys(camCounts)
      .filter((k) => !known.has(k))
      .map((k) => ({ key: k, label: k, shortLabel: k }));
    return [...CAMERA_CATEGORIES, ...extras].filter(
      (tab) => (camCounts[tab.key] ?? 0) > 0
    );
  }, [camCounts]);

  const objTabs = useMemo(() => {
    const known = new Set<string>(SCENE_OBJECT_CATEGORIES.map((c) => c.key));
    const extras = Object.keys(objCounts)
      .filter((k) => !known.has(k))
      .map((k) => ({ key: k, label: k, shortLabel: k }));
    return [...SCENE_OBJECT_CATEGORIES, ...extras].filter(
      (tab) => (objCounts[tab.key] ?? 0) > 0
    );
  }, [objCounts]);

  useEffect(() => {
    if (camTabs.length > 0 && !camTabs.some((t) => t.key === activeCamCategory)) {
      setActiveCamCategory(camTabs[0].key);
    }
  }, [camTabs, activeCamCategory]);

  useEffect(() => {
    if (objTabs.length > 0 && !objTabs.some((t) => t.key === activeObjCategory)) {
      setActiveObjCategory(objTabs[0].key);
    }
  }, [objTabs, activeObjCategory]);

  const searchedCameras = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return catalog.filter(
      (c) =>
        c.brand.toLowerCase().includes(q) ||
        c.model.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (CAMERA_CATEGORY_LABELS[c.category] ?? "").toLowerCase().includes(q) ||
        `${c.megapixels}mp`.includes(q) ||
        c.lensSpec.toLowerCase().includes(q)
    );
  }, [catalog, searchQuery]);

  const searchedObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return objectsCatalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (SCENE_OBJECT_CATEGORY_LABELS[p.category] ?? "").toLowerCase().includes(q) ||
        p.typeKey.toLowerCase().includes(q) ||
        (p.blocksVision ? "ocluye bloquea" : "objetivo persona").includes(q)
    );
  }, [objectsCatalog, searchQuery]);

  const visibleCameras = useMemo(() => {
    if (isSearching) return searchedCameras;
    return catalog.filter((c) => c.category === activeCamCategory);
  }, [isSearching, searchedCameras, catalog, activeCamCategory]);

  const visibleObjects = useMemo(() => {
    if (isSearching) return searchedObjects;
    return objectsCatalog.filter((o) => o.category === activeObjCategory);
  }, [isSearching, searchedObjects, objectsCatalog, activeObjCategory]);

  const otherSectionMatches =
    activeSection === "cameras" ? searchedObjects.length : searchedCameras.length;

  const activeCategoryTabs = activeSection === "cameras" ? camTabs : objTabs;
  const activeCategoryCounts = activeSection === "cameras" ? camCounts : objCounts;
  const activeCategoryKey =
    activeSection === "cameras" ? activeCamCategory : activeObjCategory;
  const setActiveCategoryKey =
    activeSection === "cameras" ? setActiveCamCategory : setActiveObjCategory;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* Cabecera fija: buscador + pestañas principales + sub-pestañas por categoría */}
      <div className="shrink-0 space-y-2 border-b border-slate-100 pb-2">
        <div className="relative flex items-center gap-1">
          <Input
            inputSize="sm"
            placeholder="Buscar cámara, marca, MP u objeto 3D..."
            leftIcon={<Search className="h-3.5 w-3.5 text-slate-400" />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {isSearching && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearchQuery("")}
              icon={<X className="h-3.5 w-3.5" />}
              title="Limpiar búsqueda"
              aria-label="Limpiar búsqueda"
            />
          )}
        </div>

        {/* Pestañas principales: Cámaras vs Objetos 3D */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
          <Button
            type="button"
            variant={activeSection === "cameras" ? "primary" : "ghost"}
            size="xs"
            onClick={() => setActiveSection("cameras")}
            className="text-[11px]"
          >
            Cámaras ({isSearching ? searchedCameras.length : catalog.length})
          </Button>
          <Button
            type="button"
            variant={activeSection === "objects" ? "primary" : "ghost"}
            size="xs"
            onClick={() => setActiveSection("objects")}
            className="text-[11px]"
          >
            Objetos 3D ({isSearching ? searchedObjects.length : objectsCatalog.length})
          </Button>
        </div>

        {/* Sub-pestañas por categoría */}
        {!isSearching && activeCategoryTabs.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {activeCategoryTabs.map((tab) => {
              const isActive = activeCategoryKey === tab.key;
              return (
                <Button
                  key={tab.key}
                  type="button"
                  variant={isActive ? "primary" : "secondary"}
                  size="xs"
                  onClick={() => setActiveCategoryKey(tab.key)}
                  title={tab.label}
                  className="text-[10.5px]"
                >
                  <span>{tab.shortLabel}</span>
                  <span
                    className={`rounded-full px-1 font-mono text-[9.5px] font-bold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-200/80 text-slate-700"
                    }`}
                  >
                    {activeCategoryCounts[tab.key] ?? 0}
                  </span>
                </Button>
              );
            })}
          </div>
        )}

        {isSearching && (
          <div className="flex items-center justify-between rounded-md bg-sky-50 px-2 py-1 text-[10.5px] text-slate-600">
            <span>Búsqueda en todas las categorías</span>
            {otherSectionMatches > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() =>
                  setActiveSection(activeSection === "cameras" ? "objects" : "cameras")
                }
                className="text-[10px] font-semibold text-[#005BAA]"
              >
                Ver {otherSectionMatches} en{" "}
                {activeSection === "cameras" ? "Objetos 3D" : "Cámaras"}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Lista desplazable a altura completa */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-1.5">
        {activeSection === "cameras" ? (
          visibleCameras.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-6 text-center text-[11px] text-slate-400">
              {isSearching
                ? "Sin cámaras coincidentes en esta pestaña"
                : "No hay cámaras en esta categoría"}
            </div>
          ) : (
            visibleCameras.map((cam) => (
              <div
                key={cam.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-cctv-catalog-id", cam.id);
                }}
                className="group flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 transition hover:border-[#005BAA] hover:bg-sky-50/50 cursor-grab active:cursor-grabbing"
                title="Arrastra al plano o pulsa +"
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#005BAA]" />
                  <Camera className="h-3.5 w-3.5 shrink-0 text-[#005BAA]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11.5px] font-semibold text-slate-900">
                      {cam.brand} {cam.model}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-500">
                      {cam.lensSpec}mm · {cam.sensorFormatLabel} · IR {cam.irRangeM}m
                    </div>
                    {isSearching && (
                      <span className="mt-0.5 inline-block rounded bg-slate-200/70 px-1 text-[9px] font-medium text-slate-600">
                        {CAMERA_CATEGORY_LABELS[cam.category] ?? cam.category}
                      </span>
                    )}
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
            ))
          )
        ) : visibleObjects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 py-6 text-center text-[11px] text-slate-400">
            {isSearching
              ? "Sin objetos 3D coincidentes en esta pestaña"
              : "No hay objetos 3D en esta categoría"}
          </div>
        ) : (
          visibleObjects.map((obj) => (
            <LibraryObjectRow
              key={obj.id}
              obj={obj}
              categoryLabel={
                SCENE_OBJECT_CATEGORY_LABELS[obj.category] ?? obj.category
              }
              showCategoryBadge={isSearching}
              onQuickAddObject={onQuickAddObject}
            />
          ))
        )}
      </div>

      {/* Pie fijo en pestaña Objetos 3D: importación directa */}
      {activeSection === "objects" && (
        <div className="shrink-0 pt-1">
          <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2 text-[11px] font-semibold text-[#005BAA] transition hover:border-[#005BAA] hover:bg-sky-50/50">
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
