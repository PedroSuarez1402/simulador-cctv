"use client";

/**
 * Capa de Presentación: Modal de Gestión del Catálogo de Cámaras.
 * Permite listar, agregar, editar, eliminar modelos de cámara e importar especificaciones desde CSV.
 */
import React, { useState } from "react";
import { X, Plus, Trash2, Upload, Save } from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";
import { Button, Input, Select } from "@/presentation/components/ui";

interface Props {
  isOpen: boolean;
  catalog: CameraCatalogItem[];
  onClose: () => void;
  onSaveItem: (
    item: Omit<CameraCatalogItem, "id"> & { id?: string }
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onImportCsv: (csvText: string) => Promise<void>;
}

const SENSOR_PRESETS: Record<string, { w: number; h: number }> = {
  '1/3"': { w: 4.8, h: 3.6 },
  '1/2.8"': { w: 5.37, h: 3.04 },
  '1/2.7"': { w: 5.37, h: 3.02 },
  '1/1.8"': { w: 7.18, h: 4.04 },
  '1/1.2"': { w: 10.67, h: 6.0 },
  Personalizado: { w: 5.37, h: 3.04 },
};

export function CatalogManagerModal({
  isOpen,
  catalog,
  onClose,
  onSaveItem,
  onDeleteItem,
  onImportCsv,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [brand, setBrand] = useState("OptiSec");
  const [model, setModel] = useState("ProCam-400");
  const [category, setCategory] = useState<CameraCatalogItem["category"]>("dome");
  const [megapixels, setMegapixels] = useState(4);
  const [lensSpec, setLensSpec] = useState("2.8-12");
  const [defaultFocalMm, setDefaultFocalMm] = useState(2.8);
  const [sensorFormatLabel, setSensorFormatLabel] = useState('1/2.8"');
  const [sensorWidthMm, setSensorWidthMm] = useState(5.37);
  const [sensorHeightMm, setSensorHeightMm] = useState(3.04);
  const [defaultReachM, setDefaultReachM] = useState(30);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const startNew = () => {
    setEditingId(null);
    setBrand("OptiSec");
    setModel("NuevoModelo-IP");
    setCategory("turret");
    setMegapixels(4);
    setLensSpec("2.8");
    setDefaultFocalMm(2.8);
    setSensorFormatLabel('1/2.8"');
    setSensorWidthMm(5.37);
    setSensorHeightMm(3.04);
    setDefaultReachM(28);
    setStatusMsg(null);
  };

  const selectForEdit = (item: CameraCatalogItem) => {
    setEditingId(item.id);
    setBrand(item.brand);
    setModel(item.model);
    setCategory(item.category);
    setMegapixels(item.megapixels);
    setLensSpec(item.lensSpec);
    setDefaultFocalMm(item.defaultFocalMm);
    setSensorFormatLabel(item.sensorFormatLabel);
    setSensorWidthMm(item.sensorWidthMm);
    setSensorHeightMm(item.sensorHeightMm);
    setDefaultReachM(item.defaultReachM);
    setStatusMsg(null);
  };

  const handleSensorPresetChange = (label: string) => {
    setSensorFormatLabel(label);
    const preset = SENSOR_PRESETS[label];
    if (preset && label !== "Personalizado") {
      setSensorWidthMm(preset.w);
      setSensorHeightMm(preset.h);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      await onSaveItem({
        id: editingId ?? undefined,
        brand,
        model,
        category,
        megapixels,
        lensSpec,
        defaultFocalMm,
        sensorFormatLabel,
        sensorWidthMm,
        sensorHeightMm,
        defaultReachM,
      });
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
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50/80">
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

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 md:grid-cols-12">
          {/* Left: Catalog Table */}
          <div className="flex flex-col gap-3 md:col-span-7">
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

            <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200 shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Marca / Modelo</th>
                    <th className="px-3 py-2.5">MP</th>
                    <th className="px-3 py-2.5">Lente (mm)</th>
                    <th className="px-3 py-2.5">Sensor (mm)</th>
                    <th className="px-3 py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {catalog.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => selectForEdit(item)}
                      className={`cursor-pointer transition hover:bg-slate-50 ${
                        editingId === item.id ? "bg-sky-50/80 font-medium" : ""
                      }`}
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Specification Editor Form */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-5 shadow-2xs md:col-span-5"
          >
            <h3 className="text-sm font-bold text-slate-900">
              {editingId ? "Editar Especificación Técnica" : "Crear Nuevo Modelo en Catálogo"}
            </h3>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <Input
                label="Fabricante / Línea"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />

              <Input
                label="Modelo"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />

              <Select
                label="Formato Carcasa"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as CameraCatalogItem["category"])
                }
                options={[
                  { value: "dome", label: "Domo" },
                  { value: "turret", label: "Turret" },
                  { value: "bullet", label: "Bullet" },
                  { value: "ptz", label: "PTZ" },
                  { value: "box", label: "Box" },
                ]}
              />

              <Input
                label="Resolución (Megapíxeles)"
                type="number"
                step="0.5"
                min={0.5}
                max={64}
                required
                value={megapixels}
                onChange={(e) => setMegapixels(parseFloat(e.target.value) || 2)}
              />

              <Input
                label="Lente mm (ej. 2.8 o 2.8-12)"
                required
                value={lensSpec}
                onChange={(e) => setLensSpec(e.target.value)}
              />

              <Input
                label="Focal Inicial (mm)"
                type="number"
                step="0.1"
                min={0.8}
                max={250}
                required
                value={defaultFocalMm}
                onChange={(e) => setDefaultFocalMm(parseFloat(e.target.value) || 2.8)}
              />

              <Select
                label="Formato Sensor"
                value={sensorFormatLabel}
                onChange={(e) => handleSensorPresetChange(e.target.value)}
                options={Object.keys(SENSOR_PRESETS).map((k) => ({
                  value: k,
                  label: k,
                }))}
              />

              <Input
                label="Alcance Base (m)"
                type="number"
                step="1"
                min={4}
                max={250}
                required
                value={defaultReachM}
                onChange={(e) => setDefaultReachM(parseFloat(e.target.value) || 25)}
              />

              <Input
                label="Ancho Sensor (mm)"
                type="number"
                step="0.01"
                min={1.2}
                max={36}
                required
                value={sensorWidthMm}
                onChange={(e) => setSensorWidthMm(parseFloat(e.target.value) || 5.37)}
              />

              <Input
                label="Alto Sensor (mm)"
                type="number"
                step="0.01"
                min={0.9}
                max={24}
                required
                value={sensorHeightMm}
                onChange={(e) => setSensorHeightMm(parseFloat(e.target.value) || 3.04)}
              />
            </div>

            {statusMsg && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800 font-medium">
                {statusMsg}
              </div>
            )}

            <Button
              type="submit"
              variant="success"
              size="md"
              isLoading={busy}
              icon={<Save className="h-4 w-4" />}
              className="mt-auto"
            >
              {editingId ? "Guardar y Sincronizar" : "Agregar al Catálogo"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
