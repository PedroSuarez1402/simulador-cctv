/**
 * Capa de Presentación - Dimensionamiento NVR/PoE: NvrCameraTable
 * Responsabilidad Única (SRP): Renderizar la tabla compacta de desglose técnico por cámara
 * (Etiqueta, Marca/Modelo, Resolución/MP, Bitrate Mbps, Almacenamiento GB y Consumo PoE W
 * editable en línea con opción de restaurar al valor automático del catálogo).
 */
import React from "react";
import { RotateCcw } from "lucide-react";
import { CameraSizingBreakdown } from "@/domain/sizing/NvrSizingCalculator";
import { Button, Input } from "@/presentation/components/ui";

export interface NvrCameraTableProps {
  items: CameraSizingBreakdown[];
  onChangeCameraPowerWatts: (cameraId: string, watts: number | null) => void;
}

export const NvrCameraTable: React.FC<NvrCameraTableProps> = ({
  items,
  onChangeCameraPowerWatts,
}) => {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
        No hay cámaras ubicadas en el plano actual. Arrastra cámaras desde la librería para calcular
        automáticamente ancho de banda, almacenamiento NVR y presupuesto PoE.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
            <th className="px-3 py-2.5">Cámara</th>
            <th className="px-3 py-2.5">Marca / Modelo</th>
            <th className="px-3 py-2.5">Resolución / MP</th>
            <th className="px-3 py-2.5 text-right">Bitrate</th>
            <th className="px-3 py-2.5 text-right">Almacenamiento</th>
            <th className="w-40 px-3 py-2.5 text-right">Consumo PoE (W)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-800">
          {items.map((item) => (
            <tr key={item.cameraId} className="hover:bg-slate-50/80 transition-colors">
              <td className="px-3 py-2 whitespace-nowrap">
                <div className="font-bold text-[#005BAA]">{item.cameraName}</div>
                <div className="text-[10px] font-medium text-slate-500">{item.categoryLabel}</div>
              </td>
              <td className="px-3 py-2 max-w-[240px]">
                <div className="truncate font-semibold text-slate-800" title={item.displayName}>
                  {item.displayName}
                </div>
                {item.powerSpecRaw && (
                  <div
                    className="truncate text-[10px] text-slate-500"
                    title={`Especificación catálogo: ${item.powerSpecRaw}`}
                  >
                    Spec: {item.powerSpecRaw}
                  </div>
                )}
              </td>
              <td className="px-3 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                {item.resolutionLabel}
              </td>
              <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                {item.bitrateMbps.toFixed(2)} Mbps
              </td>
              <td className="px-3 py-2 text-right font-mono text-slate-700 whitespace-nowrap">
                <span className="font-semibold text-slate-900">{item.storageGb.toFixed(1)} GB</span>
                <span className="ml-1 text-[10px] text-slate-500">
                  ({item.storageTb.toFixed(2)} TB)
                </span>
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center justify-end gap-1">
                  <div className="w-20">
                    <Input
                      type="number"
                      inputSize="sm"
                      min={0.5}
                      max={150}
                      step={0.5}
                      value={item.effectivePowerWatts}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (Number.isFinite(val) && val > 0) {
                          onChangeCameraPowerWatts(item.cameraId, val);
                        }
                      }}
                      className="text-right font-mono"
                      aria-label={`Consumo PoE en Watts para ${item.cameraName}`}
                    />
                  </div>
                  {item.isPowerOverridden && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onChangeCameraPowerWatts(item.cameraId, null)}
                      title={`Restaurar consumo automático (${item.defaultPowerWatts} W)`}
                      icon={<RotateCcw className="h-3 w-3 text-amber-600" />}
                    />
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
