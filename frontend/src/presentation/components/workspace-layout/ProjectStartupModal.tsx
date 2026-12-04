"use client";

/**
 * Capa de Presentación - Layout: ProjectStartupModal
 * Responsabilidad Única (SRP): Presentar al usuario la selección inicial al entrar a la aplicación
 * o al solicitar un nuevo proyecto:
 * 1. Iniciar Proyecto Limpio (lienzo vacío, sin muros ni cámaras).
 * 2. Cargar Proyecto de Ejemplo (plano arquitectónico con cámaras y zonas DORI).
 * 3. Continuar Proyecto en Curso (si existe una sesión previa guardada en el navegador).
 */
import React from "react";
import Image from "next/image";
import {
  FilePlus2,
  Building2,
  FolderOpen,
  RotateCcw,
  X,
  ShieldCheck,
  ChevronRight,
  FileUp,
} from "lucide-react";
import { ProjectSceneState } from "@/domain/types";
import { withBasePath } from "@/infrastructure/config/appPaths";
import { Button } from "@/presentation/components/ui";

export interface ProjectStartupModalProps {
  isOpen: boolean;
  onSelectClean: () => void;
  onSelectDemo: () => void;
  onOpenSavedProjects?: () => void;
  savedProject?: ProjectSceneState | null;
  onSelectResume?: () => void;
  onImportFloorplanFile?: (file: File) => void;
  canDismiss?: boolean;
  onDismiss?: () => void;
}

export const ProjectStartupModal: React.FC<ProjectStartupModalProps> = ({
  isOpen,
  onSelectClean,
  onSelectDemo,
  onOpenSavedProjects,
  savedProject,
  onSelectResume,
  onImportFloorplanFile,
  canDismiss = false,
  onDismiss,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="relative flex w-full max-w-3xl max-h-[90vh] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 text-slate-800">
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 p-2 flex items-center justify-center shrink-0 shadow-xs">
              <Image
                src={withBasePath("/ans-logo.png")}
                alt="Logo Grupo ANS"
                width={40}
                height={40}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold tracking-wider uppercase text-sky-700">
                  Grupo ANS · Ingeniería CCTV
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                  <ShieldCheck className="h-3 w-3 text-emerald-600" />
                  Norma IEC 62676-4
                </span>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                Bienvenido al Simulador CCTV
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Selecciona cómo deseas comenzar tu sesión de diseño y análisis de videovigilancia.
              </p>
            </div>
          </div>

          {canDismiss && onDismiss && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onDismiss}
              icon={<X className="h-5 w-5" />}
              className="shrink-0 self-start"
              title="Cerrar ventana"
            />
          )}
        </div>

        {/* Cuerpo desplazable para pantallas pequeñas */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Banner Opcional de Recuperación de Sesión Previa */}
          {savedProject && onSelectResume && (
            <div className="mb-5 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <RotateCcw className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10.5px] uppercase tracking-wider font-bold text-emerald-800 block">
                    Sesión anterior disponible
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate block">
                    {savedProject.projectName || "Proyecto guardado"}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {savedProject.cameras.length} cámara(s) · {savedProject.walls.length} muro(s) ·{" "}
                    {savedProject.objects.length} objeto(s)
                  </span>
                </div>
              </div>
              <Button
                variant="success"
                size="md"
                onClick={onSelectResume}
                className="shrink-0"
              >
                Continuar Sesión
              </Button>
            </div>
          )}

          {/* Opciones Principales de Arranque */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              onOpenSavedProjects ? "md:grid-cols-3" : "sm:grid-cols-2"
            }`}
          >
            {/* Opción 1: Iniciar Proyecto Limpio */}
            <div
              onClick={onSelectClean}
              className="flex flex-col justify-between p-5 rounded-xl border border-slate-200 bg-white hover:border-[#005BAA] hover:bg-slate-50/70 cursor-pointer shadow-xs transition group"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="h-10 w-10 rounded-xl bg-sky-50 text-[#005BAA] flex items-center justify-center group-hover:scale-105 transition">
                    <FilePlus2 className="h-5 w-5" />
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                    Lienzo en blanco
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#005BAA] transition">
                  Iniciar Proyecto Limpio
                </h3>
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                  Lienzo vacío calibrado a escala métrica, listo para que traces tus propios muros o cargues tu plano arquitectónico (PDF o imagen).
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1 text-xs font-semibold text-[#005BAA]">
                <span>Crear lienzo vacío</span>
                <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
              </div>
            </div>

            {/* Opción 2: Abrir Proyecto Guardado en MySQL */}
            {onOpenSavedProjects && (
              <div
                onClick={onOpenSavedProjects}
                className="flex flex-col justify-between p-5 rounded-xl border border-slate-200 bg-white hover:border-emerald-600 hover:bg-emerald-50/30 cursor-pointer shadow-xs transition group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition">
                      <FolderOpen className="h-5 w-5" />
                    </div>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                      Nube / MySQL
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition">
                    Abrir Proyecto Guardado
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                    Accede a tus diseños corporativos guardados en el servidor con planos, muros volumétricos, cámaras y calibración intactos.
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <span>Ver mis proyectos</span>
                  <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
                </div>
              </div>
            )}

            {/* Opción 3: Cargar Proyecto de Ejemplo */}
            <div
              onClick={onSelectDemo}
              className="flex flex-col justify-between p-5 rounded-xl border border-slate-200 bg-white hover:border-[#005BAA] hover:bg-slate-50/70 cursor-pointer shadow-xs transition group"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700">
                    Escena completa
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition">
                  Cargar Proyecto de Ejemplo
                </h3>
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                  Plano corporativo preconfigurado con 4 cámaras (domo, torreta, bala), muros, zonas DORI IEC 62676-4 y modelos 3D de referencia.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1 text-xs font-semibold text-indigo-600">
                <span>Cargar demo CCTV</span>
                <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
              </div>
            </div>
          </div>

          {/* Opción Rápida: Iniciar importando un plano directamente */}
          {onImportFloorplanFile && (
            <div className="mt-4 p-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
                  <FileUp className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-800 block">
                    ¿Deseas comenzar importando tu plano directamente?
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Formatos soportados: PDF, JPG, JPEG, PNG, WEBP
                  </span>
                </div>
              </div>
              <label className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#005BAA] hover:text-[#005BAA] text-slate-700 text-xs font-semibold shadow-2xs shrink-0 transition cursor-pointer">
                <span>Seleccionar Plano</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportFloorplanFile(file);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        {/* Pie fijo */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 text-[11px] text-slate-400">
          <span>Podrás guardar, exportar a PDF/Word o cambiar de proyecto en cualquier momento.</span>
          <span className="font-mono text-slate-500">v2.0 Ejecutivo</span>
        </div>
      </div>
    </div>
  );
};
