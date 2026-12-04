"use client";

/**
 * Capa de Presentación - Layout: HeaderUserMenu
 * Responsabilidad Única (SRP): Renderizar el avatar circular del ingeniero autenticado
 * en la cabecera corporativa (#005BAA) y su menú desplegable de cuenta y sesión.
 */
import React, { useState } from "react";
import { KeyRound, LayoutGrid, LogOut } from "lucide-react";
import { AuthUser } from "@/domain/authTypes";
import { getSuitePortalUrl } from "@/infrastructure/config/appPaths";
import { Button, MenuDivider, MenuItem } from "@/presentation/components/ui";

export interface HeaderUserMenuProps {
  user: AuthUser;
  onLogout: () => void;
  onOpenChangePasswordModal?: () => void;
}

export const HeaderUserMenu: React.FC<HeaderUserMenuProps> = ({
  user,
  onLogout,
  onOpenChangePasswordModal,
}) => {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  return (
    <div className="relative pl-2 border-l border-white/20 flex items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={() => setIsUserMenuOpen((prev) => !prev)}
        className={`relative rounded-full p-0.5 hover:bg-transparent focus-visible:ring-white/80 ${
          isUserMenuOpen ? "ring-2 ring-white" : "hover:ring-2 hover:ring-white/60"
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
            className="w-8 h-8 rounded-full object-cover border-2 border-white/75 hover:border-white transition-colors shadow-xs"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-[#003f78] text-xs font-bold text-white flex items-center justify-center border-2 border-white/75 hover:border-white transition-colors shadow-xs">
            {user.nombre ? user.nombre.charAt(0).toUpperCase() : "U"}
          </div>
        )}

        {!user.has_password && (
          <span
            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-[#005BAA] animate-pulse"
            title="Configuración de contraseña pendiente"
          />
        )}
      </Button>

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
                <div className="text-sm font-semibold text-slate-900 truncate" title={user.nombre}>
                  {user.nombre}
                </div>
                <div className="text-xs text-slate-500 truncate mt-0.5" title={user.email}>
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
              <MenuItem
                icon={<LayoutGrid className="h-3.5 w-3.5 text-[#005BAA]" />}
                onClick={() => {
                  setIsUserMenuOpen(false);
                  window.location.href = getSuitePortalUrl();
                }}
              >
                Portal ANS
              </MenuItem>
              {onOpenChangePasswordModal && (
                <MenuItem
                  icon={<KeyRound className="h-3.5 w-3.5 text-sky-600" />}
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    onOpenChangePasswordModal();
                  }}
                >
                  {user.has_password ? "Cambiar Contraseña" : "Crear Contraseña Local"}
                </MenuItem>
              )}
              <MenuDivider />
              <MenuItem
                tone="danger"
                icon={<LogOut className="h-3.5 w-3.5" />}
                onClick={() => {
                  setIsUserMenuOpen(false);
                  onLogout();
                }}
              >
                Cerrar Sesión
              </MenuItem>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
