/**
 * Capa de Infraestructura: Repositorio Prisma ORM para Usuarios Corporativos (Tabla 'usuarios').
 * Persistencia normalizada en MySQL con soporte para auto-aprovisionamiento JIT y fallback en memoria si la BD está offline.
 */
import { prisma } from "../database/prismaClient";
import {
  DirectoryUserEntry,
  GoogleOAuthProfile,
  normalizeEmail,
  Usuario,
} from "../../domain/entities/Usuario";

// Almacén en memoria de respaldo para ambientes de prueba sin MySQL activo
const inMemoryUsers: Map<string, Usuario> = new Map();
let mockIdCounter = 1n;

export class PrismaUserRepository {
  public async findByEmail(email: string): Promise<Usuario | null> {
    const cleanEmail = normalizeEmail(email);

    try {
      const record = await prisma.usuario.findUnique({
        where: { email: cleanEmail },
      });
      return record ? this.mapToDomain(record) : null;
    } catch (err) {
      console.warn(`[PrismaUserRepository] MySQL no disponible para findByEmail (${cleanEmail}). Usando almacén en memoria.`);
      return inMemoryUsers.get(cleanEmail) || null;
    }
  }

  public async findById(id: bigint | number): Promise<Usuario | null> {
    const targetBigInt = typeof id === "bigint" ? id : BigInt(id);

    try {
      const record = await prisma.usuario.findUnique({
        where: { id: targetBigInt },
      });
      return record ? this.mapToDomain(record) : null;
    } catch (err) {
      console.warn(`[PrismaUserRepository] MySQL no disponible para findById (${id}). Usando almacén en memoria.`);
      for (const u of inMemoryUsers.values()) {
        if (BigInt(u.id) === targetBigInt) return u;
      }
      return null;
    }
  }

  public async findByGoogleSub(sub: string): Promise<Usuario | null> {
    try {
      const record = await prisma.usuario.findUnique({
        where: { googleSub: sub },
      });
      return record ? this.mapToDomain(record) : null;
    } catch (err) {
      for (const u of inMemoryUsers.values()) {
        if (u.googleSub === sub) return u;
      }
      return null;
    }
  }

