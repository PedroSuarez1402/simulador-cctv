/**
 * Capa de Infraestructura: Adaptador para el Directorio Interno Google Workspace (Grupo ANS).
 * Implementa:
 * - Consulta HTTP al endpoint corporativo con TTL de caché en memoria de 10 minutos.
 * - Tolerancia a fallos: timeout estricto de 4.5 segundos y degradación elegante ante indisponibilidad.
 * - Extracción y normalización de: nombre completo, foto corporativa, cargo/departamento y estado de suspensión.
 */
import { DirectoryUserEntry, normalizeEmail } from "../../domain/entities/Usuario";

interface RawDirectoryEntry {
  primaryEmail?: string;
  email?: string;
  correo?: string;
  mail?: string;
  name?: {
    fullName?: string;
    givenName?: string;
    familyName?: string;
  } | string;
  fullName?: string;
  nombre_completo?: string;
  nombre?: string;
  thumbnailPhotoUrl?: string;
  photoUrl?: string;
  picture?: string;
  foto_url?: string;
  organizations?: Array<{
    title?: string;
    department?: string;
  }>;
  title?: string;
  cargo?: string;
  department?: string;
  orgUnitPath?: string;
  suspended?: boolean;
  archived?: boolean;
}

export class GoogleDirectoryAdapter {
  private static cacheExpiresAt = 0;
  private static cacheByEmail: Map<string, DirectoryUserEntry> = new Map();
  private static readonly CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
  private static readonly TIMEOUT_MS = 4500; // 4.5 segundos

  /**
   * Obtiene la información enriquecida del usuario desde el directorio corporativo o la caché.
   * Si la API externa tarda más de 4.5s o falla, retorna null para continuar con datos básicos de OIDC.
   */
  public static async fetchUserInfo(email: string): Promise<DirectoryUserEntry | null> {
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail) return null;

    const directoryUrl = (
      process.env.GOOGLE_DIRECTORY_API_URL ||
      "https://api.grupoans.com.co/api/google-directory/users/NmLj2RhDdnrXyybg"
    ).trim();

    if (!directoryUrl) return null;

    const now = Date.now();

    // 1. Verificar si la caché en memoria aún es válida
    if (now < this.cacheExpiresAt && this.cacheByEmail.size > 0) {
      const cached = this.cacheByEmail.get(cleanEmail);
      return cached ? { ...cached } : null;
    }

    // 2. Consultar el endpoint con timeout de 4.5s
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.TIMEOUT_MS);

      const response = await fetch(directoryUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!response.ok) {
        console.warn(
          `[GoogleDirectoryAdapter] API de Directorio respondió HTTP ${response.status}. Continuando con respaldo OIDC.`
        );
        return null;
      }

      const payload = await response.json();
      const entries = this.extractEntriesFromPayload(payload);

      const freshMap = new Map<string, DirectoryUserEntry>();
      for (const raw of entries) {
        const parsed = this.parseDirectoryEntry(raw);
        if (parsed && parsed.email) {
          freshMap.set(parsed.email, parsed);
        }
      }

      this.cacheByEmail = freshMap;
      this.cacheExpiresAt = Date.now() + this.CACHE_TTL_MS;

      const userEntry = freshMap.get(cleanEmail);
      return userEntry ? { ...userEntry } : null;
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[GoogleDirectoryAdapter] Falla o timeout (>4.5s) al consultar directorio corporativo (${errorMsg}). Continuando con respaldo OIDC.`
      );
      // Tolerancia a fallos: degradación elegante devolviendo null
      return null;
    }
  }

  /**
   * Extrae la lista de registros a partir de las variantes habituales del payload JSON.
   */
  private static extractEntriesFromPayload(payload: unknown): RawDirectoryEntry[] {
    if (Array.isArray(payload)) {
      return payload as RawDirectoryEntry[];
    }
    if (payload && typeof payload === "object") {
      const record = payload as Record<string, unknown>;
      for (const key of ["users", "data", "items", "results", "empleados"]) {
        const val = record[key];
        if (Array.isArray(val)) {
          return val as RawDirectoryEntry[];
        }
      }
    }
    return [];
  }

  /**
   * Parsea un registro individual del directorio Google Workspace.
   */
  private static parseDirectoryEntry(raw: RawDirectoryEntry): DirectoryUserEntry | null {
    const rawEmail = raw.primaryEmail || raw.email || raw.correo || raw.mail;
    if (!rawEmail || typeof rawEmail !== "string") return null;

    const email = normalizeEmail(rawEmail);

    // Extraer nombre completo
    let nombre: string | null = null;
    if (typeof raw.name === "object" && raw.name !== null) {
      nombre =
        raw.name.fullName ||
        `${raw.name.givenName || ""} ${raw.name.familyName || ""}`.trim() ||
        null;
    } else if (typeof raw.name === "string" && raw.name.trim()) {
      nombre = raw.name.trim();
    }
    if (!nombre) {
      nombre = raw.fullName || raw.nombre_completo || raw.nombre || null;
    }

    // Extraer foto corporativa
    const fotoUrl =
      raw.thumbnailPhotoUrl ||
      raw.photoUrl ||
      raw.picture ||
      raw.foto_url ||
      null;

    // Extraer cargo / departamento
    let cargo: string | null = null;
    if (Array.isArray(raw.organizations) && raw.organizations.length > 0) {
      const org = raw.organizations[0];
      const title = (org.title || "").trim();
      const dept = (org.department || "").trim();
      if (title && dept) {
        cargo = `${title} — ${dept}`;
      } else {
        cargo = title || dept || null;
      }
    }
    if (!cargo) {
      const singleCargo = raw.title || raw.cargo || raw.department || raw.orgUnitPath;
      if (singleCargo && typeof singleCargo === "string") {
        cargo = singleCargo.trim().replace(/^\/+/, "");
      }
    }

    const suspended = Boolean(raw.suspended === true || raw.archived === true);

    return {
      email,
      nombre: nombre ? nombre.trim().slice(0, 150) : null,
      foto_url: fotoUrl ? fotoUrl.trim().slice(0, 500) : null,
      cargo: cargo ? cargo.trim().slice(0, 120) : null,
      suspended,
    };
  }
}
