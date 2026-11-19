"use client";

/**
 * Capa de Presentación - Layout: SavedProjectsModal
 * Responsabilidad Única (SRP): Listar, buscar, abrir y eliminar los proyectos CCTV
 * persistidos en MySQL pertenecientes exclusivamente al usuario autenticado.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Box,
  CalendarClock,
  Camera,
  FolderOpen,
  Layers,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { SavedProjectSummary } from "@/domain/types";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { Button, Input } from "@/presentation/components/ui";

export interface SavedProjectsModalProps {
  isOpen: boolean;
  activeProjectId?: string | null;
  onClose: () => void;
  onOpenProject: (projectId: string) => Promise<boolean>;
  onProjectDeleted?: (projectId: string) => void;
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

export const SavedProjectsModal: React.FC<SavedProjectsModalProps> = ({
  isOpen,
  activeProjectId,
  onClose,
  onOpenProject,
  onProjectDeleted,
}) => {
  const [projects, setProjects] = useState<SavedProjectSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const list = await CctvApiFacade.listSavedProjects();
      setProjects(list);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "No se pudo cargar la lista de proyectos."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery("");
    setConfirmDeleteId(null);
    setOpeningId(null);
    setDeletingId(null);
    void loadProjects();
  }, [isOpen, loadProjects]);

  useEffect(() => {
    if (!isOpen || openingId !== null || deletingId !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, openingId, deletingId, onClose]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.floorPlanName.toLowerCase().includes(q) ||
        p.organization.toLowerCase().includes(q)
    );
  }, [projects, searchQuery]);

  const handleOpenClick = async (projectId: string) => {
    setOpeningId(projectId);
    setErrorMessage(null);
    try {
      const loaded = await onOpenProject(projectId);
      if (loaded) {
        onClose();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "No se pudo abrir el proyecto seleccionado."
      );
    } finally {
      setOpeningId(null);
    }
  };

  const handleConfirmDelete = async (projectId: string) => {
    setDeletingId(projectId);
    setErrorMessage(null);
    try {
      await CctvApiFacade.deleteProjectFromServer(projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      setConfirmDeleteId(null);
      onProjectDeleted?.(projectId);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "No se pudo eliminar el proyecto."
      );
    } finally {
      setDeletingId(null);
    }
  };

  if (!isOpen) return null;

  const isBusy = openingId !== null || deletingId !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="saved-projects-modal-title"
        className="relative flex w-full max-w-2xl max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl text-slate-800"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-[#005BAA]">
              <FolderOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="saved-projects-modal-title"
                  className="text-base font-bold text-slate-900 leading-tight"
                >
                  Mis Proyectos Guardados
                </h2>
                {!isLoading && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-slate-600">
                    {projects.length}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Proyectos almacenados en MySQL asociados a tu cuenta corporativa.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isLoading || isBusy}
              onClick={() => void loadProjects()}
              icon={<RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />}
              title="Actualizar lista"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={isBusy}
              onClick={onClose}
              icon={<X className="h-4 w-4" />}
              title="Cerrar ventana"
            />
          </div>
        </div>

        {/* Barra de búsqueda fija cuando hay proyectos */}
        {projects.length > 0 && (
          <div className="shrink-0 border-b border-slate-100 bg-slate-50/70 px-6 py-2.5">
            <Input
              type="text"
              inputSize="sm"
              placeholder="Buscar por nombre de proyecto o plano..."
              leftIcon={<Search className="h-3.5 w-3.5 text-slate-400" />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-white"
            />
          </div>
        )}

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {errorMessage && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => void loadProjects()}
                className="shrink-0"
              >
                Reintentar
              </Button>
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
              <span className="h-7 w-7 rounded-full border-2 border-[#005BAA] border-t-transparent animate-spin" />
              <p className="text-xs font-medium text-slate-500">
                Consultando tus proyectos guardados en el servidor...
              </p>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 px-6 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-400 mb-3 shadow-2xs">
                <FolderOpen className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                {projects.length === 0
                  ? "Aún no tienes proyectos guardados"
                  : "No se encontraron coincidencias"}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 leading-relaxed">
                {projects.length === 0
                  ? 'Guarda tu diseño actual desde el menú "Archivos → Guardar Proyecto" para respaldarlo en MySQL y acceder a él en cualquier momento.'
                  : "Intenta con otro término de búsqueda para localizar tu proyecto."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredProjects.map((project) => {
                const isActive = project.id === activeProjectId;
                const isConfirmingDelete = confirmDeleteId === project.id;
                const isOpeningThis = openingId === project.id;
                const isDeletingThis = deletingId === project.id;

                return (
                  <div
                    key={project.id}
                    className={`rounded-xl border p-3.5 transition ${
                      isActive
                        ? "border-[#005BAA]/40 bg-sky-50/40"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {project.name}
                          </h3>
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
                              Plano: <strong className="font-medium text-slate-700">{project.floorPlanName}</strong>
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
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancelar
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              size="xs"
                              isLoading={isDeletingThis}
                              onClick={() => void handleConfirmDelete(project.id)}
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
                              onClick={() => setConfirmDeleteId(project.id)}
                              icon={<Trash2 className="h-4 w-4 text-rose-600" />}
                              title="Eliminar proyecto del servidor"
                            />
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={isBusy && !isOpeningThis}
                              isLoading={isOpeningThis}
                              onClick={() => void handleOpenClick(project.id)}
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
              })}
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs">
          <span className="text-[11px] text-slate-500">
            Al abrir un proyecto, los futuros guardados actualizarán ese mismo registro.
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={onClose}
          >
            Cerrar
          </Button>
        </div>
      </div>
    </div>
  );
};
