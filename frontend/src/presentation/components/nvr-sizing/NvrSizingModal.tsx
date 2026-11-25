/**
 * Capa de Presentación - Dimensionamiento NVR/PoE: NvrSizingModal
 * Responsabilidad Única (SRP): Presentar la calculadora ejecutiva de ingeniería para
 * dimensionamiento de NVR, discos duros, ancho de banda y presupuesto PoE con recálculo
 * reactivo en tiempo real, tarjetas KPI y copia directa para cotización.
 */
import React, { useMemo, useState } from "react";
import {
  Activity,
  Camera,
  Check,
  Copy,
  HardDrive,
  RotateCcw,
  X,
  Zap,
} from "lucide-react";
import {
  CameraCatalogItem,
  NvrSizingConfig,
  PlacedCamera,
  SceneComplexityType,
  VideoCodecType,
} from "@/domain/types";
import {
  DEFAULT_NVR_SIZING_CONFIG,
  FPS_OPTIONS,
  RETENTION_DAY_PRESETS,
  SCENE_COMPLEXITY_LABELS_ES,
  calculateNvrSizing,
  formatNvrSizingClipboardSummary,
  normalizeNvrSizingConfig,
} from "@/domain/sizing/NvrSizingCalculator";
import { Button, Input, Select } from "@/presentation/components/ui";
import { NvrCameraTable } from "./NvrCameraTable";

export interface NvrSizingModalProps {
  isOpen: boolean;
  projectName: string;
  cameras: PlacedCamera[];
  catalog?: CameraCatalogItem[];
  config?: NvrSizingConfig;
  onChangeConfig: (nextConfig: NvrSizingConfig) => void;
  onClose: () => void;
}

