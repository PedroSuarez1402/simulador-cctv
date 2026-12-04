/**
 * Capa de Infraestructura - Seguridad: ShadowUserSyncService
 * Garantiza mediante upsert por `email` (con caché en memoria por sesión) que todo
 * usuario autenticado en `ans-core` cuente con su registro espejo en `ans_cctv.usuarios`,
 * preservando el `id` (`BigInt`) histórico para no romper llaves foráneas de proyectos.
 */
import { normalizeEmail } from "../../domain/entities/Usuario";
import { PrismaUserRepository } from "../repositories/PrismaUserRepository";

interface CachedShadowUser {
  id: bigint;
  email: string;
  nombre: string;
  expiresAt: number;
}

const SHADOW_SYNC_CACHE_TTL_MS = 5 * 60 * 1000;

export class ShadowUserSyncService {
  private readonly cache = new Map<string, CachedShadowUser>();
  private readonly inFlight = new Map<string, Promise<CachedShadowUser>>();

  constructor(private readonly userRepo = new PrismaUserRepository()) {}

  public async resolveLocalUser(input: {
    email: string;
    fullName?: string;
    avatarUrl?: string | null;
  }): Promise<{ id: bigint; email: string; nombre: string }> {
    const cleanEmail = normalizeEmail(input.email);
    const now = Date.now();
    const cached = this.cache.get(cleanEmail);

    if (cached && cached.expiresAt > now) {
      return {
        id: cached.id,
        email: cached.email,
        nombre: cached.nombre,
      };
    }

    const pending = this.inFlight.get(cleanEmail);
    if (pending) {
      const resolved = await pending;
      return { id: resolved.id, email: resolved.email, nombre: resolved.nombre };
    }

    const syncPromise = this.userRepo
      .upsertShadowSsoUser({
        email: cleanEmail,
        fullName: input.fullName,
        avatarUrl: input.avatarUrl,
      })
      .then((user) => {
        const entry: CachedShadowUser = {
          id: BigInt(user.id),
          email: user.email,
          nombre: user.nombre,
          expiresAt: Date.now() + SHADOW_SYNC_CACHE_TTL_MS,
        };
        this.cache.set(cleanEmail, entry);
        return entry;
      })
      .finally(() => {
        if (this.inFlight.get(cleanEmail) === syncPromise) {
          this.inFlight.delete(cleanEmail);
        }
      });

    this.inFlight.set(cleanEmail, syncPromise);
    const resolved = await syncPromise;
    return {
      id: resolved.id,
      email: resolved.email,
      nombre: resolved.nombre,
    };
  }
}
