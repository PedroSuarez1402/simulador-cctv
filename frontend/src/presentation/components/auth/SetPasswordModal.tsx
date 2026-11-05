"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle, Eye, EyeOff, Lock, X } from "lucide-react";
import { useAuth } from "@/presentation/context/AuthContext";

export const SetPasswordModal: React.FC = () => {
  const {
    isPasswordModalOpen,
    mandatoryPasswordSetup,
    closePasswordModal,
    savePassword,
    user,
  } = useAuth();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  if (!isPasswordModalOpen) return null;

  const requiresCurrent = Boolean(user?.has_password && user?.auth_method !== "google");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden. Por favor verifícalas.");
      return;
    }

    if (requiresCurrent && !currentPassword) {
      setError("Debes ingresar tu contraseña actual para cambiarla.");
      return;
    }

    setLoading(true);

    try {
      await savePassword(password, confirmPassword, currentPassword || undefined);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        closePasswordModal();
      }, 1400);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error al guardar la contraseña.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-gray-100">
        {!mandatoryPasswordSetup && (
          <button
            type="button"
            onClick={closePasswordModal}
            className="absolute right-4 top-4 text-gray-400 hover:text-gray-600 p-1 rounded-lg transition"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-600">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {mandatoryPasswordSetup
                ? "Establece tu contraseña local"
                : "Cambiar contraseña"}
            </h2>
            <p className="text-xs text-gray-500">
              {mandatoryPasswordSetup
                ? "Permite ingresar con correo y contraseña sin depender de Google Workspace."
                : "Actualiza tus credenciales para acceso directo."}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Contraseña guardada con éxito.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {requiresCurrent && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Contraseña actual
              </label>
              <input
                type={showPassword ? "text" : "password"}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Ingresa tu contraseña actual"
                className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Nueva contraseña (mínimo 8 caracteres)
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className="w-full bg-gray-50 border border-gray-300 rounded-lg pl-3 pr-10 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Confirmar nueva contraseña
            </label>
            <input
              type={showPassword ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repite la contraseña"
              className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            {!mandatoryPasswordSetup && (
              <button
                type="button"
                onClick={closePasswordModal}
                disabled={loading}
                className="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 transition"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={loading || !password || !confirmPassword}
              className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium transition shadow-xs disabled:opacity-50"
            >
              {loading ? "Guardando..." : "Guardar contraseña"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
