/**
 * Capa de Infraestructura: Cliente REST de Autenticación para el Frontend Next.js.
 * Coordina las llamadas hacia el Backend Node.js TS Gateway (puerto 4000).
 */
import { AuthConfig, AuthUser, LoginResponse, SetPasswordPayload } from "@/domain/authTypes";

const NODE_API_BASE =
  process.env.NEXT_PUBLIC_NODE_API_URL?.replace(/\/+$/, "") || "http://127.0.0.1:4000/api";

export const AUTH_TOKEN_STORAGE_KEY = "ans_simulador_cctv_auth_token";

export class AuthClient {
  public static async fetchConfig(): Promise<AuthConfig> {
    try {
      const res = await fetch(`${NODE_API_BASE}/auth/config`, { cache: "no-store" });
      if (!res.ok) {
        return {
          google_enabled: true,
          allowed_domains: ["anscomunicaciones.com.co", "ansenergia.com.co"],
        };
      }
      return (await res.json()) as AuthConfig;
    } catch {
      return {
        google_enabled: true,
        allowed_domains: ["anscomunicaciones.com.co", "ansenergia.com.co"],
      };
    }
  }

  public static getGoogleLoginUrl(origin?: string): string {
    const effectiveOrigin = origin || (typeof window !== "undefined" ? window.location.origin : "");
    const params = new URLSearchParams();
    if (effectiveOrigin) {
      params.set("origin", effectiveOrigin);
    }
    const query = params.toString();
    return `${NODE_API_BASE}/auth/google/login${query ? `?${query}` : ""}`;
  }

  public static async loginWithPassword(email: string, password: string): Promise<LoginResponse> {
    const res = await fetch(`${NODE_API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Error al iniciar sesión con credenciales corporativas.");
    }
    return data as LoginResponse;
  }

  public static async fetchCurrentUser(token: string): Promise<AuthUser> {
    const res = await fetch(`${NODE_API_BASE}/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Sesión inválida o expirada.");
    }
    return data as AuthUser;
  }

  public static async setPassword(
    payload: SetPasswordPayload,
    token: string
  ): Promise<LoginResponse> {
    const res = await fetch(`${NODE_API_BASE}/auth/set-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Error configurando contraseña.");
    }
    return data as LoginResponse;
  }
}
