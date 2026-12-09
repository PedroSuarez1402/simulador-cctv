/**
 * Capa de Presentación - Layout: ExportActions
 * Responsabilidad Única (SRP): Cabecera corporativa única (#005BAA) con título editable
 * del proyecto activo, estado de guardado, botón directo de Guardar, acceso al Catálogo,
 * menú desplegable Archivos (Guardar, Guardar como..., Demo, JSON, Planos, Informes) y cuenta.
 */
import React, { useState } from "react";
import Image from "next/image";
import {
  ChevronDown,
  CopyPlus,
  Database,
  Download,
  FileDown,
  FileText,
  FileUp,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Lock,
  RotateCcw,
  Save,
} from "lucide-react";
import { AuthUser } from "@/domain/authTypes";
import { withBasePath } from "@/infrastructure/config/appPaths";
import { Button, MenuDivider, MenuItem, MenuSectionLabel } from "@/presentation/components/ui";
import { HeaderUserMenu } from "./HeaderUserMenu";
import { ProjectHeaderTitle } from "./ProjectHeaderTitle";

export interface ExportActionsProps {
  backendHealth: {
    nodeOnline: boolean;
    pythonOnline: boolean;
  };
  projectName: string;
  isSavedInServer: boolean;
  projectVersion?: number | null;
  onRenameProject: (newName: string) => void;
  catalogCount: number;
  onOpenCatalog: () => void;
  onOpenNvrSizing?: () => void;
  onSaveProject: () => void;
  onSaveAsProject?: () => void;
  isSavingProject?: boolean;
  hasUnsavedChanges?: boolean;
  onExportReport: (format: "pdf" | "docx") => void;
  exportingFormat: "pdf" | "docx" | null;
  canExportReports?: boolean;
  onNewProject?: () => void;
  onOpenSavedProjects?: () => void;
  onSelectDemoProject?: () => void;
  onExportJson?: () => void;
  onImportJson?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImportFloorplan?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImportPdfFloorplan?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  user?: AuthUser | null;
  onLogout?: () => void;
  onOpenChangePasswordModal?: () => void;
}

