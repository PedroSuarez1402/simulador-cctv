/**
 * Capa de Presentación - Layout: ExportActions
 * Rediseño Ejecutivo y Minimalista (Corporate SaaS).
 * Gestiona las acciones de cabecera: nuevo proyecto (arranque), guardado de proyecto,
 * exportación de reportes (PDF y Word), catálogo, menú de archivos e indicadores de conexión.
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
  FolderPlus,
} from "lucide-react";
import { AuthUser } from "@/domain/authTypes";
import { Button, MenuItem, MenuSectionLabel, MenuDivider } from "@/presentation/components/ui";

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
  onNewProject?: () => void;
  onExportJson?: () => void;
  onImportJson?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImportFloorplan?: (e: React.ChangeEvent<HTMLInputElement>) => void;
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
  onNewProject,
  onExportJson,
  onImportJson,
  onImportFloorplan,
  onImportPdfFloorplan,
  user,
  onLogout,
  onOpenChangePasswordModal,
}) => {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const handleFloorplanSelect = onImportFloorplan ?? onImportPdfFloorplan;

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 text-slate-800 shadow-2xs select-none">
      {/* Logotipo y Título de la Aplicación */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shadow-2xs">
          <Image
            src="/ans-logo.png"
            alt="Logo Grupo ANS"
            width={22}
            height={22}
            className="w-full h-full object-contain"
          />
        </div>
        <h1 className="text-sm font-bold tracking-tight text-slate-900">
          Simulador CCTV
        </h1>
      </div>

      {/* Botones de Acción de Exportación, Catálogo y Guardado */}
      <div className="flex flex-wrap items-center gap-2">
        {onNewProject && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onNewProject}
            icon={<FolderPlus className="h-3.5 w-3.5 text-sky-600" />}
            title="Iniciar proyecto limpio o cargar maqueta demo"
          >
            Nuevo Proyecto
          </Button>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={onOpenCatalog}
          icon={<Database className="h-3.5 w-3.5 text-slate-500" />}
        >
          Catálogo ({catalogCount})
        </Button>

        {/* Menú Desplegable de Archivos, Guardado y Reportes */}
        <div className="relative">
          <Button
            variant={isSavingProject || exportingFormat !== null ? "primary" : "outline"}
            size="sm"
            onClick={() => setIsMoreMenuOpen((prev) => !prev)}
            isLoading={isSavingProject || exportingFormat !== null}
            title="Opciones de archivo, guardado e informes"
          >
            <span>
              {isSavingProject
                ? "Guardando..."
                : exportingFormat === "pdf"
                ? "Exportando PDF..."
                : exportingFormat === "docx"
                ? "Exportando Word..."
                : "Archivos"}
            </span>
            {!isSavingProject && !exportingFormat && (
              <ChevronDown className="h-3 w-3 text-slate-400 ml-0.5" />
            )}
          </Button>

          {isMoreMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setIsMoreMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl animate-fadeIn">
                {/* Sección 1: Guardado y Persistencia */}
                <MenuSectionLabel>Guardado de Proyecto</MenuSectionLabel>

                <MenuItem
                  icon={<Save className="h-3.5 w-3.5 text-[#005BAA]" />}
                  isLoading={isSavingProject}
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    onSaveProject();
                  }}
                >
                  {isSavingProject ? "Guardando en servidor..." : "Guardar Proyecto"}
                </MenuItem>

                {onExportJson && (
                  <MenuItem
                    icon={<Download className="h-3.5 w-3.5 text-sky-600" />}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onExportJson();
                    }}
                  >
                    Descargar Proyecto (JSON)
                  </MenuItem>
                )}

                {onImportJson && (
                  <MenuItem
                    icon={<FolderOpen className="h-3.5 w-3.5 text-emerald-600" />}
                    accept=".json"
                    onFileSelect={(e) => {
                      setIsMoreMenuOpen(false);
                      onImportJson(e);
                    }}
                  >
                    Cargar Proyecto (JSON)
                  </MenuItem>
                )}

                {/* Sección 2: Planos Arquitectónicos */}
                {handleFloorplanSelect && (
                  <>
                    <MenuDivider />
                    <MenuSectionLabel>Plano Arquitectónico</MenuSectionLabel>
                    <MenuItem
                      icon={<FileUp className="h-3.5 w-3.5 text-amber-500" />}
                      accept=".pdf,.png,.jpg,.jpeg,.webp,image/*"
                      onFileSelect={(e) => {
                        setIsMoreMenuOpen(false);
                        handleFloorplanSelect(e);
                      }}
                    >
                      Cargar Plano (PDF, JPG, PNG)
                    </MenuItem>
                  </>
                )}

                {/* Sección 3: Informes de Ingeniería */}
                <MenuDivider />
                <MenuSectionLabel>Informes de Ingeniería</MenuSectionLabel>

                <MenuItem
                  icon={<FileDown className="h-3.5 w-3.5 text-rose-600" />}
                  disabled={exportingFormat !== null}
                  isLoading={exportingFormat === "pdf"}
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    onExportReport("pdf");
                  }}
                >
                  {exportingFormat === "pdf" ? "Generando PDF..." : "Exportar Informe PDF"}
                </MenuItem>

                <MenuItem
                  icon={<FileText className="h-3.5 w-3.5 text-indigo-600" />}
                  disabled={exportingFormat !== null}
                  isLoading={exportingFormat === "docx"}
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    onExportReport("docx");
                  }}
                >
                  {exportingFormat === "docx" ? "Generando Word..." : "Exportar Informe Word (DOCX)"}
                </MenuItem>
              </div>
            </>
          )}
        </div>

        {/* BOTÓN Y DROPDOWN DE USUARIO (Estilo Circular Simulador ANS) */}
        {user && onLogout && (
          <div className="relative pl-2 border-l border-slate-200 flex items-center">
            <button
              type="button"
              onClick={() => setIsUserMenuOpen((prev) => !prev)}
              className={`relative rounded-full p-0.5 transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                isUserMenuOpen ? "ring-2 ring-[#005BAA]" : "hover:ring-2 hover:ring-sky-400/60"
              }`}
              title={user.nombre}
              aria-label="Abrir menú de usuario"
              aria-expanded={isUserMenuOpen}
            >
              {user.foto_url && !avatarLoadError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.foto_url}
                  alt={user.nombre}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadError(true)}
                  className="w-8 h-8 rounded-full object-cover border-2 border-slate-300 hover:border-[#005BAA] transition-colors shadow-xs"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#005BAA] text-xs font-bold text-white flex items-center justify-center border-2 border-slate-300 hover:border-[#005BAA] transition-colors shadow-xs">
                  {user.nombre ? user.nombre.charAt(0).toUpperCase() : "U"}
                </div>
              )}

              {!user.has_password && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white animate-pulse"
                  title="Configuración de contraseña pendiente"
                />
              )}
            </button>

            {isUserMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsUserMenuOpen(false)} />
                <div className="absolute right-0 top-full mt-2.5 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl z-50 overflow-hidden ring-1 ring-black/5 animate-fadeIn text-slate-800">
                  <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-start gap-3">
                    {user.foto_url && !avatarLoadError ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.foto_url}
                        alt={user.nombre}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-sky-400/40 shrink-0 shadow-xs"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#005BAA] text-sm font-bold text-white flex items-center justify-center shrink-0 shadow-xs">
                        {user.nombre ? user.nombre.charAt(0).toUpperCase() : "U"}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div
                        className="text-sm font-semibold text-slate-900 truncate"
                        title={user.nombre}
                      >
                        {user.nombre}
                      </div>
                      <div
                        className="text-xs text-slate-500 truncate mt-0.5"
                        title={user.email}
                      >
                        {user.email}
                      </div>
                      {user.cargo && (
                        <div className="mt-1.5 inline-block text-[10px] text-sky-800 bg-sky-50 border border-sky-100 rounded px-1.5 py-0.5 font-medium truncate">
                          {user.cargo}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-1.5">
                    {onOpenChangePasswordModal && (
                      <MenuItem
                        icon={<KeyRound className="h-3.5 w-3.5 text-sky-600" />}
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onOpenChangePasswordModal();
                        }}
                      >
                        Cambiar contraseña
                      </MenuItem>
                    )}

                    <MenuItem
                      tone="danger"
                      icon={<LogOut className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onLogout();
                      }}
                    >
                      Cerrar sesión
                    </MenuItem>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
