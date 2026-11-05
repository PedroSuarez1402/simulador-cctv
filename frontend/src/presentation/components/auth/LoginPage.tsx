"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  ChevronDown,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/presentation/context/AuthContext";
import { CctvSurveillanceArtwork } from "./CctvSurveillanceArtwork";

export const LoginPage: React.FC = () => {
  const {
    login,
    submitting,
    authError,
    clearAuthError,
    googleEnabled,
    allowedDomains,
    getGoogleLoginUrl,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    await login(email.trim(), password);
  };

  const handleGoogleSignIn = () => {
    clearAuthError();
    window.location.href = getGoogleLoginUrl();
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-white font-sans selection:bg-sky-600 selection:text-white">
      {/* =========================================================================
          PANEL IZQUIERDO: Identidad de Marca y Arte CCTV (Cámaras / Smart Surveillance)
          Visible únicamente en pantallas grandes (desktop lg: 50%)
         ========================================================================= */}
      <div className="hidden lg:relative lg:flex flex-col justify-between bg-[#090d16] overflow-hidden select-none">
        <CctvSurveillanceArtwork />
      </div>

      {/* =========================================================================
          PANEL DERECHO: Formulario de Autenticación (Fondo Blanco Limpio)
          Ocupa el 100% en pantallas móviles y el 50% en escritorio
         ========================================================================= */}
      <div className="w-full flex flex-col justify-between bg-white px-6 sm:px-12 lg:px-16 py-8 min-h-screen">
        {/* Cabecera derecha: Selector de Idioma */}
        <div className="w-full flex justify-end items-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 text-xs text-gray-700 bg-white shadow-xs cursor-default">
            <span role="img" aria-label="Colombia" className="text-sm">
              🇨🇴
            </span>
            <span className="font-medium">Español (CO)</span>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 ml-0.5" />
          </div>
        </div>

        {/* Contenido Central: Formulario de Login */}
        <div className="max-w-md w-full mx-auto my-auto py-8">
          {/* Cabecera móvil (muestra logotipo si el panel izquierdo está oculto) */}
          <div className="lg:hidden flex items-center gap-3.5 mb-8 pb-4 border-b border-gray-100">
            <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-md border border-gray-200 shrink-0">
              <Image
                src="/ans-logo.png"
                alt="Logo ANS"
                width={44}
                height={44}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-baseline gap-1 leading-none">
                <span className="text-xl font-bold text-gray-700">Grupo</span>
                <span className="text-xl font-extrabold text-[#005BAA]">ANS</span>
              </div>
              <span className="text-[11px] tracking-wider text-sky-600 font-semibold uppercase">
                Simulador CCTV
              </span>
            </div>
          </div>

          {/* Título y Subtítulo Corporativo */}
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-2">
            Iniciar Sesión
          </h1>
          <p className="text-gray-500 text-sm mb-6 font-normal leading-relaxed">
            ¡Bienvenido al Simulador CCTV! Accede con tu cuenta corporativa para continuar diseñando tus sistemas de videovigilancia.
          </p>

          {/* Recordatorio de Dominios Autorizados */}
          <div className="mb-6 p-3 rounded-lg bg-sky-50/80 border border-sky-100 flex items-center gap-2.5 text-xs text-sky-800">
            <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              Acceso restringido a colaboradores de{" "}
              <strong>
                {allowedDomains.map((d) => `@${d.replace(/^@/, "")}`).join(" y ")}
              </strong>
            </span>
          </div>

          {/* Banner de alerta en caso de error de autenticación */}
          {authError && (
            <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed text-xs sm:text-sm">{authError}</div>
            </div>
          )}

          {/* Formulario Tradicional (Correo + Contraseña) */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-gray-700 mb-1.5"
              >
                Correo electrónico corporativo
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (authError) clearAuthError();
                  }}
                  placeholder="ejemplo@anscomunicaciones.com.co"
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg pl-10 pr-3.5 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white focus:border-transparent transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-gray-700 mb-1.5"
              >
                Contraseña
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) clearAuthError();
                  }}
                  placeholder="Tu contraseña"
                  className="w-full bg-gray-50 border border-gray-300 rounded-lg pl-10 pr-11 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1 cursor-pointer transition-colors"
                  tabIndex={-1}
                  title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Botón Principal "Iniciar Sesión" */}
            <button
              type="submit"
              disabled={submitting || !email.trim() || !password}
              className="w-full py-3 px-4 rounded-lg bg-[#005BAA] hover:bg-[#004a8c] disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2 mt-2"
            >
              {submitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Verificando credenciales...</span>
                </>
              ) : (
                <span>Iniciar Sesión</span>
              )}
            </button>
          </form>

          {/* Separador con "o" central */}
          <div className="relative my-6 flex items-center justify-center">
            <div className="border-t border-gray-200 w-full" />
            <span className="bg-white px-3 text-xs text-gray-400 font-normal">
              o
            </span>
            <div className="border-t border-gray-200 w-full" />
          </div>

          {/* Botón Oficial "Iniciar sesión con Google" */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting || !googleEnabled}
            className="w-full py-3 px-4 rounded-lg bg-white hover:bg-gray-50 text-gray-700 font-medium text-sm border border-gray-300 shadow-xs transition-all cursor-pointer flex items-center justify-center gap-3 disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"
              />
              <path
                fill="#34A853"
                d="M3.2 7.3l3.2 2.4C7.3 7.6 9.5 5.9 12 5.9c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 8.1 2 4.8 4.2 3.2 7.3z"
              />
              <path
                fill="#FBBC05"
                d="M12 22c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.5 0-4.7-1.7-5.5-4l-3.3 2.5C4.8 19.8 8.1 22 12 22z"
              />
              <path
                fill="#4285F4"
                d="M21.6 12.2c0-.7-.1-1.2-.2-1.7H12v3.9h5.5c-.3 1.3-1.1 2.4-2.1 3.1l3 2.5c1.8-1.6 3.2-4.1 3.2-7.8z"
              />
            </svg>
            <span>Iniciar sesión con Google Workspace</span>
          </button>

          {!googleEnabled && (
            <p className="mt-2 text-xs text-amber-600 text-center">
              Configura <code className="font-mono text-[11px]">GOOGLE_CLIENT_ID</code> en el servidor para habilitar el selector OAuth de Google.
            </p>
          )}

          {/* Enlaces de Ayuda o Recuperación al pie */}
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setShowHelp((prev) => !prev)}
              className="text-sm font-medium text-sky-600 hover:underline cursor-pointer transition-colors inline-flex items-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>¿Olvidaste tu contraseña o es tu primera vez?</span>
            </button>

            {showHelp && (
              <div className="mt-3 p-4 rounded-lg bg-sky-50/70 border border-sky-100 text-left text-xs text-gray-600 space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-sky-900">
                  <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                  <span>Activación directa con Google Workspace</span>
                </div>
                <p className="leading-relaxed">
                  Si aún no tienes una contraseña local o la olvidaste, haz clic directamente en{" "}
                  <strong>&quot;Iniciar sesión con Google Workspace&quot;</strong>. Tu cuenta se activará automáticamente con los datos de tu correo corporativo.
                </p>
                <p className="leading-relaxed text-gray-500">
                  Una vez dentro del Simulador CCTV, podrás crear o modificar tu contraseña local desde tu perfil de usuario.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Pie del Panel Derecho */}
        <div className="w-full text-center text-xs text-gray-400 py-4 border-t border-gray-100">
          Simulador CCTV © {new Date().getFullYear()} Grupo ANS — Todos los derechos reservados
        </div>
      </div>
    </div>
  );
};
