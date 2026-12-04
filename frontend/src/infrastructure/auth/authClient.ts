/**
 * Capa de Infraestructura: Cliente REST SSO contra `ans-core`.
 * Usa cookies HttpOnly compartidas (`ans_access_token` con `credentials: "include"`).
 */
import {
  AuthUser,
  CoreMeResponse,
  CorePublicUserDto,
  SetPasswordPayload,
  SsoSessionState,
} from "@/domain/authTypes";
import { getCoreApiUrl } from "@/infrastructure/config/appPaths";

export const AUTH_TOKEN_STORAGE_KEY = "ans_simulador_cctv_auth_token";

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ||
    window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ||
    null
  );
}

export function clearStoredAuthToken(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

function mapCoreUserToAuthUser(
  coreUser: CorePublicUserDto,
  authMethod: string
): AuthUser {
  return {
    id: coreUser.id,
    email: coreUser.email,
    nombre: coreUser.fullName,
    foto_url: coreUser.avatarUrl,
    cargo: coreUser.role?.description || coreUser.role?.name || null,
    has_password: Boolean(coreUser.hasPassword),
    auth_method: authMethod,
    ultimo_acceso: coreUser.updatedAt || null,
  };
}

export class AuthClient {
  public static async fetchSession(): Promise<SsoSessionState> {
    const coreApiUrl = getCoreApiUrl();
    const res = await fetch(`${coreApiUrl}/auth/me`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });

    const data = (await res.json()) as Partial<CoreMeResponse> & {
      error?: string;
      message?: string;
      detail?: string;
    };

    if (!res.ok || !data.user) {
      throw new Error(
        data.error || data.message || data.detail || "Sesión SSO inválida o expirada."
      );
    }

    const authMethod = data.authMethod === "google" ? "google" : "password";
    const permissions = Array.isArray(data.permissions)
      ? data.permissions.filter((p): p is string => typeof p === "string")
      : [];

    return {
      user: mapCoreUserToAuthUser(data.user, authMethod),
      permissions,
      authMethod,
    };
  }

  public static async logout(): Promise<void> {
    const coreApiUrl = getCoreApiUrl();
    await fetch(`${coreApiUrl}/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
  }

  public static async setPassword(payload: SetPasswordPayload): Promise<SsoSessionState> {
    const coreApiUrl = getCoreApiUrl();
    const res = await fetch(`${coreApiUrl}/auth/set-password`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        newPassword: payload.password,
        confirmPassword: payload.confirm_password,
        currentPassword: payload.current_password,
      }),
    });

    const data = (await res.json()) as Partial<CoreMeResponse> & {
      error?: string;
      message?: string;
      detail?: string;
    };

    if (!res.ok || !data.user) {
      throw new Error(
        data.error || data.message || data.detail || "Error configurando contraseña."
      );
    }

    const authMethod = data.authMethod === "google" ? "google" : "password";
    const permissions = Array.isArray(data.permissions)
      ? data.permissions.filter((p): p is string => typeof p === "string")
      : [];

    return {
      user: mapCoreUserToAuthUser(data.user, authMethod),
      permissions,
      authMethod,
    };
  }
}
