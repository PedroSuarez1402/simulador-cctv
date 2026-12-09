"use client";

/**
 * Capa de Presentación - Layout: VersionConflictModal
 * Responsabilidad Única (SRP): Informar de manera amigable un conflicto optimista
 * HTTP 409 VERSION_CONFLICT y ofrecer dos salidas seguras: guardar como copia nueva
 * o cargar la versión más reciente desde la nube tras confirmación explícita.
 */
import React, { useEffect, useState } from "react";
import { AlertTriangle, CopyPlus, RefreshCw, X } from "lucide-react";
import { Button } from "@/presentation/components/ui";
import { VersionConflictState } from "@/presentation/hooks/useProjectServerActions";

export interface VersionConflictModalProps {
  conflict: VersionConflictState | null;
  isBusy?: boolean;
  onSaveAsNewProject: () => void;
  onLoadLatestFromCloud: () => Promise<void> | void;
  onCancel: () => void;
}

export const VersionConflictModal: React.FC<VersionConflictModalProps> = ({
  conflict,
  isBusy = false,
  onSaveAsNewProject,
  onLoadLatestFromCloud,
  onCancel,
}) => {
  const [confirmReload, setConfirmReload] = useState(false);

  useEffect(() => {
    setConfirmReload(false);
  }, [conflict?.projectId, conflict?.currentVersion]);

  useEffect(() => {
    if (!conflict || isBusy) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [conflict, isBusy, onCancel]);

  if (!conflict) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="version-conflict-title"
        className="relative flex w-full max-w-lg max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h3
                id="version-conflict-title"
                className="text-sm font-bold text-slate-900 leading-tight"
              >
                Conflicto de versión en la nube
              </h3>
              <p className="truncate text-[11px] text-slate-500">
                Proyecto: <strong className="text-slate-700">{conflict.projectName}</strong>
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={isBusy}
            onClick={onCancel}
            icon={<X className="h-4 w-4" />}
            title="Cerrar"
          />
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 text-xs text-slate-600">
          <p className="text-sm font-medium text-slate-800 leading-relaxed">
            Este proyecto fue guardado desde otra pestaña o dispositivo mientras trabajabas aquí.
            Para evitar sobrescribir esos cambios por accidente, el servidor protegió la versión
            más reciente.
          </p>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
              Tu borrador local: v{conflict.expectedVersion}
            </span>
            <span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-[#005BAA]">
              Versión en la nube: v{conflict.currentVersion}
            </span>
          </div>

          {confirmReload ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-rose-900 space-y-2.5">
              <p className="text-xs font-semibold leading-relaxed">
                ¿Confirmas reemplazar tus cambios locales con la versión v{conflict.currentVersion}{" "}
                guardada en la nube?
              </p>
              <p className="text-[11px] text-rose-700">
                Los cambios que no hayas guardado en este navegador se descartarán.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  disabled={isBusy}
                  onClick={() => setConfirmReload(false)}
                >
                  Volver
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="xs"
                  isLoading={isBusy}
                  onClick={() => void onLoadLatestFromCloud()}
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Sí, cargar v{conflict.currentVersion}
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11.5px] text-slate-600 leading-relaxed">
              Elige si prefieres conservar tu trabajo actual como un proyecto independiente o
              descargar la última versión de la nube.
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          {!confirmReload && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isBusy}
              onClick={() => setConfirmReload(true)}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Cargar la versión más reciente de la nube
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isBusy}
            onClick={onSaveAsNewProject}
            icon={<CopyPlus className="h-3.5 w-3.5" />}
          >
            Guardar mis cambios como proyecto nuevo
          </Button>
        </div>
      </div>
    </div>
  );
};
