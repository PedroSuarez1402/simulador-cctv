"use client";

/**
 * Capa de Presentación - Catálogo: CameraCatalogTable
 * Responsabilidad Única (SRP): Renderizar la tabla filtrable del catálogo global de cámaras
 * con buscador por texto, filtro por marca y categoría, y acciones de edición/eliminación.
 */
import React, { useMemo, useState } from "react";
import { CheckSquare, Edit3, Moon, Search, Trash2, X } from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";
import { getHorizontalPixelsFromMp } from "@/domain/optics/OpticalStrategy";
import { Button, Input, Select } from "@/presentation/components/ui";
import { CameraDeleteConfirmModal } from "./CameraDeleteConfirmModal";

const CATEGORY_LABELS: Record<string, string> = {
  dome: "Domo",
  turret: "Turret",
  bullet: "Bullet",
  ptz: "PTZ",
  fisheye: "Fisheye",
  multisensor: "Multisensor",
  box: "Box / LPR",
};

interface Props {
  catalog: CameraCatalogItem[];
  canManageCameras?: boolean;
  editingCameraId?: string;
  onEditCamera: (item: CameraCatalogItem) => void;
  onDeleteCamera: (item: CameraCatalogItem) => Promise<void> | void;
  onDeleteManyCameras?: (items: CameraCatalogItem[]) => Promise<void>;
}

