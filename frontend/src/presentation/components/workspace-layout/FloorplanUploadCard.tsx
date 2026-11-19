/**
 * Capa de Presentación - Layout: FloorplanUploadCard
 * Responsabilidad Única (SRP): Tarjeta lateral para cargar, reemplazar o remover
 * el plano arquitectónico de fondo (PDF, PNG, JPG, WEBP) mostrando sus dimensiones en píxeles.
 */
import React from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/presentation/components/ui";

export interface FloorplanUploadCardProps {
  hasFloorplan: boolean;
  floorplanDimensions?: { width: number; height: number } | null;
  onImportFloorplan: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFloorplan?: () => void;
}

export const FloorplanUploadCard: React.FC<FloorplanUploadCardProps> = ({
  hasFloorplan,
  floorplanDimensions,
  onImportFloorplan,
  onRemoveFloorplan,
}) => {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <FileUp className="h-3.5 w-3.5 text-amber-600" />
          <span>Plano Arquitectónico</span>
        </span>
        <span className="text-[10px] rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 font-mono">
          PDF / JPG / PNG
        </span>
      </div>

      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-2 text-xs font-semibold text-slate-700 hover:border-[#005BAA] hover:bg-sky-50/40 hover:text-[#005BAA] transition group">
        <FileUp className="h-4 w-4 text-sky-700 group-hover:scale-110 transition" />
        <span>{hasFloorplan ? "Cambiar Plano" : "Cargar Plano (PDF o Imagen)"}</span>
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,image/*"
          onChange={onImportFloorplan}
          className="hidden"
        />
      </label>

      {hasFloorplan && (
        <div className="mt-2 flex items-center justify-between text-[10.5px] text-slate-500 pt-1.5 border-t border-slate-100">
          <span className="truncate font-mono">
            {floorplanDimensions
              ? `${floorplanDimensions.width}×${floorplanDimensions.height} px`
              : "Plano cargado"}
          </span>
          {onRemoveFloorplan && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={onRemoveFloorplan}
              className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-1.5 py-0.5 font-semibold shrink-0"
            >
              Remover
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
