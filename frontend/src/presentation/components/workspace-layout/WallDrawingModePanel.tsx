/**
 * Capa de Presentación - Layout: WallDrawingModePanel
 * Responsabilidad Única (SRP): Selector del Modo de Trazado geométrico cuando la herramienta
 * activa en el Toolbar es Muro Opaco o División de Vidrio.
 */
import React from "react";
import { Shapes } from "lucide-react";
import { WallShapeType } from "@/domain/types";
import { ActiveToolMode } from "@/presentation/hooks/useCanvasDraw";
import { Select } from "@/presentation/components/ui";

export interface WallDrawingModePanelProps {
  toolMode: ActiveToolMode;
  wallDrawShape: WallShapeType;
  onChangeWallDrawShape: (shape: WallShapeType) => void;
}

const SHAPE_HINTS: Record<WallShapeType, string> = {
  line: "Clic inicial y arrastra (o segundo clic) para trazar un tabique lineal. Ajuste ortogonal ±7.5° automático o con Shift.",
  rect: "Haz clic para fijar una esquina y arrastra hasta la esquina opuesta para crear una caja rectangular (Shift = cuadrado exacto).",
  cyl: "Haz clic para fijar el centro del pilar circular y arrastra hacia afuera para definir su radio.",
  poly: "Haz clic y arrastra el área delimitadora para extruir un prisma de base triangular (edita vértices luego en el plano).",
};

export const WallDrawingModePanel: React.FC<WallDrawingModePanelProps> = ({
  toolMode,
  wallDrawShape,
  onChangeWallDrawShape,
}) => {
  if (toolMode !== "draw_wall_muro" && toolMode !== "draw_wall_vidrio") {
    return null;
  }

  const isGlass = toolMode === "draw_wall_vidrio";

  return (
    <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2.5 shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
        <div className="flex items-center gap-1.5">
          <Shapes className="h-3.5 w-3.5 text-[#005BAA]" />
          <span className="font-bold text-slate-900 text-xs">
            Herramienta: {isGlass ? "Vidrio" : "Muro"}
          </span>
        </div>
        <span
          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
            isGlass
              ? "bg-sky-100 text-sky-800 border border-sky-200"
              : "bg-amber-100 text-amber-800 border border-amber-200"
          }`}
        >
          {isGlass ? "Translúcido" : "Opaco (Oclusor)"}
        </span>
      </div>

      <Select
        label="Modo de Trazado"
        value={wallDrawShape}
        onChange={(e) => onChangeWallDrawShape(e.target.value as WallShapeType)}
        options={[
          { value: "line", label: "Línea Simple" },
          { value: "rect", label: "Rectángulo / Cuadrado" },
          { value: "cyl", label: "Cilindro" },
          { value: "poly", label: "Triángulo / Prisma" },
        ]}
      />

      <p className="text-[11px] text-slate-600 leading-snug bg-white rounded-lg border border-slate-200/80 p-2">
        {SHAPE_HINTS[wallDrawShape]}
      </p>
    </div>
  );
};
