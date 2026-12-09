"use client";

/**
 * Capa de Presentación - Layout: SavedProjectsModal
 * Responsabilidad Única (SRP): Listar, buscar, abrir, duplicar y eliminar los proyectos CCTV
 * persistidos en MySQL pertenecientes exclusivamente al usuario autenticado.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, FolderOpen, RefreshCw, Search, X } from "lucide-react";
import { RemoteCctvProject, SavedProjectSummary } from "@/domain/types";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { Button, Input } from "@/presentation/components/ui";
import { SavedProjectRowCard } from "./SavedProjectRowCard";

export interface SavedProjectsModalProps {
  isOpen: boolean;
  activeProjectId?: string | null;
  onClose: () => void;
  onOpenProject: (projectId: string) => Promise<boolean>;
  onProjectDeleted?: (projectId: string) => void;
  onProjectDuplicated?: (duplicated: RemoteCctvProject) => void;
}

export const SavedProjectsModal: React.FC<SavedProjectsModalProps> = ({
  isOpen,
  activeProjectId,
  onClose,
  onOpenProject,
  onProjectDeleted,
  onProjectDuplicated,
}) => {
  const [projects, setProjects] = useState<SavedProjectSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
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
    setDuplicatingId(null);
    setDeletingId(null);
    void loadProjects();
  }, [isOpen, loadProjects]);

  useEffect(() => {
    if (!isOpen || openingId !== null || duplicatingId !== null || deletingId !== null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, openingId, duplicatingId, deletingId, onClose]);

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

  const handleDuplicateClick = async (project: SavedProjectSummary) => {
    setDuplicatingId(project.id);
    setConfirmDeleteId(null);
    setErrorMessage(null);
    try {
      const duplicated = await CctvApiFacade.duplicateProjectOnServer(project.id);
      await loadProjects();
      onProjectDuplicated?.(duplicated);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "No se pudo duplicar el proyecto."
      );
    } finally {
      setDuplicatingId(null);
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

  const isBusy = openingId !== null || duplicatingId !== null || deletingId !== null;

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

        {/* Barra de búsqueda */}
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
              {filteredProjects.map((project) => (
                <SavedProjectRowCard
                  key={project.id}
                  project={project}
                  isActive={project.id === activeProjectId}
                  isBusy={isBusy}
                  isConfirmingDelete={confirmDeleteId === project.id}
                  isOpeningThis={openingId === project.id}
                  isDuplicatingThis={duplicatingId === project.id}
                  isDeletingThis={deletingId === project.id}
                  onOpen={(id) => void handleOpenClick(id)}
                  onDuplicate={(proj) => void handleDuplicateClick(proj)}
                  onRequestDelete={setConfirmDeleteId}
                  onCancelDelete={() => setConfirmDeleteId(null)}
                  onConfirmDelete={(id) => void handleConfirmDelete(id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3 text-xs">
          <span className="text-[11px] text-slate-500">
            Puedes abrir o duplicar un proyecto para crear variantes independientes.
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
