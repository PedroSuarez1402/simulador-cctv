"use client";

/**
 * Capa de Presentación: Modal de Gestión del Catálogo de Cámaras.
 * Permite listar, agregar, editar, eliminar modelos de cámara e importar especificaciones desde CSV.
 */
import React, { useState } from "react";
import { X, Plus, Trash2, Upload, Save } from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-white">
              Catálogo Técnico de Cámaras (Sincronizado en Tiempo Real)
            </h2>
            <p className="text-xs text-slate-400">
              Al editar el tamaño del sensor (mm), la lente (mm) o los megapíxeles, todas las cámaras asociadas en el plano recalculan su FOV y DORI automáticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-12">
          {/* Left: Catalog Table */}
          <div className="flex flex-col gap-3 md:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={startNew}
                className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Plus className="h-3.5 w-3.5" /> Nueva Cámara
              </button>

              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
                <Upload className="h-3.5 w-3.5 text-sky-400" />
                Importar CSV (Marca,Modelo,MP,Lente,Sensor,Alcance)
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleCsvUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-950 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Marca / Modelo</th>
                    <th className="px-3 py-2">MP</th>
                    <th className="px-3 py-2">Lente (mm)</th>
                    <th className="px-3 py-2">Sensor (mm)</th>
                    <th className="px-3 py-2 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                  {catalog.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => selectForEdit(item)}
                      className={`cursor-pointer transition hover:bg-slate-800/80 ${
                        editingId === item.id ? "bg-sky-950/50" : ""
                      }`}
                    >
                      <td className="px-3 py-2 font-medium text-white">
                        {item.brand} {item.model}
                      </td>
                      <td className="px-3 py-2 text-sky-400 font-semibold">
                        {item.megapixels} MP
                      </td>
                      <td className="px-3 py-2">{item.lensSpec} mm</td>
                      <td className="px-3 py-2 text-slate-300">
                        {item.sensorFormatLabel} ({item.sensorWidthMm}×{item.sensorHeightMm})
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            void onDeleteItem(item.id);
                          }}
                          className="rounded p-1 text-red-400 hover:bg-red-950/60"
                          title="Eliminar modelo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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
            className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-4 md:col-span-5"
          >
            <h3 className="text-sm font-semibold text-sky-400">
              {editingId ? "Editar Especificación Técnica" : "Crear Nuevo Modelo en Catálogo"}
            </h3>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Fabricante / Línea</span>
                <input
                  required
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Modelo</span>
                <input
                  required
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Formato Carcasa</span>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as CameraCatalogItem["category"])
                  }
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                >
                  <option value="dome">Domo</option>
                  <option value="turret">Turret</option>
                  <option value="bullet">Bullet</option>
                  <option value="ptz">PTZ</option>
                  <option value="box">Box</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Resolución (Megapíxeles)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={64}
                  required
                  value={megapixels}
                  onChange={(e) => setMegapixels(parseFloat(e.target.value) || 2)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Lente mm (ej. 2.8 o 2.8-12)</span>
                <input
                  required
                  value={lensSpec}
                  onChange={(e) => setLensSpec(e.target.value)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Focal Inicial (mm)</span>
                <input
                  type="number"
                  step="0.1"
                  min={0.8}
                  max={250}
                  required
                  value={defaultFocalMm}
                  onChange={(e) => setDefaultFocalMm(parseFloat(e.target.value) || 2.8)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Formato Sensor</span>
                <select
                  value={sensorFormatLabel}
                  onChange={(e) => handleSensorPresetChange(e.target.value)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                >
                  {Object.keys(SENSOR_PRESETS).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Alcance Base (m)</span>
                <input
                  type="number"
                  step="1"
                  min={4}
                  max={250}
                  required
                  value={defaultReachM}
                  onChange={(e) => setDefaultReachM(parseFloat(e.target.value) || 25)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Ancho Sensor (mm)</span>
                <input
                  type="number"
                  step="0.01"
                  min={1.2}
                  max={36}
                  required
                  value={sensorWidthMm}
                  onChange={(e) => setSensorWidthMm(parseFloat(e.target.value) || 5.37)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-slate-400">Alto Sensor (mm)</span>
                <input
                  type="number"
                  step="0.01"
                  min={0.9}
                  max={24}
                  required
                  value={sensorHeightMm}
                  onChange={(e) => setSensorHeightMm(parseFloat(e.target.value) || 3.04)}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>
            </div>

            {statusMsg && (
              <div className="rounded border border-sky-700/60 bg-sky-950/60 px-3 py-2 text-xs text-sky-200">
                {statusMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-auto flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {editingId ? "Guardar y Sincronizar con Modelo" : "Agregar al Catálogo"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
