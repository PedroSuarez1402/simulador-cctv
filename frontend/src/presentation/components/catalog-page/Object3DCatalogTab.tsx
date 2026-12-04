"use client";

/**
 * Capa de Presentación - Catálogo: Object3DCatalogTab
 * Responsabilidad Única (SRP): Gestionar el catálogo global de modelos 3D (.glb)
 * organizado en pestañas por categoría con conteo en vivo, búsqueda transversal
 * y tarjetas con vista previa miniatura 3D.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Box, Lock, Search, X } from "lucide-react";
import { SceneObjectCatalogItem } from "@/domain/types";
import {
  SCENE_OBJECT_CATEGORIES,
  SCENE_OBJECT_CATEGORY_LABELS,
} from "@/domain/catalogCategories";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { glbFlyweightCache } from "@/infrastructure/three/GlbFlyweightCache";
import { glbThumbnailGenerator } from "@/infrastructure/three/GlbThumbnailGenerator";
import { Button, Input } from "@/presentation/components/ui";
import {
  INITIAL_OBJECT_3D_FORM,
  Object3DCatalogForm,
  Object3DFormState,
  objectItemToFormState,
} from "./Object3DCatalogForm";
import { Object3DThumbnailCard } from "./Object3DThumbnailCard";

interface Props {
  objectsCatalog: SceneObjectCatalogItem[];
  canManageObjects3D?: boolean;
  onObjectsCatalogChanged: (next: SceneObjectCatalogItem[]) => void;
  onNotify: (msg: string) => void;
}

export const Object3DCatalogTab: React.FC<Props> = ({
  objectsCatalog,
  canManageObjects3D = true,
  onObjectsCatalogChanged,
  onNotify,
}) => {
  const [form, setForm] = useState<Object3DFormState>(INITIAL_OBJECT_3D_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("personas");
  const hasAutoSelectedRef = useRef(false);

  const countsByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of objectsCatalog) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [objectsCatalog]);

  const availableTabs = useMemo(() => {
    const knownKeys = new Set<string>(SCENE_OBJECT_CATEGORIES.map((c) => c.key));
    const extras = Object.keys(countsByCategory)
      .filter((k) => !knownKeys.has(k))
      .map((k) => ({ key: k, label: SCENE_OBJECT_CATEGORY_LABELS[k] ?? k }));
    return [...SCENE_OBJECT_CATEGORIES, ...extras];
  }, [countsByCategory]);

  useEffect(() => {
    if (hasAutoSelectedRef.current || objectsCatalog.length === 0) return;
    hasAutoSelectedRef.current = true;
    const firstWithItems = availableTabs.find(
      (tab) => (countsByCategory[tab.key] ?? 0) > 0
    );
    if (firstWithItems) {
      setActiveCategory(firstWithItems.key);
    }
  }, [objectsCatalog.length, availableTabs, countsByCategory]);

  const isSearching = searchQuery.trim().length > 0;

  const displayedObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return objectsCatalog.filter((item) => item.category === activeCategory);
    }
    return objectsCatalog.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (SCENE_OBJECT_CATEGORY_LABELS[item.category] ?? "")
          .toLowerCase()
          .includes(q) ||
        item.typeKey.toLowerCase().includes(q)
    );
  }, [objectsCatalog, searchQuery, activeCategory]);

  const handleSave = async () => {
    if (!form.name.trim() || (!form.glbUrl && !form.pendingFile)) return;
    setIsSaving(true);
    try {
      let resolvedGlbUrl = form.glbUrl;
      let optimizationNotice = "";

      // Si el ingeniero cargó un archivo .glb local, subirlo como binario puro al servidor (con optimización automática)
      if (form.pendingFile) {
        const uploaded = await CctvApiFacade.uploadSceneObjectGlb(form.pendingFile);
        resolvedGlbUrl = uploaded.glbUrl;
        if (
          uploaded.wasOptimized &&
          typeof uploaded.originalSizeBytes === "number" &&
          typeof uploaded.savedPercent === "number"
        ) {
          const origMb = (uploaded.originalSizeBytes / (1024 * 1024)).toFixed(1);
          const optMb = (uploaded.sizeBytes / (1024 * 1024)).toFixed(2);
          optimizationNotice = ` (Optimizado: ${origMb} MB → ${optMb} MB, -${uploaded.savedPercent}%)`;
        }
      }

      if (resolvedGlbUrl.startsWith("blob:")) {
        throw new Error(
          "No se pudo subir el archivo .glb al servidor. Selecciona nuevamente el archivo."
        );
      }

      // Generar miniatura .webp (~10 KB) desde la URL local o remota y persistirla en disco/MySQL
      let thumbnailUrl: string | undefined;
      try {
        const thumbSourceUrl = form.glbUrl || resolvedGlbUrl;
        const thumbDataUrl = await glbThumbnailGenerator.generateEphemeralThumbnail({
          glbUrl: thumbSourceUrl,
          widthM: form.widthM,
          heightM: form.heightM,
          depthM: form.depthM,
        });
        if (thumbDataUrl) {
          const uploadedThumb = await CctvApiFacade.uploadSceneObjectThumbnail(
            thumbDataUrl,
            form.name.trim()
          );
          thumbnailUrl = uploadedThumb.thumbnailUrl;
        }
      } catch {
        // El catálogo sigue funcionando; la tarjeta hará backfill automático si falla la subida previa
      }

      const saved = await CctvApiFacade.saveSceneObjectCatalogItem({
        id: form.id,
        name: form.name.trim(),
        category: form.category,
        typeKey: form.typeKey || "custom_glb",
        glbUrl: resolvedGlbUrl,
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
        widthM: form.widthM,
        depthM: form.depthM,
        heightM: form.heightM,
        blocksVision: form.blocksVision,
        accentHex: form.accentHex,
      });

      if (form.glbUrl.startsWith("blob:")) {
        glbFlyweightCache.evict(form.glbUrl);
        URL.revokeObjectURL(form.glbUrl);
      }

      const exists = objectsCatalog.some((o) => o.id === saved.id);
      const next = exists
        ? objectsCatalog.map((o) => (o.id === saved.id ? saved : o))
        : [...objectsCatalog, saved];

      onObjectsCatalogChanged(next);
      setActiveCategory(saved.category);
      setSearchQuery("");
      setForm(INITIAL_OBJECT_3D_FORM);
      onNotify(
        exists
          ? `Objeto 3D "${saved.name}" actualizado en el catálogo global.${optimizationNotice}`
          : `Objeto 3D "${saved.name}" publicado en la librería global.${optimizationNotice}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Error guardando objeto 3D");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: SceneObjectCatalogItem) => {
    try {
      await CctvApiFacade.deleteSceneObjectCatalogItem(item.id);
      onObjectsCatalogChanged(objectsCatalog.filter((o) => o.id !== item.id));
      if (form.id === item.id) {
        setForm(INITIAL_OBJECT_3D_FORM);
      }
      onNotify(`Objeto 3D "${item.name}" eliminado del catálogo.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Error eliminando objeto 3D");
    }
  };

  const handleEditItem = (item: SceneObjectCatalogItem) => {
    setForm(objectItemToFormState(item));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-5">
      {canManageObjects3D ? (
        <Object3DCatalogForm
          canManageObjects3D={canManageObjects3D}
          form={form}
          isSaving={isSaving}
          onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          onSubmit={handleSave}
          onReset={() => setForm(INITIAL_OBJECT_3D_FORM)}
          onNotify={onNotify}
        />
      ) : (
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 shadow-2xs">
          <Lock className="h-4 w-4 shrink-0 text-[#005BAA]" />
          <span>
            <strong>Modo solo lectura</strong> — Catálogo gestionado por administración.
          </span>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Librería Global de Objetos 3D ({objectsCatalog.length})
            </h3>
            <p className="text-xs text-slate-500">
              Navega por categoría o busca cualquier modelo .glb; todos aparecen automáticamente en el simulador.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-64">
              <Input
                inputSize="sm"
                placeholder="Buscar en todas las categorías..."
                leftIcon={<Search className="h-3.5 w-3.5" />}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            {isSearching && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setSearchQuery("")}
                icon={<X className="h-3.5 w-3.5" />}
                title="Limpiar búsqueda"
              >
                Limpiar
              </Button>
            )}
          </div>
        </div>

        {/* Pestañas por categoría con conteo en vivo */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
          {availableTabs.map((tab) => {
            const count = countsByCategory[tab.key] ?? 0;
            const isActive = !isSearching && activeCategory === tab.key;
            return (
              <Button
                key={tab.key}
                type="button"
                variant={isActive ? "primary" : "secondary"}
                size="sm"
                onClick={() => {
                  setActiveCategory(tab.key);
                  if (isSearching) setSearchQuery("");
                }}
                className={!isActive && count === 0 ? "opacity-60" : ""}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-200/80 text-slate-700"
                  }`}
                >
                  {count}
                </span>
              </Button>
            );
          })}
        </div>

        {isSearching && (
          <div className="mb-3 flex items-center justify-between rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-xs text-slate-700">
            <span>
              Resultados en todas las categorías para{" "}
              <strong className="text-[#005BAA]">&ldquo;{searchQuery.trim()}&rdquo;</strong>:{" "}
              <strong>{displayedObjects.length}</strong>
            </span>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setSearchQuery("")}
            >
              Volver a pestaña
            </Button>
          </div>
        )}

        {displayedObjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 text-center">
            <Box className="mb-2 h-7 w-7 text-slate-400" />
            <p className="text-xs font-semibold text-slate-700">
              {isSearching
                ? "No se encontraron modelos 3D que coincidan con la búsqueda."
                : `No hay objetos 3D registrados en "${SCENE_OBJECT_CATEGORY_LABELS[activeCategory] ?? activeCategory}".`}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {isSearching
                ? "Prueba con otro nombre o limpia el buscador para navegar por pestañas."
                : "Puedes subir un nuevo archivo .glb en el formulario superior asignándolo a esta categoría."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {displayedObjects.map((item) => (
              <Object3DThumbnailCard
                key={item.id}
                item={item}
                categoryLabel={
                  SCENE_OBJECT_CATEGORY_LABELS[item.category] ?? item.category
                }
                isEditing={canManageObjects3D && form.id === item.id}
                canManageObjects3D={canManageObjects3D}
                showCategoryBadge={isSearching}
                onEdit={handleEditItem}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