  /**
   * Auto-registro / aprovisionamiento Just-In-Time (JIT) del colaborador tras validar Google OIDC y Directorio.
   */
  public async upsertGoogleUser(
    profile: GoogleOAuthProfile,
    dirInfo: DirectoryUserEntry | null
  ): Promise<Usuario> {
    const cleanEmail = normalizeEmail(profile.email);
    const resolvedName =
      dirInfo?.nombre ||
      profile.name ||
      cleanEmail.split("@")[0].replace(/\./g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const resolvedPhoto = dirInfo?.foto_url || profile.picture || null;
    const resolvedCargo = dirInfo?.cargo || null;
    const now = new Date();

    try {
      const record = await prisma.usuario.upsert({
        where: { email: cleanEmail },
        update: {
          nombre: resolvedName.slice(0, 150),
          fotoUrl: resolvedPhoto ? resolvedPhoto.slice(0, 500) : undefined,
          cargo: resolvedCargo ? resolvedCargo.slice(0, 120) : undefined,
          googleSub: profile.sub,
          ultimoAcceso: now,
        },
        create: {
          email: cleanEmail,
          nombre: resolvedName.slice(0, 150),
          fotoUrl: resolvedPhoto ? resolvedPhoto.slice(0, 500) : null,
          cargo: resolvedCargo ? resolvedCargo.slice(0, 120) : null,
          googleSub: profile.sub,
          isActive: true,
          ultimoAcceso: now,
        },
      });

      const domainUser = this.mapToDomain(record);
      inMemoryUsers.set(cleanEmail, domainUser);
      return domainUser;
    } catch (err) {
      console.warn(
        `[PrismaUserRepository] Error o MySQL offline durante upsertGoogleUser (${cleanEmail}). Operando con almacén en memoria.`
      );

      let existing = inMemoryUsers.get(cleanEmail);
      if (!existing) {
        existing = {
          id: mockIdCounter++,
          coreUserId: null,
          email: cleanEmail,
          nombre: resolvedName.slice(0, 150),
          fotoUrl: resolvedPhoto,
          cargo: resolvedCargo,
          isActive: true,
          googleSub: profile.sub,
          passwordHash: null,
          ultimoAcceso: now,
          createdAt: now,
          updatedAt: now,
        };
      } else {
        existing.nombre = resolvedName.slice(0, 150);
        if (resolvedPhoto) existing.fotoUrl = resolvedPhoto;
        if (resolvedCargo) existing.cargo = resolvedCargo;
        existing.googleSub = profile.sub;
        existing.ultimoAcceso = now;
        existing.updatedAt = now;
      }

      inMemoryUsers.set(cleanEmail, existing);
      return existing;
    }
  }

  public async updatePassword(userId: bigint | number, passwordHash: string): Promise<Usuario> {
    const targetBigInt = typeof idOr(userId) === "bigint" ? (userId as bigint) : BigInt(userId);
    const now = new Date();

    try {
      const record = await prisma.usuario.update({
        where: { id: targetBigInt },
        data: {
          passwordHash,
          updatedAt: now,
        },
      });
      const domainUser = this.mapToDomain(record);
      inMemoryUsers.set(domainUser.email, domainUser);
      return domainUser;
    } catch (err) {
      for (const u of inMemoryUsers.values()) {
        if (BigInt(u.id) === targetBigInt) {
          u.passwordHash = passwordHash;
          u.updatedAt = now;
          return u;
        }
      }
      throw new Error(`Usuario con ID ${userId} no encontrado para actualizar contraseña.`);
    }
  }

  public async updateLastAccess(userId: bigint | number): Promise<void> {
    const targetBigInt = typeof userId === "bigint" ? userId : BigInt(userId);
    const now = new Date();

    try {
      await prisma.usuario.update({
        where: { id: targetBigInt },
        data: { ultimoAcceso: now },
      });
    } catch {
      for (const u of inMemoryUsers.values()) {
        if (BigInt(u.id) === targetBigInt) {
          u.ultimoAcceso = now;
          break;
        }
      }
    }
  }

  /**
   * Sincronización espejo (JIT Shadow Sync) por `coreUserId` inmutable (`sub` de `ans-core`)
   * con respaldo de vinculación automática por `email` para usuarios históricos.
   * Preserva el `id` existente en `usuarios` aunque el correo o nombre cambien en `ans-core`.
   */
  public async upsertShadowSsoUser(input: {
    coreUserId?: string | null;
    email: string;
    fullName?: string;
    avatarUrl?: string | null;
  }): Promise<Usuario> {
    const cleanEmail = normalizeEmail(input.email);
    const cleanCoreUserId = input.coreUserId?.trim().slice(0, 64) || null;
    const fallbackName = cleanEmail
      .split("@")[0]
      .replace(/\./g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const trimmedName = input.fullName?.trim();
    const resolvedName = (trimmedName || fallbackName).slice(0, 150);
    const resolvedAvatar = input.avatarUrl ? input.avatarUrl.trim().slice(0, 500) : undefined;
    const now = new Date();

    const buildUpdateData = (includeCoreId: boolean, includeEmail: boolean) => ({
      ultimoAcceso: now,
      ...(includeCoreId && cleanCoreUserId ? { coreUserId: cleanCoreUserId } : {}),
      ...(includeEmail ? { email: cleanEmail } : {}),
      ...(trimmedName ? { nombre: resolvedName } : {}),
      ...(resolvedAvatar ? { fotoUrl: resolvedAvatar } : {}),
    });

    const syncInPrisma = async (): Promise<Usuario> => {
      if (cleanCoreUserId) {
        const byCore = await prisma.usuario.findUnique({ where: { coreUserId: cleanCoreUserId } });
        if (byCore) {
          const updated = await prisma.usuario.update({
            where: { id: byCore.id },
            data: buildUpdateData(false, byCore.email !== cleanEmail),
          });
          return this.mapToDomain(updated);
        }
      }

      const byEmail = await prisma.usuario.findUnique({ where: { email: cleanEmail } });
      if (byEmail) {
        const shouldLinkCore = Boolean(cleanCoreUserId && !byEmail.coreUserId);
        const updated = await prisma.usuario.update({
          where: { id: byEmail.id },
          data: buildUpdateData(shouldLinkCore, false),
        });
        return this.mapToDomain(updated);
      }

      const created = await prisma.usuario.create({
        data: {
          coreUserId: cleanCoreUserId,
          email: cleanEmail,
          nombre: resolvedName,
          fotoUrl: resolvedAvatar ?? null,
          isActive: true,
          ultimoAcceso: now,
        },
      });
      return this.mapToDomain(created);
    };

    try {
      let domainUser: Usuario;
      try {
        domainUser = await syncInPrisma();
      } catch (err) {
        const code = typeof err === "object" && err !== null && "code" in err ? String((err as { code?: unknown }).code) : "";
        if (code === "P2002") {
          domainUser = await syncInPrisma();
        } else {
          throw err;
        }
      }
      inMemoryUsers.set(domainUser.email, domainUser);
      return domainUser;
    } catch {
      console.warn(
        `[PrismaUserRepository] MySQL offline durante upsertShadowSsoUser (${cleanEmail}). Usando memoria.`
      );
      let existing: Usuario | undefined;
      if (cleanCoreUserId) {
        for (const u of inMemoryUsers.values()) {
          if (u.coreUserId === cleanCoreUserId) { existing = u; break; }
        }
      }
      if (!existing) existing = inMemoryUsers.get(cleanEmail);
      if (!existing) {
        existing = {
          id: mockIdCounter++,
          coreUserId: cleanCoreUserId,
          email: cleanEmail,
          nombre: resolvedName,
          fotoUrl: resolvedAvatar ?? null,
          cargo: null,
          isActive: true,
          googleSub: null,
          passwordHash: null,
          ultimoAcceso: now,
          createdAt: now,
          updatedAt: now,
        };
      } else {
        if (existing.email !== cleanEmail) {
          inMemoryUsers.delete(existing.email);
          existing.email = cleanEmail;
        }
        if (cleanCoreUserId && !existing.coreUserId) existing.coreUserId = cleanCoreUserId;
        if (trimmedName) existing.nombre = resolvedName;
        if (resolvedAvatar) existing.fotoUrl = resolvedAvatar;
        existing.ultimoAcceso = now;
        existing.updatedAt = now;
      }
      inMemoryUsers.set(cleanEmail, existing);
      return existing;
    }
  }

  private mapToDomain(record: {
    id: bigint;
    coreUserId?: string | null;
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
  }): Usuario {
    return {
      id: record.id,
      coreUserId: record.coreUserId ?? null,
      email: record.email,
      nombre: record.nombre,
      fotoUrl: record.fotoUrl,
      cargo: record.cargo,
      isActive: record.isActive,
      googleSub: record.googleSub,
      passwordHash: record.passwordHash,
      ultimoAcceso: record.ultimoAcceso,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}

function idOr(id: bigint | number): bigint {
  return typeof id === "bigint" ? id : BigInt(id);
}
