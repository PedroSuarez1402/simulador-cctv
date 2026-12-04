"use client";

/**
 * Capa de Presentación - Auth: ModuleAccessDeniedView
 * Responsabilidad Única (SRP): Mostrar una vista corporativa clara cuando el usuario
 * tiene sesión SSO válida pero carece del permiso `cctv.module.access`.
 */
import React from "react";
import Image from "next/image";
import { LayoutGrid, LogOut, ShieldAlert } from "lucide-react";
import { getSuitePortalUrl, withBasePath } from "@/infrastructure/config/appPaths";
import { useAuth } from "@/presentation/context/AuthContext";
import { Button } from "@/presentation/components/ui";

export const ModuleAccessDeniedView: React.FC = () => {
  const { user, logout } = useAuth();
  const portalUrl = getSuitePortalUrl();

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-100 p-4 font-sans text-slate-800">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-2xs">
            <Image
              src={withBasePath("/ans-logo.png")}
              alt="Logo Grupo ANS"
              width={44}
              height={44}
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#005BAA]">
              Grupo ANS · Simulador CCTV
            </span>
            <h1 className="text-lg font-bold text-slate-900">
              Acceso no habilitado al Simulador CCTV
            </h1>
          </div>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">
              Tu cuenta no cuenta con permisos activos para utilizar este módulo.
            </p>
            <p className="text-amber-800/90">
              Si necesitas acceso al diseño 2D/3D de videovigilancia, solicita al administrador
              de la Suite ANS la habilitación del permiso{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                cctv.module.access
              </code>
              .
            </p>
          </div>
        </div>

        {user && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            Sesión actual:{" "}
            <strong className="text-slate-900">{user.nombre}</strong> ({user.email})
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <Button
            variant="outline"
            size="md"
            icon={<LogOut className="h-4 w-4 text-rose-600" />}
            onClick={() => void logout()}
          >
            Cerrar Sesión
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={<LayoutGrid className="h-4 w-4" />}
            onClick={() => {
              window.location.href = portalUrl;
            }}
          >
            Volver al Portal Suite ANS
          </Button>
        </div>
      </div>
    </div>
  );
};
