/**
 * Capa de Infraestructura: Repositorio Prisma ORM para Usuarios Corporativos (Tabla 'usuarios').
 * Persistencia normalizada en MySQL con soporte para auto-aprovisionamiento JIT y fallback en memoria si la BD está offline.
 */
import { PrismaClient } from "@prisma/client";
import {
  DirectoryUserEntry,
  GoogleOAuthProfile,
  normalizeEmail,
  Usuario,
} from "../../domain/entities/Usuario";

const prisma = new PrismaClient();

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

  private mapToDomain(record: {
    id: bigint;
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
