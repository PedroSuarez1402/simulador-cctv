/**
 * Capa de Dominio: Entidad y tipos para el módulo de Autenticación Corporativa Híbrida.
 * Define la estructura del usuario corporativo, normalización y validación estricta de dominios.
 */

export interface Usuario {
  id: bigint | number;
  coreUserId: string | null;
  email: string;
  nombre: string;
  fotoUrl: string | null;
  cargo: string | null;
  isActive: boolean;
  googleSub: string | null;
  passwordHash: string | null;
  ultimoAcceso: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPublic {
  id: number;
  email: string;
  nombre: string;
  foto_url: string | null;
  cargo: string | null;
  has_password: boolean;
  auth_method: string;
  ultimo_acceso: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: "bearer";
  auth_method: string;
  requires_password_setup: boolean;
  user: UserPublic;
}

export interface AuthConfigResponse {
  google_enabled: boolean;
  allowed_domains: string[];
}

export interface GoogleOAuthProfile {
  email: string;
  name: string;
  picture: string | null;
  sub: string;
}

export interface DirectoryUserEntry {
  email: string;
  nombre: string | null;
  foto_url: string | null;
  cargo: string | null;
  suspended: boolean;
}

export class CorporateDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CorporateDomainError";
  }
}

export class AccountSuspendedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountSuspendedError";
  }
}

/**
 * Normaliza un correo corporativo eliminando espacios en blanco y forzando minúsculas.
 */
export function normalizeEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

/**
 * Valida que el correo pertenezca exclusivamente a la lista blanca de dominios corporativos autorizados.
 * Dominios por defecto: @anscomunicaciones.com.co y @ansenergia.com.co.
 * Lanza CorporateDomainError si no pertenece a la lista blanca.
 */
export function validateCorporateDomain(
  email: string,
  allowedDomains: string[] = ["anscomunicaciones.com.co", "ansenergia.com.co"]
): string {
  const cleanEmail = normalizeEmail(email);

  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new CorporateDomainError("Formato de correo electrónico inválido.");
  }

  const domain = cleanEmail.split("@").pop() || "";
  const normalizedAllowed = allowedDomains.map((d) => d.trim().toLowerCase().replace(/^@/, ""));

  if (!normalizedAllowed.includes(domain)) {
    throw new CorporateDomainError(
      "Acceso restringido: la cuenta no pertenece a un dominio corporativo autorizado"
    );
  }

  return cleanEmail;
}

/**
 * Mapea una entidad Usuario interna al formato público seguro UserPublic.
 */
export function toUserPublic(user: Usuario, authMethod = "password"): UserPublic {
  return {
    id: typeof user.id === "bigint" ? Number(user.id) : Number(user.id || 0),
    email: user.email,
    nombre: user.nombre,
    foto_url: user.fotoUrl,
    cargo: user.cargo,
    has_password: Boolean(user.passwordHash),
    auth_method: authMethod,
    ultimo_acceso: user.ultimoAcceso ? user.ultimoAcceso.toISOString() : null,
  };
}
