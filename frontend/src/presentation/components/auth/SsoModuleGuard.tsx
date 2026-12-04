"use client";

/**
 * Capa de Presentación - Auth: SsoModuleGuard
 * Responsabilidad Única (SRP): Orquestar la verificación de sesión SSO y permiso
 * `cctv.module.access` antes de renderizar cualquier ruta protegida del Simulador CCTV.
 */
import React from "react";
import { ShieldCheck } from "lucide-react";
import { CCTV_PERMISSIONS } from "@/domain/authTypes";
import { useAuth } from "@/presentation/context/AuthContext";
import { SetPasswordModal } from "./SetPasswordModal";
import { SsoRedirectBridge } from "./SsoRedirectBridge";
import { ModuleAccessDeniedView } from "./ModuleAccessDeniedView";

interface SsoModuleGuardProps {
  loadingLabel?: string;
  children: React.ReactNode;
}

export const SsoModuleGuard: React.FC<SsoModuleGuardProps> = ({
  loadingLabel = "VERIFICANDO SESIÓN SUITE ANS...",
  children,
}) => {
  const { isAuthenticated, initializing, hasPermission } = useAuth();

  if (initializing) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-100 text-slate-800">
        <div className="relative flex h-14 w-14 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-slate-200 border-t-[#005BAA] animate-spin" />
          <ShieldCheck className="h-6 w-6 text-[#005BAA] animate-pulse" />
        </div>
        <p className="mt-4 text-xs font-mono font-semibold tracking-wider text-[#005BAA]">
          {loadingLabel}
        </p>
        <span className="mt-1 text-xs text-slate-500">
          Validando credenciales y permisos corporativos Grupo ANS
        </span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <SsoRedirectBridge />;
  }

  if (!hasPermission(CCTV_PERMISSIONS.MODULE_ACCESS)) {
    return <ModuleAccessDeniedView />;
  }

  return (
    <>
      {children}
      <SetPasswordModal />
    </>
  );
};
