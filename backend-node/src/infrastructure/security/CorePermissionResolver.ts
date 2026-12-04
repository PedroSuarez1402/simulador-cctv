/**
 * Capa de Infraestructura - Seguridad: CorePermissionResolver
 * Resuelve los permisos activos en tiempo real de un usuario autenticado en `ans-core`:
 * - Si `REDIS_URL` está configurado y conectado: lee `rbac:role:{roleId}` y escucha
 *   invalidaciones en el canal `ans:rbac:invalidated` (devolviendo `[]` si el rol está inactivo).
 * - Si Redis no está disponible (desarrollo local en Laragon o cache miss): consulta
 *   `GET ${ANS_CORE_API_URL}/auth/me` reenviando el token/cookie con micro-caché de 5 s.
 */
import Redis from "ioredis";
import { CoreSsoClaims } from "./CoreJwtVerifierAdapter";

const RBAC_INVALIDATION_CHANNEL = "ans:rbac:invalidated";
const HTTP_MICRO_CACHE_TTL_MS = 5_000;
const REDIS_LOCAL_CACHE_TTL_MS = 30_000;

interface RedisRoleCacheEntry {
  status: boolean;
  permissions: string[];
  expiresAt: number;
}

interface HttpMeCacheEntry {
  permissions: string[];
  userStatus: boolean;
  fullName?: string;
  avatarUrl?: string | null;
  expiresAt: number;
}

interface CoreMeApiResponse {
  user?: {
    id?: string;
    email?: string;
    fullName?: string;
    avatarUrl?: string | null;
    status?: boolean;
  };
  permissions?: unknown;
}

export interface ResolvedCoreAccess {
  permissions: string[];
  userStatus: boolean;
  fullName?: string;
  avatarUrl?: string | null;
}

export class CoreAuthSessionError extends Error {
  public readonly statusCode = 401;

  constructor(message: string) {
    super(message);
    this.name = "CoreAuthSessionError";
  }
}

export class CorePermissionResolver {
  private readonly coreApiUrl: string;
  private readonly redisRoleCache = new Map<number, RedisRoleCacheEntry>();
  private readonly httpMeCache = new Map<string, HttpMeCacheEntry>();
  private readonly inFlightMe = new Map<string, Promise<ResolvedCoreAccess>>();
  private redisClient: Redis | null = null;
  private redisSubscriber: Redis | null = null;
  private redisAvailable = false;
  private fallbackLogged = false;
  private initializationPromise: Promise<void> | null = null;

  constructor(
    redisUrl = process.env.REDIS_URL || "",
    coreApiUrl = process.env.ANS_CORE_API_URL || "http://localhost:4100/api/core"
  ) {
    this.coreApiUrl = coreApiUrl.trim().replace(/\/+$/, "");
    const trimmedRedis = redisUrl.trim();
    if (trimmedRedis) {
      this.initializationPromise = this.connectRedis(trimmedRedis);
    } else {
      this.logFallback("REDIS_URL vacío; resolviendo permisos vía /auth/me (micro-caché 5s).");
    }
  }

  public async resolveAccess(claims: CoreSsoClaims, rawToken: string): Promise<ResolvedCoreAccess> {
    await this.ensureInitialized();

    if (this.redisAvailable && this.redisClient && claims.roleId > 0) {
      const fromRedis = await this.readRoleFromRedis(claims.roleId);
      if (fromRedis !== null) {
        return {
          permissions: fromRedis.status ? fromRedis.permissions : [],
          userStatus: true,
        };
      }
    }

    return this.resolveViaCoreMe(claims.sub, rawToken);
  }

