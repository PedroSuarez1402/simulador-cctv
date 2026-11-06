/**
 * Capa de Presentación - Layout: WorkspaceToast
 * Responsabilidad Única (SRP): Presentar notificaciones contextuales flotantes (Toast)
 * con diseño limpio, backdrop-blur y animación de entrada.
 */
import React from "react";

export interface WorkspaceToastProps {
  message: string | null;
}

export const WorkspaceToast: React.FC<WorkspaceToastProps> = ({ message }) => {
  if (!message) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-md rounded-xl border border-slate-200 bg-white/95 px-4 py-3 text-xs font-medium text-slate-800 shadow-xl backdrop-blur-xs flex items-center gap-2 animate-fadeIn">
      {message}
    </div>
  );
};

