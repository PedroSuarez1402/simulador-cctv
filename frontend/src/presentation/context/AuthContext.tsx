"use client";

/**
 * Capa de Presentación: Contexto Global de Autenticación SSO y Permisos RBAC (`ans-core`).
 * Valida la sesión contra `GET ${NEXT_PUBLIC_CORE_API_URL}/auth/me` con `credentials: "include"`
 * y expone `permissions` y `hasPermission(...)`.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AuthUser } from "@/domain/authTypes";
import {
  AuthClient,
  clearStoredAuthToken,
} from "@/infrastructure/auth/authClient";
import { getSuitePortalUrl } from "@/infrastructure/config/appPaths";
import { crossWindowSyncBus } from "@/infrastructure/sync/CrossWindowSyncBus";

interface AuthContextType {
  user: AuthUser | null;
  permissions: string[];
  hasPermission: (permission: string) => boolean;
  isAuthenticated: boolean;
  initializing: boolean;
  submitting: boolean;
  authError: string | null;

  // Modal de contraseña
  isPasswordModalOpen: boolean;
  mandatoryPasswordSetup: boolean;

  savePassword: (
    password: string,
    confirmPassword: string,
    currentPassword?: string
  ) => Promise<void>;
  refreshSession: () => Promise<void>;
  openChangePasswordModal: () => void;
  closePasswordModal: () => void;
  clearAuthError: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState<boolean>(false);
  const currentUserIdRef = useRef<string | null>(null);
  const lastFocusRefreshRef = useRef<number>(0);

  useEffect(() => {
    currentUserIdRef.current = user?.id ?? null;
  }, [user?.id]);

  const refreshSession = useCallback(async () => {
    const prevUserId = currentUserIdRef.current;
    try {
      const session = await AuthClient.fetchSession();
      if (prevUserId && prevUserId !== session.user.id) {
        crossWindowSyncBus.broadcastSessionCleared(prevUserId);
      }
      crossWindowSyncBus.setScopeUserId(session.user.id);
      setUser(session.user);
      setPermissions(session.permissions);
      setIsAuthenticated(true);
      setAuthError(null);
    } catch {
      if (prevUserId) {
        crossWindowSyncBus.broadcastSessionCleared(prevUserId);
      }
      crossWindowSyncBus.setScopeUserId(null);
      setUser(null);
      setPermissions([]);
      setIsAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const session = await AuthClient.fetchSession();
        if (!isMounted) return;
        crossWindowSyncBus.setScopeUserId(session.user.id);
        setUser(session.user);
        setPermissions(session.permissions);
        setIsAuthenticated(true);
        setAuthError(null);
      } catch {
        if (!isMounted) return;
        crossWindowSyncBus.setScopeUserId(null);
        setUser(null);
        setPermissions([]);
        setIsAuthenticated(false);
      } finally {
        if (isMounted) {
          setInitializing(false);
        }
      }
    };

    void initAuth();

    const handleRevalidateOnFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 3000) return;
      lastFocusRefreshRef.current = now;
      void refreshSession();
    };

    window.addEventListener("focus", handleRevalidateOnFocus);
    document.addEventListener("visibilitychange", handleRevalidateOnFocus);

    return () => {
      isMounted = false;
      window.removeEventListener("focus", handleRevalidateOnFocus);
      document.removeEventListener("visibilitychange", handleRevalidateOnFocus);
    };
  }, [refreshSession]);

  const hasPermission = useCallback(
    (permission: string): boolean => permissions.includes(permission),
    [permissions]
  );

  const savePassword = useCallback(
    async (pass: string, confirmPass: string, currentPass?: string): Promise<void> => {
      if (!isAuthenticated) throw new Error("No hay una sesión SSO activa.");
      setSubmitting(true);
      try {
        const session = await AuthClient.setPassword({
          password: pass,
          confirm_password: confirmPass,
          current_password: currentPass,
        });
        setUser(session.user);
        setPermissions(session.permissions);
        setIsPasswordModalOpen(false);
      } finally {
        setSubmitting(false);
      }
    },
    [isAuthenticated]
  );

  const openChangePasswordModal = useCallback(() => {
    setIsPasswordModalOpen(true);
  }, []);

  const closePasswordModal = useCallback(() => {
    setIsPasswordModalOpen(false);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    const outgoingUserId = currentUserIdRef.current;
    crossWindowSyncBus.broadcastSessionCleared(outgoingUserId);
    crossWindowSyncBus.setScopeUserId(null);
    try {
      await AuthClient.logout();
    } catch {
      // Continuar con limpieza local y redirección al Portal Login incluso si falla la red
    } finally {
      clearStoredAuthToken();
      setUser(null);
      setPermissions([]);
      setIsAuthenticated(false);
      setIsPasswordModalOpen(false);
      setAuthError(null);
      if (typeof window !== "undefined") {
        window.location.replace(`${getSuitePortalUrl()}/login`);
      }
    }
  }, []);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      permissions,
      hasPermission,
      isAuthenticated,
      initializing,
      submitting,
      authError,
      isPasswordModalOpen,
      mandatoryPasswordSetup: false,
      savePassword,
      refreshSession,
      openChangePasswordModal,
      closePasswordModal,
      clearAuthError,
      logout,
    }),
    [
      user,
      permissions,
      hasPermission,
      isAuthenticated,
      initializing,
      submitting,
      authError,
      isPasswordModalOpen,
      savePassword,
      refreshSession,
      openChangePasswordModal,
      closePasswordModal,
      clearAuthError,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      user: null,
      permissions: [],
      hasPermission: () => false,
      isAuthenticated: false,
      initializing: false,
      submitting: false,
      authError: null,
      isPasswordModalOpen: false,
      mandatoryPasswordSetup: false,
      savePassword: async () => {},
      refreshSession: async () => {},
      openChangePasswordModal: () => {},
      closePasswordModal: () => {},
      clearAuthError: () => {},
      logout: async () => {},
    };
  }
  return context;
};
