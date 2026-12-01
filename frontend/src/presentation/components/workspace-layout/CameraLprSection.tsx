"use client";

/**
 * Capa de Presentación - Layout: CameraLprSection
 * Responsabilidad Única (SRP): Configurar el modo de validación LPR / ANPR de la
 * cámara seleccionada (estándar internacional, dimensiones en mm, escenario de velocidad
 * y condición de iluminación) y delegar la tarjeta de diagnóstico al subcomponente SRP.
 */
import React, { useMemo } from "react";
import { CarFront } from "lucide-react";
import {
  CameraCatalogItem,
  LprLightingCondition,
  LprPlateStandardId,
  LprSpeedScenarioId,
  PlacedCamera,
} from "@/domain/types";
import {
  LPR_PLATE_STANDARDS,
  LPR_SPEED_SCENARIOS,
  calculateCameraLprZone,
} from "@/domain/optics/LprAnalysisEngine";
import { Input, Select } from "@/presentation/components/ui";
import { CameraLprDiagnosticsCard } from "./CameraLprDiagnosticsCard";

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

const SPEED_SCENARIO_OPTIONS: Array<{ value: LprSpeedScenarioId; label: string }> = [
  { value: "access_gate", label: LPR_SPEED_SCENARIOS.access_gate.label },
  { value: "urban_lane", label: LPR_SPEED_SCENARIOS.urban_lane.label },
  { value: "highway_toll", label: LPR_SPEED_SCENARIOS.highway_toll.label },
];

const LIGHTING_OPTIONS: Array<{ value: LprLightingCondition; label: string }> = [
  { value: "day_night", label: "Día y Noche" },
  { value: "day_only", label: "Solo Día" },
];

export const CameraLprSection: React.FC<CameraLprSectionProps> = ({
  camera,
  catalog,
  onUpdateCamera,
}) => {
  const isEnabled = Boolean(camera.lprEnabled);
  const standardId: LprPlateStandardId = camera.lprPlateStandard ?? "colombia";
  const speedScenarioId: LprSpeedScenarioId = camera.lprSpeedScenario ?? "access_gate";
  const lightingCondition: LprLightingCondition =
    camera.lprLightingCondition === "day_only" ? "day_only" : "day_night";
  const designSpeedKmh =
    camera.lprDesignSpeedKmh ?? LPR_SPEED_SCENARIOS[speedScenarioId].defaultSpeedKmh;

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
          onChange={(e) => {
            const nextScenario = camera.lprSpeedScenario ?? "access_gate";
            onUpdateCamera({
              lprEnabled: e.target.checked,
              lprPlateStandard: camera.lprPlateStandard ?? "colombia",
              lprPlateHeightM: camera.lprPlateHeightM ?? 0.5,
              lprSpeedScenario: nextScenario,
              lprDesignSpeedKmh:
                camera.lprDesignSpeedKmh ??
                LPR_SPEED_SCENARIOS[nextScenario].defaultSpeedKmh,
              lprLightingCondition: camera.lprLightingCondition ?? "day_night",
            });
          }}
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

          <Select
            label="Escenario de Velocidad"
            selectSize="sm"
            value={speedScenarioId}
            onChange={(e) => {
              const nextId = e.target.value as LprSpeedScenarioId;
              onUpdateCamera({
                lprSpeedScenario: nextId,
                lprDesignSpeedKmh: LPR_SPEED_SCENARIOS[nextId].defaultSpeedKmh,
              });
            }}
            options={SPEED_SCENARIO_OPTIONS}
          />

          <div className="grid grid-cols-2 gap-1.5">
            <Input
              label="Velocidad (km/h)"
              inputSize="sm"
              type="number"
              min={5}
              max={220}
              step={5}
              value={designSpeedKmh}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                if (Number.isFinite(val)) {
                  onUpdateCamera({ lprDesignSpeedKmh: val });
                }
              }}
            />
            <Select
              label="Condición"
              selectSize="sm"
              value={lightingCondition}
              onChange={(e) =>
                onUpdateCamera({
                  lprLightingCondition: e.target.value as LprLightingCondition,
                })
              }
              options={LIGHTING_OPTIONS}
            />
          </div>

          <CameraLprDiagnosticsCard zone={zone} maxReachM={camera.maxReachM} />
        </div>
      )}
    </div>
  );
};
