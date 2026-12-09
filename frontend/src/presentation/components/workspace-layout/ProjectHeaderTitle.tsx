"use client";

/**
 * Capa de Presentación - Layout: ProjectHeaderTitle
 * Responsabilidad Única (SRP): Mostrar en la cabecera corporativa (#005BAA) el título
 * editable inline del proyecto activo y el indicador discreto de estado de persistencia
 * (Guardado / Cambios sin guardar / Borrador local).
 */
import React, { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, CloudOff, Pencil } from "lucide-react";
import { Button, Input } from "@/presentation/components/ui";

export interface ProjectHeaderTitleProps {
  projectName: string;
  isSavedInServer: boolean;
  projectVersion?: number | null;
  hasUnsavedChanges: boolean;
  isSavingProject: boolean;
  onRenameProject: (newName: string) => void;
}

export const ProjectHeaderTitle: React.FC<ProjectHeaderTitleProps> = ({
  projectName,
  isSavedInServer,
  projectVersion = null,
  hasUnsavedChanges,
  isSavingProject,
  onRenameProject,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(projectName);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraftName(projectName);
    }
  }, [projectName, isEditing]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const commitEdit = () => {
    const clean = draftName.trim();
    setIsEditing(false);
    if (clean.length >= 2 && clean !== projectName.trim()) {
      onRenameProject(clean.slice(0, 150));
    } else {
      setDraftName(projectName);
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-2 border-l border-white/20 pl-3">
      {isEditing ? (
        <div className="flex items-center gap-1 text-slate-900">
          <div className="w-52 sm:w-64">
            <Input
              ref={inputRef}
              inputSize="sm"
              value={draftName}
              maxLength={150}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitEdit();
                } else if (e.key === "Escape") {
                  setDraftName(projectName);
                  setIsEditing(false);
                }
              }}
              className="h-7 bg-white py-1 text-xs font-semibold text-slate-900"
              aria-label="Editar nombre del proyecto"
            />
          </div>
          <Button
            type="button"
            variant="white"
            size="icon-xs"
            onMouseDown={(e) => {
              e.preventDefault();
              commitEdit();
            }}
            icon={<Check className="h-3.5 w-3.5 text-emerald-700" />}
            title="Confirmar nombre"
          />
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => setIsEditing(true)}
          icon={<Pencil className="h-3 w-3 text-sky-200/80 opacity-80 group-hover:opacity-100" />}
          iconPosition="right"
          className="group max-w-[200px] sm:max-w-[280px] rounded-lg px-2 py-1 text-white hover:bg-white/15 hover:text-white"
          title="Haz clic para renombrar el proyecto"
        >
          <span className="truncate text-xs font-semibold tracking-tight">
            {projectName || "Nuevo Proyecto CCTV"}
          </span>
        </Button>
      )}

      {/* Indicador discreto de versión y estado de guardado */}
      {isSavedInServer && typeof projectVersion === "number" && projectVersion >= 1 && (
        <span
          className="hidden sm:inline-flex items-center rounded-md border border-white/25 bg-white/15 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-sky-50"
          title={`Versión actual en la nube: v${projectVersion}`}
        >
          v{projectVersion}
        </span>
      )}

      {isSavingProject ? (
        <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-medium text-sky-100">
          <span className="h-1.5 w-1.5 rounded-full bg-sky-300 animate-pulse" />
          Guardando...
        </span>
      ) : hasUnsavedChanges ? (
        <span
          className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-100"
          title="Hay modificaciones pendientes por guardar en MySQL"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
          Cambios sin guardar
        </span>
      ) : isSavedInServer ? (
        <span
          className="hidden md:inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-100"
          title="Todos los cambios están respaldados en MySQL"
        >
          <CheckCircle2 className="h-3 w-3 text-emerald-300" />
          Guardado
        </span>
      ) : (
        <span
          className="hidden lg:inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] font-medium text-sky-100/90"
          title="Borrador en memoria local — presiona Guardar para persistir en MySQL"
        >
          <CloudOff className="h-3 w-3 text-sky-200/80" />
          Sin guardar
        </span>
      )}
    </div>
  );
};
