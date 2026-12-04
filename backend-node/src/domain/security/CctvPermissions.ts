/**
 * Capa de Dominio: Catálogo oficial de permisos RBAC del módulo Simulador CCTV.
 * Regla de Oro RBAC: toda autorización se evalúa por permisos, nunca por nombres de rol.
 */
export const CCTV_PERMISSIONS = {
  MODULE_ACCESS: "cctv.module.access",
  CAMERAS_MANAGE: "cctv.cameras.manage",
  OBJECTS3D_MANAGE: "cctv.objects3d.manage",
  REPORTS_EXPORT: "cctv.reports.export",
} as const;

export type CctvPermission = (typeof CCTV_PERMISSIONS)[keyof typeof CCTV_PERMISSIONS];
