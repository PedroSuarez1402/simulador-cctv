/**
 * Capa de Presentación - Layout: CameraPropertiesSection
 * Responsabilidad Única (SRP): Inspeccionar y editar los parámetros ópticos,
 * mecánicos y de montaje de una cámara CCTV seleccionada, mostrando sus métricas
 * DORI bajo la norma IEC/EN 62676-4.
 */
import React from "react";
import { Copy, Trash2 } from "lucide-react";
import { CameraAnalysisResult, PlacedCamera } from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { Button, Input } from "@/presentation/components/ui";

export interface CameraPropertiesSectionProps {
  camera: PlacedCamera;
  cameraAnalysis: CameraAnalysisResult | null;
  onUpdateCamera: (patch: Partial<PlacedCamera>) => void;
  onDuplicateCamera: () => void;
  onDeleteCamera: () => void;
}

export const CameraPropertiesSection: React.FC<CameraPropertiesSectionProps> = ({
  camera,
  cameraAnalysis,
  onUpdateCamera,
  onDuplicateCamera,
  onDeleteCamera,
}) => {
  const camLens = parseLensSpec(camera.lensSpec);

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-800">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 block">
            Inspección
          </span>
          <span className="font-bold text-slate-900 text-sm">Cámara Seleccionada</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon-sm"
            onClick={onDuplicateCamera}
            icon={<Copy className="h-3.5 w-3.5 text-slate-600" />}
            title="Duplicar cámara (Prototype)"
          />
          <Button
            variant="danger-soft"
            size="icon-sm"
            onClick={onDeleteCamera}
            icon={<Trash2 className="h-3.5 w-3.5" />}
            title="Eliminar cámara"
          />
        </div>
      </div>

      <Input
        label="Etiqueta / Identificador"
        value={camera.name}
        onChange={(e) => onUpdateCamera({ name: e.target.value })}
        className="font-medium"
      />

      {/* Control dinámico de lente */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-2xs">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-slate-600 font-semibold text-[11px]">Distancia Focal (mm)</span>
          <span className="font-bold font-mono text-[#005BAA]">
            {camera.focalLengthMm.toFixed(1)} mm
          </span>
        </div>
        {camLens.kind === "varifocal" ? (
          <input
            type="range"
            min={camLens.minMm}
            max={camLens.maxMm}
            step={0.1}
            value={camera.focalLengthMm}
            onChange={(e) => onUpdateCamera({ focalLengthMm: parseFloat(e.target.value) })}
            className="w-full accent-[#005BAA]"
          />
        ) : camLens.kind === "multifocal" ? (
          <div className="flex flex-wrap gap-1">
            {camLens.optionsMm.map((opt) => (
              <Button
                key={opt}
                variant={Math.abs(camera.focalLengthMm - opt) < 0.05 ? "primary" : "outline"}
                size="xs"
                onClick={() => onUpdateCamera({ focalLengthMm: opt })}
              >
                {opt} mm
              </Button>
            ))}
          </div>
        ) : (
          <Input
            type="number"
            step="0.1"
            value={camera.focalLengthMm}
            onChange={(e) =>
              onUpdateCamera({ focalLengthMm: parseFloat(e.target.value) || 2.8 })
            }
          />
        )}
      </div>

      {/* Parámetros mecánicos y de sensor */}
      <div className="grid grid-cols-2 gap-2">
        <Input
          label="Altura Montaje (m)"
          type="number"
          step="0.1"
          min={0.5}
          max={30}
          value={camera.mountHeightM}
          onChange={(e) =>
            onUpdateCamera({ mountHeightM: parseFloat(e.target.value) || 3 })
          }
        />
        <Input
          label="Inclinación Tilt (°)"
          type="number"
          step="1"
          min={0}
          max={89}
          value={camera.tiltDeg}
          onChange={(e) => onUpdateCamera({ tiltDeg: parseFloat(e.target.value) || 0 })}
        />
        <Input
          label="Orientación Pan (°)"
          type="number"
          step="1"
          value={camera.panDeg}
          onChange={(e) => onUpdateCamera({ panDeg: parseFloat(e.target.value) || 0 })}
        />
        <Input
          label="Alcance Máx (m)"
          type="number"
          step="1"
          min={4}
          max={150}
          value={camera.maxReachM}
          onChange={(e) =>
            onUpdateCamera({ maxReachM: parseFloat(e.target.value) || 20 })
          }
        />
        <Input
          label="Megapíxeles (MP)"
          type="number"
          step="0.5"
          min={0.5}
          max={64}
          value={camera.megapixels}
          onChange={(e) =>
            onUpdateCamera({ megapixels: parseFloat(e.target.value) || 4 })
          }
        />
        <Input
          label="Sensor Ancho (mm)"
          type="number"
          step="0.05"
          min={1.2}
          max={36}
          value={camera.sensorWidthMm}
          onChange={(e) =>
            onUpdateCamera({ sensorWidthMm: parseFloat(e.target.value) || 5.37 })
          }
        />
      </div>

      {/* Tarjeta de métricas ópticas y DORI */}
      {cameraAnalysis && (
        <div className="mt-1 rounded-xl border border-slate-200 bg-white p-3 text-[11px] shadow-2xs">
          <div className="mb-2 font-bold text-slate-900 border-b border-slate-100 pb-1.5">
            Resultados Ópticos &amp; DORI (IEC 62676-4)
          </div>
          <div className="grid grid-cols-2 gap-y-1.5 text-slate-600">
            {cameraAnalysis.horizontalPixels && cameraAnalysis.verticalPixels && (
              <>
                <span>Resolución Nativa:</span>
                <span className="text-right font-mono font-semibold text-slate-900">
                  {cameraAnalysis.horizontalPixels}×{cameraAnalysis.verticalPixels} px
                </span>
              </>
            )}
            <span>HFOV / VFOV:</span>
            <span className="text-right font-mono font-semibold text-slate-900">
              {cameraAnalysis.hfovDeg}° / {cameraAnalysis.vfovDeg}°
            </span>
            {cameraAnalysis.theoreticalHfovDeg &&
              Math.abs(cameraAnalysis.theoreticalHfovDeg - cameraAnalysis.hfovDeg) >= 0.5 && (
                <>
                  <span>FOV Teórico Sensor:</span>
                  <span className="text-right font-mono text-slate-500">
                    {cameraAnalysis.theoreticalHfovDeg}° / {cameraAnalysis.theoreticalVfovDeg}°
                  </span>
                </>
              )}
            <span>Punto Ciego Basal:</span>
            <span className="text-right font-mono font-bold text-rose-600">
              {cameraAnalysis.deadZoneM} m
            </span>
            <span>Sombra Obstáculos:</span>
            <span className="text-right font-mono font-bold text-amber-600">
              {(cameraAnalysis.occludedAreaRatio * 100).toFixed(1)}%
            </span>
            {camera.irRangeM && (
              <>
                <span>Alcance IR Nocturno:</span>
                <span
                  className={`text-right font-mono font-bold ${
                    cameraAnalysis.irExceeded ? "text-amber-600" : "text-emerald-600"
                  }`}
                >
                  {camera.irRangeM} m {cameraAnalysis.irExceeded ? "(Cono > IR)" : "(OK)"}
                </span>
              </>
            )}
          </div>
          <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2">
            {cameraAnalysis.doriBands.map((b) => (
              <div key={b.level} className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: b.colorHex }}
                  />
                  <span className="font-medium text-slate-700">{b.labelEs}</span>
                </span>
                <span className="font-mono font-semibold text-slate-800">
                  {b.startM}–{b.endM} m
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
