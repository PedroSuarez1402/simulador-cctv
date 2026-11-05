"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { AuthConfig, AuthUser } from "@/domain/authTypes";
import { AuthClient, AUTH_TOKEN_STORAGE_KEY } from "@/infrastructure/auth/authClient";

interface AuthContextType {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  initializing: boolean;
  submitting: boolean;
  authError: string | null;
  googleEnabled: boolean;
  allowedDomains: string[];

  // Modal de contraseña
  isPasswordModalOpen: boolean;
  mandatoryPasswordSetup: boolean;

  login: (email: string, password: string) => Promise<boolean>;
  savePassword: (
    password: string,
    confirmPassword: string,
    currentPassword?: string
  ) => Promise<void>;
  openChangePasswordModal: () => void;
  closePasswordModal: () => void;
  clearAuthError: () => void;
  logout: () => void;
  getGoogleLoginUrl: () => string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState<boolean>(true);
  const [allowedDomains, setAllowedDomains] = useState<string[]>([
    "anscomunicaciones.com.co",
    "ansenergia.com.co",
  ]);

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState<boolean>(false);
  const [mandatoryPasswordSetup, setMandatoryPasswordSetup] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      let incomingError: string | null = null;
      let urlModified = false;

      // 1. Revisar si Google OAuth redirigió con error en el query (?auth_error=...)
      if (typeof window !== "undefined") {
        const searchParams = new URLSearchParams(window.location.search);
        const errParam = searchParams.get("auth_error");
        if (errParam) {
          incomingError = errParam;
          urlModified = true;
        }

        // 2. Revisar si Google OAuth entregó el JWT en el hash fragment (#auth_token=...)
        let activeToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
        if (window.location.hash && window.location.hash.includes("auth_token=")) {
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
          const hashToken = hashParams.get("auth_token");
          if (hashToken) {
            activeToken = hashToken;
            localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, hashToken);
            urlModified = true;
          }
        }

        // Limpiar la URL en el navegador para no dejar rastros de tokens o parámetros
        if (urlModified) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        // 3. Consultar configuración pública
        try {
          const cfg: AuthConfig = await AuthClient.fetchConfig();
          if (isMounted) {
            setGoogleEnabled(cfg.google_enabled);
            if (cfg.allowed_domains && cfg.allowed_domains.length > 0) {
              setAllowedDomains(cfg.allowed_domains);
            }
          }
        } catch {
          // Continuar con valores por defecto
        }

        // 4. Si hay token activo, validar la sesión contra /api/auth/me
        if (activeToken) {
          try {
            const currentUser = await AuthClient.fetchCurrentUser(activeToken);
            if (isMounted) {
              setToken(activeToken);
              setUser(currentUser);
              setIsAuthenticated(true);
              setAuthError(null);
              const needsPassword = !currentUser.has_password;
              setIsPasswordModalOpen(needsPassword);
              setMandatoryPasswordSetup(needsPassword);
              setInitializing(false);
              return;
            }
          } catch {
            localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
            activeToken = null;
          }
        }

        if (isMounted) {
          setToken(null);
          setUser(null);
          setIsAuthenticated(false);
          setAuthError(incomingError);
          setIsPasswordModalOpen(false);
          setMandatoryPasswordSetup(false);
          setInitializing(false);
        }
      }
    };

    initAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (email: string, pass: string): Promise<boolean> => {
    setSubmitting(true);
    setAuthError(null);

    try {
      const res = await AuthClient.loginWithPassword(email, pass);
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, res.access_token);
      const needsPassword = res.requires_password_setup || !res.user.has_password;

      setToken(res.access_token);
      setUser(res.user);
      setIsAuthenticated(true);
      setSubmitting(false);
      setAuthError(null);
      setIsPasswordModalOpen(needsPassword);
      setMandatoryPasswordSetup(needsPassword);
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "No fue posible iniciar sesión. Verifica tu correo corporativo y contraseña.";
      setSubmitting(false);
      setAuthError(msg);
      return false;
    }
  };

  const savePassword = async (
    pass: string,
    confirmPass: string,
    currentPass?: string
  ): Promise<void> => {
    if (!token) throw new Error("No hay una sesión activa.");
    setSubmitting(true);

    try {
      const res = await AuthClient.setPassword(
        {
          password: pass,
          confirm_password: confirmPass,
          current_password: currentPass,
        },
        token
      );

      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      setIsPasswordModalOpen(false);
      setMandatoryPasswordSetup(false);
      setSubmitting(false);
    } catch (err: unknown) {
      setSubmitting(false);
      throw err;
    }
  };

  const openChangePasswordModal = () => {
    setMandatoryPasswordSetup(false);
    setIsPasswordModalOpen(true);
  };

  const closePasswordModal = () => {
    if (!mandatoryPasswordSetup) {
      setIsPasswordModalOpen(false);
    }
  };

  const clearAuthError = () => {
    setAuthError(null);
  };

  const logout = () => {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
    setIsPasswordModalOpen(false);
    setMandatoryPasswordSetup(false);
    setAuthError(null);
  };

  const getGoogleLoginUrl = () => {
    return AuthClient.getGoogleLoginUrl();
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated,
        initializing,
        submitting,
        authError,
        googleEnabled,
        allowedDomains,
        isPasswordModalOpen,
        mandatoryPasswordSetup,
        login,
        savePassword,
        openChangePasswordModal,
        closePasswordModal,
        clearAuthError,
        logout,
        getGoogleLoginUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      token: null,
      user: null,
      isAuthenticated: false,
      initializing: false,
      submitting: false,
      authError: null,
      googleEnabled: true,
      allowedDomains: ["anscomunicaciones.com.co", "ansenergia.com.co"],
      isPasswordModalOpen: false,
      mandatoryPasswordSetup: false,
      login: async () => false,
      savePassword: async () => {},
      openChangePasswordModal: () => {},
      closePasswordModal: () => {},
      clearAuthError: () => {},
      logout: () => {},
      getGoogleLoginUrl: () => "",
    };
  }
  return context;
};
