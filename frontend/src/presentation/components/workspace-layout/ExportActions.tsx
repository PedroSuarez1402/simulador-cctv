/**
 * Capa de Presentación - Layout: ExportActions
 * Gestiona las acciones de cabecera: guardado de proyecto, exportación de reportes (PDF y Word),
 * importación de planos PDF y archivos JSON, e indicadores de estado de los backends.
 */
import React, { useState } from "react";
import Image from "next/image";
import {
  Save,
  FileDown,
  FileText,
  FileUp,
  Database,
  ChevronDown,
  KeyRound,
  LogOut,
  FolderOpen,
  Download,
} from "lucide-react";
import { AuthUser } from "@/domain/authTypes";

export interface ExportActionsProps {
  backendHealth: {
    nodeOnline: boolean;
    pythonOnline: boolean;
  };
  catalogCount: number;
  onOpenCatalog: () => void;
  onSaveProject: () => void;
  isSavingProject?: boolean;
  onExportReport: (format: "pdf" | "docx") => void;
  exportingFormat: "pdf" | "docx" | null;
  onExportJson?: () => void;
  onImportJson?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImportPdfFloorplan?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  user?: AuthUser | null;
  onLogout?: () => void;
  onOpenChangePasswordModal?: () => void;
}

export const ExportActions: React.FC<ExportActionsProps> = ({
  backendHealth,
  catalogCount,
  onOpenCatalog,
  onSaveProject,
  isSavingProject = false,
  onExportReport,
  exportingFormat,
  onExportJson,
  onImportJson,
  onImportPdfFloorplan,
  user,
  onLogout,
  onOpenChangePasswordModal,
}) => {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-2 text-white">
      {/* Logotipo y Título de la Aplicación */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <Image
            src="/ans-logo.png"
            alt="ANS Comunicaciones"
            width={28}
            height={28}
            className="rounded"
          />
          <h1 className="text-sm font-bold tracking-tight text-white flex items-center gap-1.5">
            <span>Simulador CCTV</span>
            <span className="text-[10px] font-semibold text-sky-400 bg-sky-950/80 border border-sky-800/60 rounded px-1.5 py-0.5">
              Pro v2.0
            </span>
          </h1>
        </div>

        {/* Indicadores de Conexión del Backend */}
        <div className="hidden sm:flex items-center gap-2 text-[10.5px]">
          <span
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full border ${
              backendHealth.nodeOnline
                ? "bg-emerald-950/60 border-emerald-800/60 text-emerald-400"
                : "bg-red-950/60 border-red-800/60 text-red-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendHealth.nodeOnline ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
            Node (Gateway)
          </span>

          <span
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full border ${
              backendHealth.pythonOnline
                ? "bg-emerald-950/60 border-emerald-800/60 text-emerald-400"
                : "bg-red-950/60 border-red-800/60 text-red-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendHealth.pythonOnline ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
            Python (Óptico)
          </span>
        </div>
      </div>

      {/* Botones de Acción de Exportación y Guardado */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpenCatalog}
          className="flex items-center gap-1.5 rounded-lg border border-sky-700/60 bg-sky-950/70 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-900/70 transition"
        >
          <Database className="h-3.5 w-3.5" />
          <span>Catálogo ({catalogCount})</span>
        </button>

        <button
          type="button"
          onClick={onSaveProject}
          disabled={isSavingProject}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50 transition"
        >
          <Save className="h-3.5 w-3.5 text-emerald-400" />
          <span>{isSavingProject ? "Guardando..." : "Guardar"}</span>
        </button>

        <button
          type="button"
          disabled={exportingFormat !== null}
          onClick={() => onExportReport("pdf")}
          className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-rose-500 disabled:opacity-50 transition"
        >
          <FileDown className="h-3.5 w-3.5" />
          <span>{exportingFormat === "pdf" ? "Generando PDF..." : "Exportar PDF"}</span>
        </button>

        <button
          type="button"
          disabled={exportingFormat !== null}
          onClick={() => onExportReport("docx")}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-indigo-500 disabled:opacity-50 transition"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>{exportingFormat === "docx" ? "Generando Word..." : "Exportar Word"}</span>
        </button>

        {/* Menú Más Acciones (Archivos, JSON, Planos PDF) */}
        {(onExportJson || onImportJson || onImportPdfFloorplan) && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMoreMenuOpen((prev) => !prev)}
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-700 transition"
              title="Más opciones de archivos y planos"
            >
              <span>Archivos</span>
              <ChevronDown className="h-3 w-3" />
            </button>

            {isMoreMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsMoreMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-xl border border-slate-700 bg-slate-900 p-1.5 shadow-xl">
                  {onImportPdfFloorplan && (
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition">
                      <FileUp className="h-3.5 w-3.5 text-amber-400" />
                      <span>Cargar Plano PDF</span>
                      <input
                        type="file"
                        accept=".pdf"
                        onChange={(e) => {
                          setIsMoreMenuOpen(false);
                          onImportPdfFloorplan(e);
                        }}
                        className="hidden"
                      />
                    </label>
                  )}

                  {onExportJson && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        onExportJson();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition"
                    >
                      <Download className="h-3.5 w-3.5 text-sky-400" />
                      <span>Descargar Proyecto JSON</span>
                    </button>
                  )}

                  {onImportJson && (
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition">
                      <FolderOpen className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Cargar Proyecto JSON</span>
                      <input
                        type="file"
                        accept=".json"
                        onChange={(e) => {
                          setIsMoreMenuOpen(false);
                          onImportJson(e);
                        }}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Menú de Sesión de Usuario */}
        {user && onLogout && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsUserMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/90 pl-1.5 pr-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700 transition"
            >
              {user.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.foto_url}
                  alt={user.nombre}
                  className="h-6 w-6 rounded-full object-cover border border-sky-500/50"
                />
              ) : (
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-700 text-[11px] font-bold text-white uppercase">
                  {user.nombre ? user.nombre.charAt(0) : "U"}
                </div>
              )}
              <div className="flex flex-col text-left leading-tight">
                <span className="font-semibold text-white max-w-[120px] truncate text-[11px]">
                  {user.nombre}
                </span>
                <span className="text-[9px] text-sky-400 max-w-[120px] truncate">
                  {user.cargo || user.email}
                </span>
              </div>
              <ChevronDown className="h-3 w-3 text-slate-400 ml-0.5" />
            </button>

            {isUserMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsUserMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-xl animate-fadeIn">
                  <div className="px-2.5 py-2 border-b border-slate-800 mb-1">
                    <p className="text-xs font-bold text-white truncate">{user.nombre}</p>
                    <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
                    {user.cargo && (
                      <p className="mt-1 text-[10px] text-sky-400 bg-sky-950/70 border border-sky-800/40 rounded px-1.5 py-0.5 inline-block">
                        {user.cargo}
                      </p>
                    )}
                  </div>

                  {onOpenChangePasswordModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onOpenChangePasswordModal();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                      <span>Cambiar contraseña</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-950/50 transition mt-1"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

