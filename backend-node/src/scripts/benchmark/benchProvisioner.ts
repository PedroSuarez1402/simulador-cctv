/**
 * Provisión y limpieza estricta de usuarios sintéticos (`perf-bench-*@grupoans.local`)
 * y proyectos (`[PERF-BENCH]%`) en `ans_core` y `ans_cctv`.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { b64urlEncode } from "../../infrastructure/security/CryptoSecurity";
import {
  PERF_BENCH_EMAIL_DOMAIN,
  PERF_BENCH_EMAIL_PREFIX,
  PERF_BENCH_PROJECT_PREFIX,
  VirtualUserSession,
} from "./benchTypes";

interface RoleLookupRow {
  id: number;
  name: string;
}

interface PermissionLookupRow {
  name: string;
}

function resolveAnsCoreDbUrl(): string {
  const explicit = (process.env.ANS_CORE_DATABASE_URL || "").trim();
  if (explicit) return explicit;
  const base = (process.env.DATABASE_URL || "").trim();
  if (!base) throw new Error("DATABASE_URL no definido en backend-node/.env");
  const parsed = new URL(base);
  parsed.pathname = `/${(process.env.ANS_CORE_DB_NAME || "ans_core").trim()}`;
  return parsed.toString();
}

function signRs256Jwt(
  payload: Record<string, unknown>,
  privateKeyPem: string
): string {
  const header = { alg: "RS256", typ: "JWT" };
  const headerB64 = b64urlEncode(Buffer.from(JSON.stringify(header)));
  const payloadB64 = b64urlEncode(Buffer.from(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKeyPem);

  return `${signingInput}.${b64urlEncode(signature)}`;
}

export class BenchmarkProvisioner {
  private readonly cctvPrisma = new PrismaClient();
  private readonly corePrisma = new PrismaClient({
    datasources: { db: { url: resolveAnsCoreDbUrl() } },
  });
  private readonly privateKeyPem: string;

  constructor(
    ansCorePrivateKeyPath = path.resolve(
      __dirname,
      "../../../../../ans-core/backend/keys/private.pem"
    )
  ) {
    this.privateKeyPem = fs.readFileSync(ansCorePrivateKeyPath, "utf8");
  }

  public async getMysqlMaxConnections(): Promise<number> {
    const rows = await this.cctvPrisma.$queryRawUnsafe<Array<{ Value: string }>>(
      "SHOW VARIABLES LIKE 'max_connections'"
    );
    return Number(rows[0]?.Value || 0);
  }

  public async provisionWaveUsers(
    waveTag: string,
    count: number
  ): Promise<VirtualUserSession[]> {
    const roleRows = await this.corePrisma.$queryRawUnsafe<RoleLookupRow[]>(
      "SELECT id, name FROM roles WHERE name = ? LIMIT 1",
      "Ingeniero Integral"
    );
    if (roleRows.length === 0) {
      throw new Error("Rol 'Ingeniero Integral' no encontrado en ans_core.roles.");
    }
    const roleId = roleRows[0].id;

    const permRows = await this.corePrisma.$queryRawUnsafe<PermissionLookupRow[]>(
      `SELECT p.name FROM permissions p
       INNER JOIN role_has_permission rp ON rp.permission_id = p.id
       WHERE rp.role_id = ?`,
      roleId
    );
    const permissions = permRows.map((p) => p.name);

    const sessions: VirtualUserSession[] = [];
    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + 3600;
    const batchValues: Array<string | number> = [];
    const placeholders: string[] = [];

    for (let i = 1; i <= count; i++) {
      const id = crypto.randomUUID();
      const email = `${PERF_BENCH_EMAIL_PREFIX}${waveTag}-${String(i).padStart(3, "0")}@${PERF_BENCH_EMAIL_DOMAIN}`;
      const fullName = `Ingeniero Bench ${waveTag}-${i}`;
      const token = signRs256Jwt(
        {
          sub: id,
          email,
          roleId,
          authMethod: "password",
          permissions,
          iss: "ans-core",
          iat: nowSec,
          exp: expSec,
        },
        this.privateKeyPem
      );

      sessions.push({ index: i, coreUserId: id, email, fullName, token });
      placeholders.push("(?, ?, ?, NULL, NULL, NULL, 1, ?, NOW(3), NOW(3))");
      batchValues.push(id, email, fullName, roleId);
    }

    const chunkSize = 100;
    for (let offset = 0; offset < sessions.length; offset += chunkSize) {
      const slicePlaceholders = placeholders.slice(offset, offset + chunkSize);
      const sliceValues = batchValues.slice(offset * 4, (offset + chunkSize) * 4);
      await this.corePrisma.$executeRawUnsafe(
        `INSERT INTO users (
          id, email, full_name, avatar_url, google_id, password_hash, status, role_id, created_at, updated_at
        ) VALUES ${slicePlaceholders.join(", ")}`,
        ...sliceValues
      );
    }

    return sessions;
  }

  public async cleanupAllSyntheticData(): Promise<{
    deletedProjects: number;
    deletedCctvUsers: number;
    deletedCoreUsers: number;
  }> {
    const emailPattern = `${PERF_BENCH_EMAIL_PREFIX}%@${PERF_BENCH_EMAIL_DOMAIN}`;
    const projectPattern = `${PERF_BENCH_PROJECT_PREFIX}%`;

    const deletedProjects = await this.cctvPrisma.$executeRawUnsafe(
      "DELETE FROM projects WHERE name LIKE ?",
      projectPattern
    );

    const deletedCctvUsers = await this.cctvPrisma.$executeRawUnsafe(
      "DELETE FROM usuarios WHERE email LIKE ?",
      emailPattern
    );

    const deletedCoreUsers = await this.corePrisma.$executeRawUnsafe(
      "DELETE FROM users WHERE email LIKE ?",
      emailPattern
    );

    return {
      deletedProjects: Number(deletedProjects),
      deletedCctvUsers: Number(deletedCctvUsers),
      deletedCoreUsers: Number(deletedCoreUsers),
    };
  }

  public async verifyZeroResidualSyntheticData(): Promise<{
    residualProjects: number;
    residualCctvUsers: number;
    residualCoreUsers: number;
  }> {
    const emailPattern = `${PERF_BENCH_EMAIL_PREFIX}%@${PERF_BENCH_EMAIL_DOMAIN}`;
    const projectPattern = `${PERF_BENCH_PROJECT_PREFIX}%`;

    const [projRows, cctvRows, coreRows] = await Promise.all([
      this.cctvPrisma.$queryRawUnsafe<Array<{ cnt: bigint }>>(
        "SELECT COUNT(*) AS cnt FROM projects WHERE name LIKE ?",
        projectPattern
      ),
      this.cctvPrisma.$queryRawUnsafe<Array<{ cnt: bigint }>>(
        "SELECT COUNT(*) AS cnt FROM usuarios WHERE email LIKE ?",
        emailPattern
      ),
      this.corePrisma.$queryRawUnsafe<Array<{ cnt: bigint }>>(
        "SELECT COUNT(*) AS cnt FROM users WHERE email LIKE ?",
        emailPattern
      ),
    ]);

    return {
      residualProjects: Number(projRows[0]?.cnt ?? 0),
      residualCctvUsers: Number(cctvRows[0]?.cnt ?? 0),
      residualCoreUsers: Number(coreRows[0]?.cnt ?? 0),
    };
  }

  public async disconnect(): Promise<void> {
    await this.cctvPrisma.$disconnect();
    await this.corePrisma.$disconnect();
  }
}
