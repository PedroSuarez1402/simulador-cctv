/**
 * Script de Migración Idempotente: ans_cctv.usuarios -> ans_core.users
 * Lee los usuarios existentes en Simulador CCTV y los crea en `ans_core.users`
 * conservando `full_name`, `avatar_url`, `google_id` y `password_hash` (scrypt$).
 * No sobrescribe usuarios ya existentes en `ans_core`.
 */
import "dotenv/config";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

interface CoreRoleRow {
  id: number;
  name: string;
}

interface CoreUserLookupRow {
  id: string;
}

function resolveAnsCoreDatabaseUrl(): string {
  const explicitUrl = (process.env.ANS_CORE_DATABASE_URL || "").trim();
  if (explicitUrl) {
    return explicitUrl;
  }

  const baseUrl = (process.env.DATABASE_URL || "").trim();
  if (!baseUrl) {
    throw new Error("DATABASE_URL no está definido en backend-node/.env");
  }

  const coreDbName = (process.env.ANS_CORE_DB_NAME || "ans_core").trim();
  const parsed = new URL(baseUrl);
  parsed.pathname = `/${coreDbName}`;
  return parsed.toString();
}

async function main(): Promise<void> {
  const cctvPrisma = new PrismaClient();
  const coreDatabaseUrl = resolveAnsCoreDatabaseUrl();
  const corePrisma = new PrismaClient({
    datasources: { db: { url: coreDatabaseUrl } },
  });

  const initialAdminEmail = (process.env.INITIAL_ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();

  try {
    const roles = await corePrisma.$queryRawUnsafe<CoreRoleRow[]>(
      "SELECT id, name FROM roles WHERE name IN (?, ?)",
      "Ingeniero Integral",
      "Super Admin"
    );

    const defaultRole = roles.find((r) => r.name === "Ingeniero Integral");
    const superAdminRole = roles.find((r) => r.name === "Super Admin");

    if (!defaultRole) {
      throw new Error(
        "No se encontró el rol 'Ingeniero Integral' en ans_core.roles. Ejecuta primero el seeder de ans-core."
      );
    }

    const localUsers = await cctvPrisma.usuario.findMany({
      orderBy: { id: "asc" },
    });

    let migratedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;

    console.info(
      `[migrate:users-core] Procesando ${localUsers.length} usuario(s) desde simulador-cctv hacia ans_core...`
    );

    for (const user of localUsers) {
      const cleanEmail = (user.email || "").trim().toLowerCase();
      if (!cleanEmail) {
        skippedCount++;
        continue;
      }

      try {
        const existingRows = await corePrisma.$queryRawUnsafe<CoreUserLookupRow[]>(
          "SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1",
          cleanEmail
        );

        if (existingRows.length > 0) {
          skippedCount++;
          continue;
        }

        let safeGoogleId: string | null = user.googleSub
          ? user.googleSub.trim().slice(0, 120)
          : null;

        if (safeGoogleId) {
          const googleConflict = await corePrisma.$queryRawUnsafe<CoreUserLookupRow[]>(
            "SELECT id FROM users WHERE google_id = ? LIMIT 1",
            safeGoogleId
          );
          if (googleConflict.length > 0) {
            safeGoogleId = null;
          }
        }

        const isInitialAdmin =
          Boolean(initialAdminEmail) &&
          cleanEmail === initialAdminEmail &&
          Boolean(superAdminRole);
        const assignedRoleId = isInitialAdmin && superAdminRole
          ? superAdminRole.id
          : defaultRole.id;

        const fullName = (user.nombre || cleanEmail.split("@")[0]).trim().slice(0, 150);
        const avatarUrl = user.fotoUrl ? user.fotoUrl.trim().slice(0, 500) : null;
        const passwordHash = user.passwordHash ? user.passwordHash.trim().slice(0, 255) : null;
        const statusFlag = user.isActive ? 1 : 0;
        const newCoreId = crypto.randomUUID();

        await corePrisma.$executeRawUnsafe(
          `INSERT INTO users (
            id, email, full_name, avatar_url, google_id, password_hash, status, role_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(3), NOW(3))`,
          newCoreId,
          cleanEmail,
          fullName,
          avatarUrl,
          safeGoogleId,
          passwordHash,
          statusFlag,
          assignedRoleId
        );

        migratedCount++;
      } catch (err) {
        errorCount++;
        console.error(
          `[migrate:users-core] Error migrando ${cleanEmail}:`,
          err instanceof Error ? err.message : err
        );
      }
    }

    console.info(
      `[migrate:users-core] Resumen -> Total: ${localUsers.length} | Migrados: ${migratedCount} | Existentes omitidos: ${skippedCount} | Errores: ${errorCount}`
    );

    if (errorCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    await cctvPrisma.$disconnect();
    await corePrisma.$disconnect();
  }
}

void main().catch((err) => {
  console.error("[migrate:users-core] Fallo crítico:", err);
  process.exit(1);
});