export const ExportActions: React.FC<ExportActionsProps> = ({
  projectName,
  isSavedInServer,
  projectVersion = null,
  onRenameProject,
  catalogCount,
  onOpenCatalog,
  onOpenNvrSizing,
  onSaveProject,
  onSaveAsProject,
  isSavingProject = false,
  hasUnsavedChanges = false,
  onExportReport,
  exportingFormat,
  canExportReports = true,
  onNewProject,
  onOpenSavedProjects,
  onSelectDemoProject,
  onExportJson,
  onImportJson,
  onImportFloorplan,
  onImportPdfFloorplan,
  user,
  onLogout,
  onOpenChangePasswordModal,
}) => {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const handleFloorplanSelect = onImportFloorplan ?? onImportPdfFloorplan;

  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#004482] bg-[#005BAA] px-4 py-2 text-white shadow-sm select-none">
      {/* Logotipo, Marca y Título Editable del Proyecto Activo */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-white border border-white/80 p-1 flex items-center justify-center shadow-xs">
            <Image
              src={withBasePath("/ans-logo.png")}
              alt="Logo Grupo ANS"
              width={22}
              height={22}
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="hidden sm:block text-sm font-bold tracking-tight text-white">
            Simulador CCTV
          </h1>
        </div>

        <ProjectHeaderTitle
          projectName={projectName}
          isSavedInServer={isSavedInServer}
          projectVersion={projectVersion}
          hasUnsavedChanges={hasUnsavedChanges}
          isSavingProject={isSavingProject}
          onRenameProject={onRenameProject}
        />
      </div>

      {/* Acciones Principales de Cabecera */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={hasUnsavedChanges ? "white" : "inverse"}
          size="sm"
          onClick={onSaveProject}
          isLoading={isSavingProject}
          icon={<Save className="h-3.5 w-3.5" />}
          title="Guardar proyecto en MySQL"
        >
          Guardar
        </Button>

        {onNewProject && (
          <Button
            variant="inverse"
            size="sm"
            onClick={onNewProject}
            icon={<FolderPlus className="h-3.5 w-3.5 text-sky-200" />}
            title="Iniciar proyecto limpio o cargar maqueta demo"
          >
            Nuevo Proyecto
          </Button>
        )}

        <Button
          variant="inverse"
          size="sm"
          onClick={onOpenCatalog}
          icon={<Database className="h-3.5 w-3.5 text-sky-200" />}
        >
          Catálogo ({catalogCount})
        </Button>

        {onOpenNvrSizing && (
          <Button
            variant="inverse"
            size="sm"
            onClick={onOpenNvrSizing}
            icon={<HardDrive className="h-3.5 w-3.5 text-sky-200" />}
            title="Dimensionamiento de almacenamiento NVR, ancho de banda y energía PoE"
          >
            NVR / PoE
          </Button>
        )}

        {/* Menú Desplegable de Archivos, Guardado y Reportes */}
        <div className="relative">
          <Button
            variant={exportingFormat !== null ? "white" : "inverse"}
            size="sm"
            onClick={() => setIsMoreMenuOpen((prev) => !prev)}
            isLoading={exportingFormat !== null}
            className="relative"
            title="Opciones de archivo, guardado, escena demo e informes"
          >
            <span>
              {exportingFormat === "pdf"
                ? "Exportando PDF..."
                : exportingFormat === "docx"
                  ? "Exportando Word..."
                  : "Archivos"}
            </span>
            {!exportingFormat && <ChevronDown className="h-3 w-3 text-white/80 ml-0.5" />}
          </Button>

          {isMoreMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setIsMoreMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-xl border border-slate-200 bg-white p-1.5 text-slate-800 shadow-xl animate-fadeIn">
                <MenuSectionLabel>Proyecto y Servidor</MenuSectionLabel>

                <MenuItem
                  icon={<Save className="h-3.5 w-3.5 text-[#005BAA]" />}
                  isLoading={isSavingProject}
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    onSaveProject();
                  }}
                >
                  Guardar Proyecto
                </MenuItem>

                {onSaveAsProject && (
                  <MenuItem
                    icon={<CopyPlus className="h-3.5 w-3.5 text-[#005BAA]" />}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onSaveAsProject();
                    }}
                  >
                    Guardar como...
                  </MenuItem>
                )}

                {onOpenSavedProjects && (
                  <MenuItem
                    icon={<Database className="h-3.5 w-3.5 text-[#005BAA]" />}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onOpenSavedProjects();
                    }}
                  >
                    Mis Proyectos Guardados
                  </MenuItem>
                )}

                {onSelectDemoProject && (
                  <MenuItem
                    icon={<RotateCcw className="h-3.5 w-3.5 text-slate-600" />}
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onSelectDemoProject();
                    }}
                  >
                    Restaurar Escena Demo
                  </MenuItem>
                )}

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

                <MenuDivider />
                <MenuSectionLabel>Informes de Ingeniería</MenuSectionLabel>

                {!canExportReports && (
                  <div className="mx-2 my-1 flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                    <Lock className="h-3 w-3 shrink-0 text-amber-600" />
                    <span>Tu perfil no cuenta con permiso de exportación.</span>
                  </div>
                )}

                <MenuItem
                  icon={<FileDown className="h-3.5 w-3.5 text-rose-600" />}
                  disabled={!canExportReports || exportingFormat !== null}
                  isLoading={exportingFormat === "pdf"}
                  title={
                    !canExportReports
                      ? "Tu perfil no cuenta con permiso de exportación de informes"
                      : undefined
                  }
                  onClick={() => {
                    if (!canExportReports) return;
                    setIsMoreMenuOpen(false);
                    onExportReport("pdf");
                  }}
                >
                  {exportingFormat === "pdf" ? "Generando PDF..." : "Exportar Informe PDF"}
                </MenuItem>

                <MenuItem
                  icon={<FileText className="h-3.5 w-3.5 text-indigo-600" />}
                  disabled={!canExportReports || exportingFormat !== null}
                  isLoading={exportingFormat === "docx"}
                  title={
                    !canExportReports
                      ? "Tu perfil no cuenta con permiso de exportación de informes"
                      : undefined
                  }
                  onClick={() => {
                    if (!canExportReports) return;
                    setIsMoreMenuOpen(false);
                    onExportReport("docx");
                  }}
                >
                  {exportingFormat === "docx"
                    ? "Generando Word..."
                    : "Exportar Informe Word (DOCX)"}
                </MenuItem>
              </div>
            </>
          )}
        </div>

        {user && onLogout && (
          <HeaderUserMenu
            user={user}
            onLogout={onLogout}
            onOpenChangePasswordModal={onOpenChangePasswordModal}
          />
        )}
      </div>
    </header>
  );
};
