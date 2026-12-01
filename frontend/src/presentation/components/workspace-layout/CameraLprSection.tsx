"use client";

/**
 * Capa de Presentación - Layout: CameraLprSection
 * Responsabilidad Única (SRP): Configurar el modo de validación LPR / ANPR de la
 * cámara seleccionada (estándar internacional o dimensiones personalizadas en mm)
 * y mostrar en vivo su ventana efectiva de lectura y alertas geométricas.
 */
import React, { useMemo } from "react";
import { AlertTriangle, CarFront, CheckCircle2 } from "lucide-react";
import {
  CameraCatalogItem,
  LprPlateStandardId,
  PlacedCamera,
} from "@/domain/types";
import {
  LPR_MIN_PX_APTO,
  LPR_PLATE_STANDARDS,
  calculateCameraLprZone,
} from "@/domain/optics/LprAnalysisEngine";
import { Input, Select } from "@/presentation/components/ui";

export interface CameraLprSectionProps {
  camera: PlacedCamera;
  catalog?: CameraCatalogItem[];
  onUpdateCamera: (patch: Partial<PlacedCamera>) => void;
}

const STANDARD_OPTIONS: Array<{ value: LprPlateStandardId; label: string }> = [
  { value: "colombia", label: LPR_PLATE_STANDARDS.colombia.label },
  { value: "mercosur", label: LPR_PLATE_STANDARDS.mercosur.label },
  { value: "north_america", label: LPR_PLATE_STANDARDS.north_america.label },
  { value: "europe", label: LPR_PLATE_STANDARDS.europe.label },
  { value: "custom", label: LPR_PLATE_STANDARDS.custom.label },
];

export const CameraLprSection: React.FC<CameraLprSectionProps> = ({
  camera,
  catalog,
  onUpdateCamera,
}) => {
  const isEnabled = Boolean(camera.lprEnabled);
  const standardId: LprPlateStandardId = camera.lprPlateStandard ?? "colombia";

  const zone = useMemo(
    () => (isEnabled ? calculateCameraLprZone(camera, catalog) : null),
    [isEnabled, camera, catalog]
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-2xs">
      <label className="flex cursor-pointer items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-slate-800 text-[11.5px]">
          <CarFront className="h-3.5 w-3.5 text-cyan-700" />
          <span>Validación LPR / Placas</span>
        </span>
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(e) =>
            onUpdateCamera({
              lprEnabled: e.target.checked,
              lprPlateStandard: camera.lprPlateStandard ?? "colombia",
              lprPlateHeightM: camera.lprPlateHeightM ?? 0.5,
            })
          }
          className="h-4 w-4 rounded accent-[#005BAA]"
        />
      </label>

      {isEnabled && zone && (
        <div className="mt-2.5 space-y-2 border-t border-slate-200 pt-2.5">
          <Select
            label="Estándar de Placa"
            selectSize="sm"
            value={standardId}
            onChange={(e) =>
              onUpdateCamera({
                lprPlateStandard: e.target.value as LprPlateStandardId,
              })
            }
            options={STANDARD_OPTIONS}
          />

          {standardId === "custom" ? (
            <div className="grid grid-cols-3 gap-1.5">
              <Input
                label="Ancho (mm)"
                inputSize="sm"
                type="number"
                min={80}
                max={1200}
                step={5}
                value={camera.lprCustomPlateWidthMm ?? 330}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val)) {
                    onUpdateCamera({ lprCustomPlateWidthMm: val });
                  }
                }}
              />
              <Input
                label="Alto (mm)"
                inputSize="sm"
                type="number"
                min={50}
                max={600}
                step={5}
                value={camera.lprCustomPlateHeightMm ?? 160}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val)) {
                    onUpdateCamera({ lprCustomPlateHeightMm: val });
                  }
                }}
              />
              <Input
                label="Altura (m)"
                inputSize="sm"
                type="number"
                min={0.15}
                max={2.5}
                step={0.05}
                value={camera.lprPlateHeightM ?? 0.5}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val)) {
                    onUpdateCamera({ lprPlateHeightM: val });
                  }
                }}
              />
            </div>
          ) : (
            <Input
              label="Altura montaje placa (m)"
              inputSize="sm"
              type="number"
              min={0.15}
              max={2.5}
              step={0.05}
              value={camera.lprPlateHeightM ?? 0.5}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (Number.isFinite(val)) {
                  onUpdateCamera({ lprPlateHeightM: val });
                }
              }}
            />
          )}

          {/* Tarjeta compacta de resultados LPR */}
          <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Ventana efectiva LPR:</span>
              {zone.hasValidWindow ? (
                <span className="inline-flex items-center gap-1 font-mono font-bold text-cyan-700">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  {zone.minDistM.toFixed(1)} m – {zone.maxDistM.toFixed(1)} m
                </span>
              ) : (
                <span className="font-mono font-bold text-rose-600">
                  Sin ventana válida
                </span>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-600">Resolución requerida:</span>
              <span className="font-mono font-semibold text-slate-900">
                ≥ {LPR_MIN_PX_APTO} px ({zone.requiredPpm} PPM)
              </span>
            </div>

            <div className="flex items-center justify-between text-[10.5px]">
              <span className="text-slate-500">Marginal (≥ 90 px):</span>
              <span className="font-mono text-slate-600">
                hasta {Math.min(zone.marginalMaxDistM, camera.maxReachM).toFixed(1)} m
              </span>
            </div>
          </div>

          {!zone.hasValidWindow && zone.warningMessage && (
            <div className="flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[10.5px] font-medium text-rose-700">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
              <span>{zone.warningMessage}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