export const NvrSizingModal: React.FC<NvrSizingModalProps> = ({
  isOpen,
  projectName,
  cameras,
  catalog,
  config: rawConfig,
  onChangeConfig,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const config = useMemo(() => normalizeNvrSizingConfig(rawConfig), [rawConfig]);

  const summary = useMemo(
    () => calculateNvrSizing(cameras, config, catalog),
    [cameras, config, catalog]
  );

  if (!isOpen) return null;

  const patchConfig = (patch: Partial<NvrSizingConfig>) => {
    onChangeConfig(normalizeNvrSizingConfig({ ...config, ...patch }));
  };

  const handlePowerOverride = (cameraId: string, watts: number | null) => {
    const nextOverrides = { ...(config.poeWattsOverrides ?? {}) };
    if (watts === null) {
      delete nextOverrides[cameraId];
    } else {
      nextOverrides[cameraId] = Number(watts.toFixed(1));
    }
    patchConfig({ poeWattsOverrides: nextOverrides });
  };

  const handleCopySummary = async () => {
    const text = formatNvrSizingClipboardSummary(projectName, summary);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Ignorar si el navegador restringe el portapapeles
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera Corporativa Fija (#005BAA) */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#004482] bg-[#005BAA] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
              <HardDrive className="h-4 w-4 text-sky-200" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight sm:text-base">
                Dimensionamiento de Almacenamiento (NVR), Red y Energía PoE
              </h2>
              <p className="text-[11px] text-sky-100">
                Proyecto: <strong className="font-semibold text-white">{projectName}</strong> · Se
                incluye automáticamente en el Informe Técnico PDF
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="inverse"
            size="icon-sm"
            onClick={onClose}
            aria-label="Cerrar modal de dimensionamiento NVR y PoE"
            icon={<X className="h-4 w-4" />}
          />
        </div>

        {/* Cuerpo Desplazable */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. Barra de Parámetros Globales */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Retención (días)
                  </span>
                  <div className="flex gap-1">
                    {RETENTION_DAY_PRESETS.map((preset) => (
                      <Button
                        key={preset}
                        type="button"
                        variant={config.retentionDays === preset ? "primary" : "outline"}
                        size="xs"
                        onClick={() => patchConfig({ retentionDays: preset })}
                        className="!px-1.5 !py-0.5 text-[10px]"
                      >
                        {preset}d
                      </Button>
                    ))}
                  </div>
                </div>
                <Input
                  type="number"
                  inputSize="sm"
                  min={1}
                  max={365}
                  value={config.retentionDays}
                  onChange={(e) =>
                    patchConfig({ retentionDays: parseInt(e.target.value, 10) || 1 })
                  }
                  className="font-mono"
                />
              </div>

              <Select
                label="Códec de Compresión"
                selectSize="sm"
                value={config.codec}
                onChange={(e) => patchConfig({ codec: e.target.value as VideoCodecType })}
                options={[
                  { value: "H.264", label: "H.264 (Estándar)" },
                  { value: "H.265", label: "H.265 / HEVC (-45%)" },
                  { value: "H.265+", label: "H.265+ Smart (-62%)" },
                ]}
              />

              <Select
                label="Cuadros / seg (FPS)"
                selectSize="sm"
                value={String(config.fps)}
                onChange={(e) => patchConfig({ fps: parseInt(e.target.value, 10) || 15 })}
                options={FPS_OPTIONS.map((f) => ({
                  value: String(f),
                  label: `${f} FPS`,
                }))}
              />

              <Input
                label="Grabación (horas/día)"
                type="number"
                inputSize="sm"
                min={1}
                max={24}
                value={config.hoursPerDay}
                onChange={(e) =>
                  patchConfig({ hoursPerDay: parseInt(e.target.value, 10) || 24 })
                }
                className="font-mono"
              />

              <Select
                label="Actividad de Escena"
                selectSize="sm"
                value={config.sceneComplexity}
                onChange={(e) =>
                  patchConfig({ sceneComplexity: e.target.value as SceneComplexityType })
                }
                options={(
                  Object.entries(SCENE_COMPLEXITY_LABELS_ES) as Array<
                    [SceneComplexityType, string]
                  >
                ).map(([value, label]) => ({ value, label }))}
              />
            </div>
          </div>

          {/* 2. Cuatro Tarjetas KPI Ejecutivas */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Ancho de Banda Total</span>
                <Activity className="h-4 w-4 text-[#005BAA]" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">
                {summary.totalBitrateMbps.toFixed(2)} <span className="text-xs">Mbps</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                NVR entrada mín.:{" "}
                <strong className="font-mono text-[#005BAA]">
                  ≥ {summary.recommendedNvrBandwidthMbps} Mbps
                </strong>{" "}
                (+20%)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Almacenamiento Total</span>
                <HardDrive className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">
                {summary.totalStorageTb.toFixed(2)} <span className="text-xs">TB</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                Sugerido:{" "}
                <strong className="font-mono text-emerald-700">
                  {summary.driveRecommendation.label}
                </strong>{" "}
                (+10% FS)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Presupuesto PoE</span>
                <Zap className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">
                {summary.totalPoeWatts.toFixed(1)} <span className="text-xs">W</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                Switch PoE:{" "}
                <strong className="font-mono text-amber-700">
                  ≥ {summary.recommendedPoeBudgetWatts} W
                </strong>{" "}
                · {summary.recommendedSwitchPorts} ptos
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Cámaras Activas</span>
                <Camera className="h-4 w-4 text-sky-600" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-bold text-slate-900">
                {summary.cameraCount}{" "}
                <span className="font-sans text-xs font-medium text-slate-500">equipos</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600">
                {config.retentionDays} días · {config.codec} · {config.hoursPerDay} h/día
              </p>
            </div>
          </div>

          {/* 3. Tabla de Desglose por Cámara */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                Desglose por Cámara en Escena ({summary.cameraCount})
              </h3>
              <span className="text-[11px] text-slate-500">
                Puedes ajustar manualmente los Watts PoE por cámara si empleas iluminadores externos
              </span>
            </div>
            <NvrCameraTable
              items={summary.cameras}
              onChangeCameraPowerWatts={handlePowerOverride}
            />
          </div>
        </div>

        {/* Pie Fijo de Acciones */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChangeConfig(DEFAULT_NVR_SIZING_CONFIG)}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Restablecer parámetros por defecto
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={copied ? "success" : "outline"}
              size="sm"
              onClick={handleCopySummary}
              icon={
                copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />
              }
            >
              {copied ? "¡Resumen copiado!" : "Copiar Resumen"}
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={onClose}>
              Listo
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
