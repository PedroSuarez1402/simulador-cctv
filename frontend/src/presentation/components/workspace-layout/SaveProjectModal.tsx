"use client";

/**
 * Capa de Presentación - Layout: SaveProjectModal
 * Responsabilidad Única (SRP): Solicitar y validar el Nombre del Proyecto (obligatorio)
 * y Notas / Descripción técnica (opcional) al guardar por primera vez en MySQL o al
 * ejecutar "Guardar como...", mostrando el ingeniero responsable autenticado.
 */
import React, { useEffect, useRef, useState } from "react";
import { Save, UserCheck, X } from "lucide-react";
import { Button, Input } from "@/presentation/components/ui";

export interface SaveProjectModalProps {
  isOpen: boolean;
  mode: "save_new" | "save_as";
  initialName: string;
  initialNotes: string;
  authorName: string;
  cameraCount: number;
  wallCount: number;
  isSaving: boolean;
  onConfirm: (data: { projectName: string; notes: string }) => void;
  onCancel: () => void;
}

const DEFAULT_PLACEHOLDER_NAMES = new Set([
  "nuevo proyecto cctv",
  "proyecto cctv",
]);

export const SaveProjectModal: React.FC<SaveProjectModalProps> = ({
  isOpen,
  mode,
  initialName,
  initialNotes,
  authorName,
  cameraCount,
  wallCount,
  isSaving,
  onConfirm,
  onCancel,
}) => {
  const [nameInput, setNameInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = initialName.trim();
    const isDefault = DEFAULT_PLACEHOLDER_NAMES.has(trimmed.toLowerCase());
    const suggested =
      mode === "save_as"
        ? isDefault
          ? ""
          : `${trimmed} (Copia)`
        : isDefault
          ? ""
          : trimmed;

    setNameInput(suggested);
    setNotesInput(initialNotes || "");
    setNameError(undefined);

    const timer = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 40);
    return () => clearTimeout(timer);
  }, [isOpen, mode, initialName, initialNotes]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    if (cleanName.length < 3) {
      setNameError("Ingresa un nombre descriptivo para el proyecto (mínimo 3 caracteres).");
      inputRef.current?.focus();
      return;
    }
    setNameError(undefined);
    onConfirm({
      projectName: cleanName.slice(0, 150),
      notes: notesInput.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="flex w-full max-w-lg flex-col max-h-[90vh] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-xl">
        {/* Cabecera fija corporativa */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#004482] bg-[#005BAA] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Save className="h-4 w-4 text-sky-200" />
            <div>
              <h3 className="text-sm font-bold">
                {mode === "save_as"
                  ? "Guardar Copia de Proyecto (Guardar como...)"
                  : "Guardar Proyecto en Servidor"}
              </h3>
              <p className="text-[11px] text-sky-100">
                Asigna un nombre oficial para identificar este diseño CCTV en tu cuenta.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="inverse"
            size="icon-sm"
            onClick={onCancel}
            disabled={isSaving}
            icon={<X className="h-4 w-4" />}
            aria-label="Cerrar modal de guardado"
          />
        </div>

        {/* Cuerpo desplazable */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <Input
              ref={inputRef}
              label="Nombre del Proyecto *"
              placeholder="Ej: Sede Principal Piso 2 — Control Perimetral"
              value={nameInput}
              error={nameError}
              maxLength={150}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (nameError) setNameError(undefined);
              }}
            />

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="project-save-notes"
                  className="text-xs font-semibold text-slate-700"
                >
                  Notas / Descripción Técnica
                </label>
                <span className="text-[11px] text-slate-400">Opcional</span>
              </div>
              <textarea
                id="project-save-notes"
                rows={3}
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Alcance del diseño, observaciones de instalación, criterios IEC 62676-4..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 shadow-2xs transition focus:border-[#005BAA] focus:outline-none focus:ring-2 focus:ring-[#005BAA]/20 resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
              <div className="flex items-center gap-1.5 min-w-0">
                <UserCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">
                  Autor: <strong className="text-slate-900">{authorName || "Ingeniería CCTV"}</strong>
                </span>
              </div>
              <span className="font-mono text-slate-500">
                {cameraCount} cám. · {wallCount} muros
              </span>
            </div>
          </div>

          {/* Pie fijo con acciones */}
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancel}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSaving}
              icon={<Save className="h-3.5 w-3.5" />}
            >
              {mode === "save_as" ? "Guardar Copia" : "Guardar Proyecto"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
