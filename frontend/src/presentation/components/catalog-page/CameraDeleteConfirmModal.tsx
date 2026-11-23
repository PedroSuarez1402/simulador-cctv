"use client";

/**
 * Capa de Presentación - Catálogo: CameraDeleteConfirmModal
 * Responsabilidad Única (SRP): Presentar el diálogo modal de confirmación antes de eliminar
 * una o múltiples cámaras del catálogo global en MySQL, evitando borrados accidentales.
 */
import React, { useEffect } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { CameraCatalogItem } from "@/domain/types";
import { Button } from "@/presentation/components/ui";

export interface CameraDeleteConfirmModalProps {
  items: CameraCatalogItem[];
  isDeleting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const CameraDeleteConfirmModal: React.FC<CameraDeleteConfirmModalProps> = ({
  items,
  isDeleting = false,
  onConfirm,
  onCancel,
}) => {
  const isOpen = items.length > 0;
  const isMultiple = items.length > 1;

  useEffect(() => {
    if (!isOpen || isDeleting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isDeleting, onCancel]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-camera-modal-title"
        className="relative flex w-full max-w-md max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl text-slate-800"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="delete-camera-modal-title"
                className="text-sm font-bold text-slate-900 leading-tight"
              >
                {isMultiple
                  ? `Eliminar ${items.length} cámaras del catálogo`
                  : "Eliminar cámara del catálogo"}
              </h3>
              <p className="text-[11px] text-slate-500">
                Esta acción es permanente en la base de datos
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={isDeleting}
            onClick={onCancel}
            icon={<X className="h-4 w-4" />}
            title="Cerrar"
          />
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto px-5 py-4 text-xs text-slate-600 space-y-3">
          <p className="text-sm font-medium text-slate-800 leading-relaxed">
            {isMultiple
              ? `¿Estás seguro de que deseas eliminar las ${items.length} cámaras seleccionadas del catálogo global?`
              : "¿Estás seguro de que deseas eliminar esta cámara del catálogo global?"}
          </p>

          <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200">
            {items.map((cam) => (
              <div
                key={cam.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-900 block truncate">
                    {cam.brand} {cam.model}
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-500">
                    {cam.megapixels} MP · Lente {cam.lensSpec} mm
                  </span>
                </div>
                <span className="shrink-0 rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                  {cam.category}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isDeleting}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            isLoading={isDeleting}
            onClick={onConfirm}
            icon={<Trash2 className="h-3.5 w-3.5" />}
          >
            {isDeleting
              ? "Eliminando..."
              : isMultiple
                ? `Sí, eliminar (${items.length})`
                : "Sí, eliminar"}
          </Button>
        </div>
      </div>
    </div>
  );
};