  public async close(): Promise<void> {
    this.redisAvailable = false;
    if (this.redisSubscriber) {
      this.redisSubscriber.disconnect();
      this.redisSubscriber = null;
    }
    if (this.redisClient) {
      this.redisClient.disconnect();
      this.redisClient = null;
    }
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initializationPromise) {
      await this.initializationPromise;
    }
  }

  private async readRoleFromRedis(
    roleId: number
  ): Promise<{ status: boolean; permissions: string[] } | null> {
    const now = Date.now();
    const localHit = this.redisRoleCache.get(roleId);
    if (localHit && localHit.expiresAt > now) {
      return { status: localHit.status, permissions: localHit.permissions };
    }

    if (!this.redisClient) return null;

    try {
      const raw = await this.redisClient.get(`rbac:role:${roleId}`);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as { status?: unknown; permissions?: unknown };
      if (typeof parsed.status !== "boolean" || !Array.isArray(parsed.permissions)) {
        return null;
      }

      const permissions = parsed.permissions.filter((p): p is string => typeof p === "string");
      this.redisRoleCache.set(roleId, {
        status: parsed.status,
        permissions,
        expiresAt: now + REDIS_LOCAL_CACHE_TTL_MS,
      });
      return { status: parsed.status, permissions };
    } catch {
      this.switchToFallback("Error leyendo Redis; degradando resolución RBAC a /auth/me.");
      return null;
    }
  }

  private async resolveViaCoreMe(coreUserId: string, rawToken: string): Promise<ResolvedCoreAccess> {
    const now = Date.now();
    const cached = this.httpMeCache.get(coreUserId);
    if (cached && cached.expiresAt > now) {
      return {
        permissions: cached.userStatus ? cached.permissions : [],
        userStatus: cached.userStatus,
        fullName: cached.fullName,
        avatarUrl: cached.avatarUrl,
      };
    }

    const pending = this.inFlightMe.get(coreUserId);
    if (pending) {
      return pending;
    }

    const fetchPromise = this.fetchAndCacheCoreMe(coreUserId, rawToken).finally(() => {
      if (this.inFlightMe.get(coreUserId) === fetchPromise) {
        this.inFlightMe.delete(coreUserId);
      }
    });
    this.inFlightMe.set(coreUserId, fetchPromise);
    return fetchPromise;
  }

  private async fetchAndCacheCoreMe(
    coreUserId: string,
    rawToken: string
  ): Promise<ResolvedCoreAccess> {
    const now = Date.now();

    const endpoint = `${this.coreApiUrl}/auth/me`;
    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${rawToken}`,
          Cookie: `ans_access_token=${rawToken}`,
        },
        cache: "no-store",
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new CoreAuthSessionError(
        `No se pudo validar permisos en ans-core (${endpoint}): ${detail}`
      );
    }

    if (res.status === 401) {
      this.httpMeCache.delete(coreUserId);
      throw new CoreAuthSessionError("Sesión SSO inválida o revocada en ans-core.");
    }

    if (!res.ok) {
      throw new CoreAuthSessionError(
        `Error consultando permisos activos en ans-core (HTTP ${res.status}).`
      );
    }

    const data = (await res.json()) as CoreMeApiResponse;
    const userStatus = data.user?.status !== false;
    const permissions =
      userStatus && Array.isArray(data.permissions)
        ? data.permissions.filter((p): p is string => typeof p === "string")
        : [];

    const entry: HttpMeCacheEntry = {
      permissions,
      userStatus,
      fullName: typeof data.user?.fullName === "string" ? data.user.fullName : undefined,
      avatarUrl: data.user?.avatarUrl ?? null,
      expiresAt: now + HTTP_MICRO_CACHE_TTL_MS,
    };
    this.httpMeCache.set(coreUserId, entry);

    return {
      permissions: entry.permissions,
      userStatus: entry.userStatus,
      fullName: entry.fullName,
      avatarUrl: entry.avatarUrl,
    };
  }

  private async connectRedis(url: string): Promise<void> {
    const client = new Redis(url, {
      lazyConnect: true,
      connectTimeout: 1500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    client.on("error", () => {
      this.switchToFallback("Redis no disponible; usando fallback /auth/me (5s).");
    });

    try {
      await client.connect();
      await client.ping();
      this.redisClient = client;
      this.redisAvailable = true;
      await this.setupSubscriber(url);
      console.info("[CorePermissionResolver] Conectado a Redis RBAC + Pub/Sub.");
    } catch {
      client.disconnect();
      this.switchToFallback("Redis no disponible en entorno local; usando /auth/me (5s).");
    }
  }

  private async setupSubscriber(url: string): Promise<void> {
    const subscriber = new Redis(url, {
      lazyConnect: true,
      connectTimeout: 1500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    subscriber.on("error", () => {
      // Fallback HTTP /auth/me ya protege las lecturas si Redis cae
    });

    try {
      await subscriber.connect();
      await subscriber.subscribe(RBAC_INVALIDATION_CHANNEL);
      subscriber.on("message", (_channel, message) => {
        try {
          const parsed = JSON.parse(message) as { roleId?: unknown };
          if (typeof parsed.roleId === "number") {
            this.redisRoleCache.delete(parsed.roleId);
          }
        } catch {
          // Ignorar mensajes malformados
        }
      });
      this.redisSubscriber = subscriber;
    } catch {
      subscriber.disconnect();
    }
  }

  private switchToFallback(reason: string): void {
    this.redisAvailable = false;
    this.logFallback(reason);
  }

  private logFallback(message: string): void {
    if (!this.fallbackLogged) {
      this.fallbackLogged = true;
      console.info(`[CorePermissionResolver] ${message}`);
    }
  }
}
