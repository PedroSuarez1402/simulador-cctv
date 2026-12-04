/**
 * Tipos de Dominio para el Módulo de Autenticación SSO y Permisos RBAC (Frontend).
 * Regla de Oro RBAC: toda restricción visual/funcional se evalúa exclusivamente
 * por permisos (`CCTV_PERMISSIONS`), nunca por nombres de rol.
 */

export const CCTV_PERMISSIONS = {
  MODULE_ACCESS: "cctv.module.access",
  CAMERAS_MANAGE: "cctv.cameras.manage",
  OBJECTS3D_MANAGE: "cctv.objects3d.manage",
  REPORTS_EXPORT: "cctv.reports.export",
} as const;

export type CctvPermission = (typeof CCTV_PERMISSIONS)[keyof typeof CCTV_PERMISSIONS];

export interface AuthUser {
  id: string;
  email: string;
  nombre: string;
  foto_url: string | null;
  cargo: string | null;
  has_password: boolean;
  auth_method: string;
  ultimo_acceso: string | null;
}

export interface CoreRoleSummary {
  id: number;
  name: string;
  description: string | null;
  status: boolean;
}

export interface CorePublicUserDto {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  status: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
  role?: CoreRoleSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface CoreMeResponse {
  user: CorePublicUserDto;
  permissions: string[];
  authMethod: "password" | "google";
}

export interface SsoSessionState {
  user: AuthUser;
  permissions: string[];
  authMethod: "password" | "google";
}

export interface SetPasswordPayload {
  password: string;
  confirm_password: string;
  current_password?: string;
}
