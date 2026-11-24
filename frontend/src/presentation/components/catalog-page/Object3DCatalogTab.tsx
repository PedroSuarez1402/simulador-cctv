"use client";

/**
 * Capa de Presentación - Catálogo: Object3DCatalogTab
 * Responsabilidad Única (SRP): Gestionar el catálogo global de modelos 3D (.glb),
 * permitiendo filtrar por categoría, inspeccionar sus dimensiones métricas,
 * crear nuevos activos .glb compartidos y editar o eliminar modelos existentes.
 */
import React, { useMemo, useState } from "react";
import { Box, Edit3, EyeOff, Search, ShieldCheck, Trash2 } from "lucide-react";
import { SceneObjectCatalogItem } from "@/domain/types";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { Button, Input, Select } from "@/presentation/components/ui";
import {
  INITIAL_OBJECT_3D_FORM,
  Object3DCatalogForm,
  Object3DFormState,
  objectItemToFormState,
} from "./Object3DCatalogForm";

interface Props {
  objectsCatalog: SceneObjectCatalogItem[];
  onObjectsCatalogChanged: (next: SceneObjectCatalogItem[]) => void;
  onNotify: (msg: string) => void;
}

const OBJECT_CATEGORY_LABELS: Record<string, string> = {
  personas: "Personas / Objetivos",
  vehiculos: "Vehículos",
  mobiliario: "Mobiliario",
  infraestructura: "Infraestructura CPD",
  accesos: "Control de Accesos",
  arquitectura: "Arquitectura",
  vegetacion: "Vegetación",
  personalizado: "Personalizado",
};

export const Object3DCatalogTab: React.FC<Props> = ({
  objectsCatalog,
  onObjectsCatalogChanged,
  onNotify,
}) => {
  const [form, setForm] = useState<Object3DFormState>(INITIAL_OBJECT_3D_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const filteredObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return objectsCatalog.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.typeKey.toLowerCase().includes(q)
      );
    });
  }, [objectsCatalog, searchQuery, categoryFilter]);

  const handleSave = async () => {
    if (!form.name.trim() || (!form.glbUrl && !form.pendingFile)) return;
    setIsSaving(true);
    try {
      let resolvedGlbUrl = form.glbUrl;

      // Si el ingeniero cargó un archivo .glb local, subirlo como binario puro al servidor (sin Base64)
      if (form.pendingFile) {
        const uploaded = await CctvApiFacade.uploadSceneObjectGlb(form.pendingFile);
        resolvedGlbUrl = uploaded.glbUrl;
      }

      if (resolvedGlbUrl.startsWith("blob:")) {
        throw new Error(
          "No se pudo subir el archivo .glb al servidor. Selecciona nuevamente el archivo."
        );
      }

      const saved = await CctvApiFacade.saveSceneObjectCatalogItem({
        id: form.id,
        name: form.name.trim(),
        category: form.category,
        typeKey: form.typeKey || "custom_glb",
        glbUrl: resolvedGlbUrl,
        widthM: form.widthM,
        depthM: form.depthM,
        heightM: form.heightM,
        blocksVision: form.blocksVision,
        accentHex: form.accentHex,
      });

      if (form.glbUrl.startsWith("blob:")) {
        URL.revokeObjectURL(form.glbUrl);
      }

      const exists = objectsCatalog.some((o) => o.id === saved.id);
      const next = exists
        ? objectsCatalog.map((o) => (o.id === saved.id ? saved : o))
        : [...objectsCatalog, saved];

      onObjectsCatalogChanged(next);
      setForm(INITIAL_OBJECT_3D_FORM);
      onNotify(
        exists
          ? `Objeto 3D "${saved.name}" actualizado en el catálogo global.`
          : `Objeto 3D "${saved.name}" publicado en la librería global.`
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

  return (
    <div className="space-y-5">
      <Object3DCatalogForm
        form={form}
        isSaving={isSaving}
        onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
        onSubmit={handleSave}
        onReset={() => setForm(INITIAL_OBJECT_3D_FORM)}
        onNotify={onNotify}
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Librería Global de Objetos 3D ({filteredObjects.length} de{" "}
              {objectsCatalog.length})
            </h3>
            <p className="text-xs text-slate-500">
              Todos los modelos .glb listados aquí aparecen automáticamente en el panel izquierdo del simulador.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <Input
                inputSize="sm"
                placeholder="Buscar objeto 3D..."
                leftIcon={<Search className="h-3.5 w-3.5" />}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Select
              selectSize="sm"
              fullWidth={false}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { value: "ALL", label: "Todas las Categorías" },
                { value: "personas", label: "Personas / Objetivos" },
                { value: "vehiculos", label: "Vehículos" },
                { value: "mobiliario", label: "Mobiliario" },
                { value: "infraestructura", label: "Infraestructura CPD" },
                { value: "accesos", label: "Control de Accesos" },
                { value: "arquitectura", label: "Arquitectura" },
                { value: "vegetacion", label: "Vegetación" },
                { value: "personalizado", label: "Personalizado" },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {filteredObjects.map((item) => {
            const isEditing = form.id === item.id;
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                  isEditing
                    ? "border-[#005BAA] bg-sky-50/70 shadow-xs"
                    : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-white"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-2xs"
                        style={{ backgroundColor: item.accentHex || "#005BAA" }}
                      >
                        <Box className="h-4 w-4" />
                      </span>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">
                          {item.name}
                        </h4>
                        <span className="text-[10.5px] font-medium text-slate-500">
                          {OBJECT_CATEGORY_LABELS[item.category] ?? item.category}
                        </span>
                      </div>
                    </div>
                    {item.isBuiltIn && (
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-slate-600">
                        Base
                      </span>
                    )}
                  </div>

                  <div className="mt-3 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
                    <div>
                      Dim:{" "}
                      <strong>
                        {item.widthM}×{item.depthM} m
                      </strong>
                    </div>
                    <div>
                      Altura: <strong>{item.heightM} m</strong>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10.5px]">
                    {item.blocksVision ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <EyeOff className="h-3 w-3" />
                        Ocluye visión 2D
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <ShieldCheck className="h-3 w-3" />
                        Objetivo / Permeable
                      </span>
                    )}
                    {item.createdByName && (
                      <span className="text-slate-400">
                        Por {item.createdByName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-slate-200/80 pt-2.5">
                  <Button
                    variant={isEditing ? "primary" : "outline"}
                    size="xs"
                    onClick={() => {
                      setForm(objectItemToFormState(item));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    icon={<Edit3 className="h-3 w-3" />}
                  >
                    Editar / Ver 3D
                  </Button>
                  <Button
                    variant="danger-soft"
                    size="icon-xs"
                    onClick={() => handleDelete(item)}
                    icon={<Trash2 className="h-3 w-3" />}
                    title="Eliminar objeto 3D"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
