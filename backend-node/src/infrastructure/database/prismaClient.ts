/**
 * Capa de Infraestructura: Instancia Singleton compartida de PrismaClient.
 * Evita la apertura de múltiples pools independientes hacia MySQL y configura
 * `connection_limit` y `pool_timeout` seguros para alta concurrencia.
 */
import { PrismaClient } from "@prisma/client";

function buildOptimizedDatabaseUrl(): string | undefined {
  const raw = (process.env.DATABASE_URL || "").trim();
  if (!raw) return undefined;

  try {
    const parsed = new URL(raw);
    if (!parsed.searchParams.has("connection_limit")) {
      parsed.searchParams.set(
        "connection_limit",
        (process.env.PRISMA_CONNECTION_LIMIT || "35").trim()
      );
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set(
        "pool_timeout",
        (process.env.PRISMA_POOL_TIMEOUT || "20").trim()
      );
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}

const optimizedUrl = buildOptimizedDatabaseUrl();

export const prisma = new PrismaClient(
  optimizedUrl ? { datasources: { db: { url: optimizedUrl } } } : undefined
);