export const CameraCatalogTable: React.FC<Props> = ({
  catalog,
  canManageCameras = true,
  editingCameraId,
  onEditCamera,
  onDeleteCamera,
  onDeleteManyCameras,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [brandFilter, setBrandFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Estado de selección múltiple y modal de confirmación de borrado
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pendingDeleteItems, setPendingDeleteItems] = useState<CameraCatalogItem[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const brands = useMemo(() => {
    const set = new Set<string>();
    catalog.forEach((c) => {
      if (c.brand) set.add(c.brand);
    });
    return Array.from(set).sort();
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (brandFilter !== "ALL" && item.brand !== brandFilter) return false;
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.brand.toLowerCase().includes(q) ||
        item.model.toLowerCase().includes(q) ||
        (item.partNumber && item.partNumber.toLowerCase().includes(q)) ||
        item.lensSpec.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchQuery, brandFilter, categoryFilter]);

  const allFilteredSelected =
    filteredCatalog.length > 0 && filteredCatalog.every((item) => selectedIds.has(item.id));

  const selectedItems = useMemo(
    () => catalog.filter((item) => selectedIds.has(item.id)),
    [catalog, selectedIds]
  );

  const toggleSelectionMode = () => {
    setSelectionMode((prev) => {
      if (prev) {
        setSelectedIds(new Set());
      }
      return !prev;
    });
  };

  const toggleItemSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredCatalog.forEach((item) => next.delete(item.id));
      } else {
        filteredCatalog.forEach((item) => next.add(item.id));
      }
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    if (pendingDeleteItems.length === 0) return;
    setIsDeleting(true);
    try {
      if (pendingDeleteItems.length === 1 && !onDeleteManyCameras) {
        await onDeleteCamera(pendingDeleteItems[0]);
      } else if (onDeleteManyCameras) {
        await onDeleteManyCameras(pendingDeleteItems);
      } else {
        for (const item of pendingDeleteItems) {
          await onDeleteCamera(item);
        }
      }

      const deletedSet = new Set(pendingDeleteItems.map((i) => i.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        deletedSet.forEach((id) => next.delete(id));
        return next;
      });
      setPendingDeleteItems([]);
      if (selectionMode && selectedIds.size <= deletedSet.size) {
        setSelectionMode(false);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Catálogo Global de Cámaras ({filteredCatalog.length} de{" "}
            {catalog.length})
          </h3>
          <p className="text-xs text-slate-500">
            {canManageCameras
              ? "Selecciona \u201CEditar\u201D para cargar cualquier cámara en el simulador óptico superior."
              : "Consulta de especificaciones técnicas del catálogo corporativo de cámaras."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
            <Input
              inputSize="sm"
              placeholder="Buscar marca, modelo, SKU..."
              leftIcon={<Search className="h-3.5 w-3.5" />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <Select
            selectSize="sm"
            fullWidth={false}
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            options={[
              { value: "ALL", label: "Todas las Marcas" },
              ...brands.map((b) => ({ value: b, label: b })),
            ]}
          />
          <Select
            selectSize="sm"
            fullWidth={false}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            options={[
              { value: "ALL", label: "Todos los Formatos" },
              { value: "dome", label: "Domo" },
              { value: "turret", label: "Turret" },
              { value: "bullet", label: "Bullet" },
              { value: "ptz", label: "PTZ" },
              { value: "fisheye", label: "Fisheye" },
              { value: "multisensor", label: "Multisensor" },
              { value: "box", label: "Box / LPR" },
            ]}
          />
          {canManageCameras && (
            <Button
              variant={selectionMode ? "primary" : "outline"}
              size="sm"
              onClick={toggleSelectionMode}
              icon={selectionMode ? <X className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}
              title="Activar selección múltiple para eliminar varias cámaras"
            >
              {selectionMode ? "Cancelar selección" : "Seleccionar"}
            </Button>
          )}
          {canManageCameras && selectionMode && selectedItems.length > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setPendingDeleteItems(selectedItems)}
              icon={<Trash2 className="h-3.5 w-3.5" />}
            >
              Eliminar ({selectedItems.length})
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#004482] bg-[#005BAA] text-[11px] font-bold uppercase text-white">
            <tr>
              {selectionMode && (
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    aria-label="Seleccionar todas las cámaras visibles"
                    className="h-3.5 w-3.5 cursor-pointer accent-sky-300 rounded"
                  />
                </th>
              )}
              <th className="px-3 py-2.5">Marca / Modelo</th>
              <th className="px-3 py-2.5">Formato</th>
              <th className="px-3 py-2.5">Resolución Nativa</th>
              <th className="px-3 py-2.5">Sensor CMOS</th>
              <th className="px-3 py-2.5">Lente &amp; FOV</th>
              <th className="px-3 py-2.5">IR / Alcance</th>
              <th className="px-3 py-2.5">Protección</th>
              {canManageCameras && <th className="px-3 py-2.5 text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700">
            {filteredCatalog.map((item) => {
              const res = getHorizontalPixelsFromMp(
                item.megapixels,
                item.resolutionWidthPx,
                item.resolutionHeightPx
              );
              const isEditing = editingCameraId === item.id;
              const isSelected = selectedIds.has(item.id);
              return (
                <tr
                  key={item.id}
                  onClick={selectionMode ? () => toggleItemSelection(item.id) : undefined}
                  className={`${
                    isSelected
                      ? "bg-rose-50/60"
                      : isEditing
                        ? "bg-sky-50/80"
                        : "hover:bg-slate-50/80"
                  } ${selectionMode ? "cursor-pointer" : ""}`}
                >
                  {selectionMode && (
                    <td
                      className="px-3 py-2.5 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleItemSelection(item.id)}
                        aria-label={`Seleccionar ${item.brand} ${item.model}`}
                        className="h-3.5 w-3.5 cursor-pointer accent-[#005BAA] rounded"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2.5">
                    <div className="font-bold text-slate-900">
                      {item.brand} {item.model}
                    </div>
                    <div className="flex items-center gap-2 text-[10.5px] text-slate-500">
                      {item.partNumber && (
                        <span className="font-mono">{item.partNumber}</span>
                      )}
                      {item.createdByName && (
                        <span>· Por {item.createdByName}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    <span className="font-bold text-[#005BAA]">
                      {item.megapixels} MP
                    </span>
                    <span className="block text-[10.5px] text-slate-500">
                      {res.hPx}×{res.vPx} px
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    <span className="font-semibold text-slate-800">
                      {item.sensorFormatLabel}
                    </span>
                    <span className="block text-[10.5px] text-slate-500">
                      {item.sensorWidthMm}×{item.sensorHeightMm} mm
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    <span className="font-semibold text-slate-800">
                      {item.lensSpec} mm
                    </span>
                    {item.officialHfovDeg && (
                      <span className="block text-[10.5px] font-semibold text-emerald-700">
                        FOV Oficial: {item.officialHfovDeg}°×
                        {item.officialVfovDeg ?? "—"}°
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    <span className="flex items-center gap-1 font-semibold text-emerald-700">
                      <Moon className="h-3 w-3" />
                      IR {item.irRangeM ?? item.defaultReachM}m
                    </span>
                    <span className="block text-[10.5px] text-slate-500">
                      Cono: {item.defaultReachM}m
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[11px]">
                    <div className="font-medium text-slate-700">
                      {[
                        item.ipRating,
                        item.ikRating,
                        item.wdrDb ? `${item.wdrDb}dB` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Estándar"}
                    </div>
                    {item.powerSpec && (
                      <div className="text-[10px] text-slate-500">
                        {item.powerSpec}
                      </div>
                    )}
                  </td>
                  {canManageCameras && (
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant={isEditing ? "primary" : "outline"}
                          size="xs"
                          onClick={() => onEditCamera(item)}
                          icon={<Edit3 className="h-3 w-3" />}
                        >
                          Editar
                        </Button>
                        <Button
                          variant="danger-soft"
                          size="icon-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteItems([item]);
                          }}
                          icon={<Trash2 className="h-3 w-3" />}
                          title="Eliminar cámara del catálogo"
                        />
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal de confirmación de eliminación (individual o múltiple) */}
      <CameraDeleteConfirmModal
        items={pendingDeleteItems}
        isDeleting={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDeleteItems([])}
      />
    </div>
  );
};
