/**
 * Capa de Presentación - Layout: UnsavedChangesModal
 * Responsabilidad Única (SRP): Presentar un diálogo de confirmación ejecutivo cuando
 * existen cambios pendientes sin guardar en MySQL y el usuario intenta iniciar un nuevo
 * proyecto o cargar otro archivo, evitando la pérdida accidental de trabajo.
 */
import React, { useEffect } from "react";
import { AlertTriangle, Save, Trash2, X } from "lucide-react";
import { Button } from "@/presentation/components/ui";

export interface UnsavedChangesModalProps {
  isOpen: boolean;
  projectName?: string;
  actionDescription?: string;
  isSaving?: boolean;
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
  onCancel: () => void;
}

export const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  isOpen,
  projectName,
  actionDescription,
  isSaving = false,
  onSaveAndContinue,
  onDiscardAndContinue,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen || isSaving) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isSaving, onCancel]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-changes-title"
        className="relative flex w-full max-w-md max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl text-slate-800"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="unsaved-changes-title"
                className="text-sm font-bold text-slate-900 leading-tight"
              >
                Cambios sin guardar
              </h3>
              {projectName && (
                <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                  Proyecto actual: <strong className="text-slate-700">{projectName}</strong>
                </p>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={isSaving}
            onClick={onCancel}
            icon={<X className="h-4 w-4" />}
            title="Cancelar"
          />
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto px-5 py-4 text-xs text-slate-600 space-y-3">
          <p className="text-sm text-slate-800 leading-relaxed font-medium">
            Tienes cambios sin guardar en el proyecto actual. ¿Deseas guardarlos antes de continuar?
          </p>
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3.5 py-2.5 text-[11.5px] text-amber-900 leading-relaxed">
            {actionDescription ? (
              <>
                Acción pendiente: <strong>{actionDescription}</strong>. Si descartas, las
                modificaciones que no hayas respaldado en el servidor se perderán.
              </>
            ) : (
              <>
                Si continúas sin guardar, las modificaciones pendientes en el lienzo se
                sobrescribirán al cambiar de proyecto.
              </>
            )}
          </div>
        </div>

        {/* Pie fijo con acciones */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSaving}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger-soft"
            size="sm"
            disabled={isSaving}
            onClick={onDiscardAndContinue}
            icon={<Trash2 className="h-3.5 w-3.5" />}
          >
            Descartar y continuar
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isSaving}
            onClick={onSaveAndContinue}
            icon={<Save className="h-3.5 w-3.5" />}
          >
            {isSaving ? "Guardando..." : "Guardar y continuar"}
          </Button>
        </div>
      </div>
    </div>
  );
};
