/**
 * Capa de Presentación - Layout: WallPropertiesSection
 * Responsabilidad Única (SRP): Inspeccionar y editar parámetros físicos y geométricos
 * de un muro lineal o volumen arquitectónico seleccionado (rect, cyl, poly).
 */
import React from "react";
import { Copy, Trash2 } from "lucide-react";
import { PlacedWall, WallShapeType, WallType } from "@/domain/types";
import {
  resolveWallShape,
  updateWallDimensions,
} from "@/domain/geometry/WallShapeGeometry";
import { Button, Input, Select } from "@/presentation/components/ui";

export interface WallPropertiesSectionProps {
  wall: PlacedWall;
  onUpdateWall: (patch: Partial<PlacedWall>) => void;
  onDuplicateWall?: () => void;
  onDeleteWall: () => void;
  onDeselect: () => void;
}

const SHAPE_TITLES: Record<WallShapeType, string> = {
  line: "Muro Arquitectónico",
  rect: "Volumen Rectangular / Caja",
  cyl: "Pilar / Columna Cilíndrica",
  poly: "Prisma Triangular / Poligonal",
};

export const WallPropertiesSection: React.FC<WallPropertiesSectionProps> = ({
  wall,
  onUpdateWall,
  onDuplicateWall,
  onDeleteWall,
  onDeselect,
}) => {
  const resolved = resolveWallShape(wall);

  const applyPatch = (
    patch: Parameters<typeof updateWallDimensions>[1]
  ) => {
    const updated = updateWallDimensions(wall, patch);
    onUpdateWall({
      wallType: updated.wallType,
      heightM: updated.heightM,
      thicknessM: updated.thicknessM,
      x1Meters: updated.x1Meters,
      y1Meters: updated.y1Meters,
      x2Meters: updated.x2Meters,
      y2Meters: updated.y2Meters,
      shape_type: updated.shape_type,
      geometry: updated.geometry,
    });
  };

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-800">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">
            Cerramiento ({resolved.shapeType.toUpperCase()})
          </span>
          <span className="font-bold text-slate-900 text-sm">
            {SHAPE_TITLES[resolved.shapeType]}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {onDuplicateWall && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={onDuplicateWall}
              icon={<Copy className="h-3.5 w-3.5" />}
              title="Duplicar elemento (Ctrl+C / Ctrl+V)"
            />
          )}
          <Button
            variant="danger-soft"
            size="icon-sm"
            onClick={onDeleteWall}
            icon={<Trash2 className="h-3.5 w-3.5" />}
            title="Eliminar elemento"
          />
        </div>
      </div>

      <Select
        label="Material Óptico"
        value={wall.wallType}
        onChange={(e) => applyPatch({ wallType: e.target.value as WallType })}
        options={[
          { value: "muro", label: "Muro Opaco (Genera ángulo ciego)" },
          { value: "vidrio", label: "División de Vidrio (Transparente)" },
        ]}
      />

      {/* Controles específicos según figura geométrica */}
      {resolved.shapeType === "line" && (
        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Grosor (m)"
            type="number"
            step="0.02"
            min={0.05}
            max={2.0}
            value={resolved.thicknessM}
            onChange={(e) =>
              applyPatch({
                thicknessM: Math.max(0.04, parseFloat(e.target.value) || 0.2),
              })
            }
          />
          <Input
            label="Altura (m)"
            type="number"
            step="0.1"
            min={0.3}
            max={15}
            value={resolved.heightM}
            onChange={(e) =>
              applyPatch({
                heightM: Math.max(0.3, parseFloat(e.target.value) || 3.0),
              })
            }
          />
        </div>
      )}

      {resolved.shapeType === "rect" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Ancho X (m)"
              type="number"
              step="0.1"
              min={0.1}
              max={60}
              value={Number(resolved.width.toFixed(2))}
              onChange={(e) =>
                applyPatch({
                  width: Math.max(0.1, parseFloat(e.target.value) || 1.0),
                })
              }
            />
            <Input
              label="Fondo Y (m)"
              type="number"
              step="0.1"
              min={0.1}
              max={60}
              value={Number(resolved.depth.toFixed(2))}
              onChange={(e) =>
                applyPatch({
                  depth: Math.max(0.1, parseFloat(e.target.value) || 1.0),
                })
              }
            />
          </div>
          <Input
            label="Altura Extrusión h (m)"
            type="number"
            step="0.1"
            min={0.3}
            max={15}
            value={resolved.heightM}
            onChange={(e) =>
              applyPatch({
                heightM: Math.max(0.3, parseFloat(e.target.value) || 3.0),
              })
            }
          />
        </>
      )}

      {resolved.shapeType === "cyl" && (
        <div className="grid grid-cols-2 gap-2">
          <Input
            label="Radio (m)"
            type="number"
            step="0.05"
            min={0.1}
            max={25}
            value={Number(resolved.radius.toFixed(2))}
            onChange={(e) =>
              applyPatch({
                radius: Math.max(0.1, parseFloat(e.target.value) || 0.5),
              })
            }
          />
          <Input
            label="Altura h (m)"
            type="number"
            step="0.1"
            min={0.3}
            max={15}
            value={resolved.heightM}
            onChange={(e) =>
              applyPatch({
                heightM: Math.max(0.3, parseFloat(e.target.value) || 3.0),
              })
            }
          />
        </div>
      )}

      {resolved.shapeType === "poly" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Ancho Base (m)"
              type="number"
              step="0.1"
              min={0.15}
              max={60}
              value={Number(resolved.width.toFixed(2))}
              onChange={(e) =>
                applyPatch({
                  width: Math.max(0.15, parseFloat(e.target.value) || 1.0),
                })
              }
            />
            <Input
              label="Fondo Base (m)"
              type="number"
              step="0.1"
              min={0.15}
              max={60}
              value={Number(resolved.depth.toFixed(2))}
              onChange={(e) =>
                applyPatch({
                  depth: Math.max(0.15, parseFloat(e.target.value) || 1.0),
                })
              }
            />
          </div>
          <Input
            label="Altura Extrusión h (m)"
            type="number"
            step="0.1"
            min={0.3}
            max={15}
            value={resolved.heightM}
            onChange={(e) =>
              applyPatch({
                heightM: Math.max(0.3, parseFloat(e.target.value) || 3.0),
              })
            }
          />
        </>
      )}

      {/* Telemetría geométrica en vivo */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-col gap-1.5 text-[11px] text-slate-600 shadow-2xs">
        {resolved.shapeType === "line" && (
          <div className="flex items-center justify-between">
            <span>Longitud de trazo:</span>
            <span className="font-bold font-mono text-slate-800">
              {resolved.length.toFixed(2)} m
            </span>
          </div>
        )}
        {resolved.shapeType === "rect" && (
          <div className="flex items-center justify-between">
            <span>Área de huella:</span>
            <span className="font-bold font-mono text-slate-800">
              {(resolved.width * resolved.depth).toFixed(2)} m²
            </span>
          </div>
        )}
        {resolved.shapeType === "cyl" && (
          <>
            <div className="flex items-center justify-between">
              <span>Diámetro:</span>
              <span className="font-bold font-mono text-slate-800">
                {(resolved.radius * 2).toFixed(2)} m
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Área circular:</span>
              <span className="font-bold font-mono text-slate-800">
                {(Math.PI * resolved.radius * resolved.radius).toFixed(2)} m²
              </span>
            </div>
          </>
        )}
        {resolved.shapeType === "poly" && (
          <div className="flex items-center justify-between">
            <span>Vértices activos:</span>
            <span className="font-bold font-mono text-slate-800">
              {resolved.points.length}
            </span>
          </div>
        )}

        <p className="text-[10.5px] text-slate-500 leading-snug border-t border-slate-200/80 pt-1.5">
          Arrastra el <strong>punto azul central</strong> o el área interna para trasladar completo (con <kbd className="px-1 py-0.2 bg-white border border-slate-300 rounded text-[10px]">Shift</kbd> bloqueas el eje). Los puntos amarillos ajustan esquinas, radio o vértices.
        </p>
      </div>

      <Button
        variant="secondary"
        fullWidth
        onClick={onDeselect}
        className="mt-1"
      >
        Deseleccionar
      </Button>
    </div>
  );
};
