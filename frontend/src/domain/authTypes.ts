/**
 * Tipos de Dominio para el Módulo de Autenticación Corporativa Híbrida (Frontend).
 */

export interface AuthUser {
  id: number;
  email: string;
  nombre: string;
  foto_url: string | null;
  cargo: string | null;
  has_password: boolean;
  auth_method: string;
  ultimo_acceso: string | null;
}

export interface AuthConfig {
  google_enabled: boolean;
  allowed_domains: string[];
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  auth_method: string;
  requires_password_setup: boolean;
  user: AuthUser;
}

export interface SetPasswordPayload {
  password: string;
  confirm_password: string;
  current_password?: string;
}
