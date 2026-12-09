"use client";

/**
 * Capa de Presentación - Layout: SavedProjectRowCard
 * Responsabilidad Única (SRP): Renderizar la tarjeta individual de un proyecto guardado
 * con su versión actual (`vN`), métricas de elementos y acciones (Abrir, Duplicar, Eliminar).
 */
import React from "react";
import { Box, CalendarClock, Camera, Copy, FolderOpen, Layers, Trash2 } from "lucide-react";
import { SavedProjectSummary } from "@/domain/types";
import { Button } from "@/presentation/components/ui";

export interface SavedProjectRowCardProps {
  project: SavedProjectSummary;
  isActive: boolean;
  isBusy: boolean;
  isConfirmingDelete: boolean;
  isOpeningThis: boolean;
  isDuplicatingThis: boolean;
  isDeletingThis: boolean;
  onOpen: (projectId: string) => void;
  onDuplicate: (project: SavedProjectSummary) => void;
  onRequestDelete: (projectId: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (projectId: string) => void;
}

function formatDateTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return new Intl.DateTimeFormat("es-CO", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return isoString;
  }
}

export const SavedProjectRowCard: React.FC<SavedProjectRowCardProps> = ({
  project,
  isActive,
  isBusy,
  isConfirmingDelete,
  isOpeningThis,
  isDuplicatingThis,
  isDeletingThis,
  onOpen,
  onDuplicate,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) => {
  const versionNumber = Number(project.version ?? 1);

  return (
    <div
      className={`rounded-xl border p-3.5 transition ${
        isActive
          ? "border-[#005BAA]/40 bg-sky-50/40"
          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 truncate">{project.name}</h3>
            <span
              className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600"
              title={`Versión actual en la nube: v${versionNumber}`}
            >
              v{versionNumber}
            </span>
            {isActive && (
              <span className="rounded-full bg-sky-100 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-[#005BAA]">
                Proyecto activo
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1 font-mono">
              <CalendarClock className="h-3 w-3 text-slate-400" />
              {formatDateTime(project.updatedAt)}
            </span>
            {project.floorPlanName && (
              <span className="truncate max-w-[240px]" title={project.floorPlanName}>
                Plano:{" "}
                <strong className="font-medium text-slate-700">{project.floorPlanName}</strong>
              </span>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-600">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
              <Camera className="h-3 w-3 text-[#005BAA]" />
              {project.cameraCount} cámara{project.cameraCount === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
              <Layers className="h-3 w-3 text-amber-600" />
              {project.wallCount} muro{project.wallCount === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
              <Box className="h-3 w-3 text-emerald-600" />
              {project.objectCount} obj. 3D
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-center">
          {isConfirmingDelete ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={isDeletingThis}
                onClick={onCancelDelete}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="xs"
                isLoading={isDeletingThis}
                onClick={() => onConfirmDelete(project.id)}
                icon={<Trash2 className="h-3.5 w-3.5" />}
              >
                {isDeletingThis ? "Eliminando..." : "Confirmar"}
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={isBusy}
                onClick={() => onRequestDelete(project.id)}
                icon={<Trash2 className="h-4 w-4 text-rose-600" />}
                title="Eliminar proyecto del servidor"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy && !isDuplicatingThis}
                isLoading={isDuplicatingThis}
                onClick={() => onDuplicate(project)}
                icon={<Copy className="h-3.5 w-3.5" />}
                title="Crear una variante duplicada en la nube"
              >
                {isDuplicatingThis ? "Duplicando..." : "Duplicar"}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isBusy && !isOpeningThis}
                isLoading={isOpeningThis}
                onClick={() => onOpen(project.id)}
                icon={<FolderOpen className="h-3.5 w-3.5" />}
              >
                {isOpeningThis ? "Abriendo..." : "Abrir"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
