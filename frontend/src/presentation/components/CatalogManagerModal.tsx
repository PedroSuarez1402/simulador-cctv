"use client";

/**
 * Capa de Presentación: Modal de Gestión del Catálogo de Cámaras.
 * Responsabilidad Única (SRP): Administrar el listado maestro del catálogo e importación CSV,
 * delegando el formulario de creación/edición al subcomponente CatalogEditorForm.
 */
import React, { useState } from "react";
import { Lock, X, Plus, Trash2, Upload } from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";
import { Button } from "@/presentation/components/ui";
import {
  CatalogEditorForm,
  CatalogFormValues,
  SENSOR_PRESETS,
} from "./workspace-layout/CatalogEditorForm";

interface Props {
  isOpen: boolean;
  catalog: CameraCatalogItem[];
  canManageCameras?: boolean;
  onClose: () => void;
  onSaveItem: (
    item: Omit<CameraCatalogItem, "id"> & { id?: string }
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onImportCsv: (csvText: string) => Promise<void>;
}

const DEFAULT_FORM_VALUES: CatalogFormValues = {
  brand: "OptiSec",
  model: "ProCam-400",
  category: "dome",
  megapixels: 4,
  lensSpec: "2.8-12",
  defaultFocalMm: 2.8,
  sensorFormatLabel: '1/2.8"',
  sensorWidthMm: 5.37,
  sensorHeightMm: 3.04,
  defaultReachM: 30,
};

export function CatalogManagerModal({
  isOpen,
  catalog,
  canManageCameras = false,
  onClose,
  onSaveItem,
  onDeleteItem,
  onImportCsv,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<CatalogFormValues>(DEFAULT_FORM_VALUES);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const startNew = () => {
    setEditingId(null);
    setFormValues({
      ...DEFAULT_FORM_VALUES,
      model: "NuevoModelo-IP",
      category: "turret",
      lensSpec: "2.8",
      defaultReachM: 28,
    });
    setStatusMsg(null);
  };

  const selectForEdit = (item: CameraCatalogItem) => {
    setEditingId(item.id);
    setFormValues({
      brand: item.brand,
      model: item.model,
      category: item.category,
      megapixels: item.megapixels,
      lensSpec: item.lensSpec,
      defaultFocalMm: item.defaultFocalMm,
      sensorFormatLabel: item.sensorFormatLabel,
      sensorWidthMm: item.sensorWidthMm,
      sensorHeightMm: item.sensorHeightMm,
      defaultReachM: item.defaultReachM,
    });
    setStatusMsg(null);
  };

  const handleSensorPresetChange = (label: string) => {
    const preset = SENSOR_PRESETS[label];
    setFormValues((prev) => ({
      ...prev,
      sensorFormatLabel: label,
      ...(preset && label !== "Personalizado"
        ? { sensorWidthMm: preset.w, sensorHeightMm: preset.h }
        : {}),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      await onSaveItem({ id: editingId ?? undefined, ...formValues });
      setStatusMsg(
        editingId
          ? "Modelo actualizado y sincronizado con las cámaras desplegadas en el plano."
          : "Nuevo modelo añadido al catálogo."
      );
      if (!editingId) startNew();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      await onImportCsv(text);
      setStatusMsg("Catálogo CSV importado y sincronizado correctamente.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs animate-fadeIn">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl">
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50/80">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Catálogo Técnico de Cámaras (Sincronizado en Tiempo Real)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Al editar el sensor (mm), la lente (mm) o los megapíxeles, las cámaras en el plano recalculan su FOV y DORI automáticamente.
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            icon={<X className="h-5 w-5" />}
          />
        </div>

        {/* Cuerpo desplazable */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 md:grid-cols-12">
          {/* Izquierda: Tabla del Catálogo */}
          <div className={`flex flex-col gap-3 ${canManageCameras ? "md:col-span-7" : "md:col-span-12"}`}>
            {canManageCameras ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={startNew}
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Nueva Cámara
                </Button>

                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-2xs transition">
                  <Upload className="h-3.5 w-3.5 text-sky-700" />
                  <span>Importar CSV</span>
                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                </label>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#005BAA]" />
                <span>
                  <strong>Modo solo lectura</strong> — Catálogo gestionado por administración.
                </span>
              </div>
            )}

            <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200 shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Marca / Modelo</th>
                    <th className="px-3 py-2.5">MP</th>
                    <th className="px-3 py-2.5">Lente (mm)</th>
                    <th className="px-3 py-2.5">Sensor (mm)</th>
                    {canManageCameras && <th className="px-3 py-2.5 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {catalog.map((item) => (
                    <tr
                      key={item.id}
                      onClick={canManageCameras ? () => selectForEdit(item) : undefined}
                      className={`transition ${
                        canManageCameras ? "cursor-pointer hover:bg-slate-50" : ""
                      } ${canManageCameras && editingId === item.id ? "bg-sky-50/80 font-medium" : ""}`}
                    >
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {item.brand} {item.model}
                      </td>
                      <td className="px-3 py-2 text-sky-700 font-bold">
                        {item.megapixels} MP
                      </td>
                      <td className="px-3 py-2 text-slate-600">{item.lensSpec} mm</td>
                      <td className="px-3 py-2 text-slate-500">
                        {item.sensorFormatLabel} ({item.sensorWidthMm}×{item.sensorHeightMm})
                      </td>
                      {canManageCameras && (
                        <td className="px-3 py-2 text-right">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              void onDeleteItem(item.id);
                            }}
                            icon={<Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" />}
                            title="Eliminar modelo"
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Derecha: Formulario de Edición Técnica */}
          {canManageCameras && (
            <CatalogEditorForm
              editingId={editingId}
              values={formValues}
              busy={busy}
              statusMsg={statusMsg}
              onChange={(patch) => setFormValues((prev) => ({ ...prev, ...patch }))}
              onSensorPresetChange={handleSensorPresetChange}
              onSubmit={handleSubmit}
            />
          )}
        </div>
      </div>
    </div>
  );
}
