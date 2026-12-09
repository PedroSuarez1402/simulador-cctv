/**
 * Patrón Estructural: Adapter (refactoring.guru/design-patterns/adapter)
 * Responsabilidad Única (SRP): Persistir planos arquitectónicos 2D (.png / .jpg / .webp)
 * en disco local (`backend-node/uploads/floorplans/`) validando magic bytes binarios,
 * evitando inflado Base64 en MySQL y respaldos lentos.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

export const MAX_FLOORPLAN_BYTES = 50 * 1024 * 1024; // 50 MB binarios puros

export class FloorplanValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "FloorplanValidationError";
  }
}

export interface StoredFloorplanAsset {
  fileName: string;
  relativeUrl: string;
  sizeBytes: number;
}

export interface ResolvedFloorplanStorage {
  storedUrl: string | null;
  createdRelativeUrl: string | null;
}

export class FloorplanStorageAdapter {
  private static readonly uploadsDir = path.resolve(
    __dirname,
    "../../../uploads/floorplans"
  );

  public static getUploadsDir(): string {
    if (!fs.existsSync(FloorplanStorageAdapter.uploadsDir)) {
      fs.mkdirSync(FloorplanStorageAdapter.uploadsDir, { recursive: true });
    }
    return FloorplanStorageAdapter.uploadsDir;
  }

  public static isBase64ImageDataUrl(value?: string | null): boolean {
    return typeof value === "string" && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(value.trim());
  }

  public static extractRelativeFloorplanPath(url?: string | null): string | null {
    if (!url || typeof url !== "string") return null;
    const match = url
      .trim()
      .match(/\/uploads\/floorplans\/([^/?#]+\.(?:png|jpg|jpeg|webp))$/i);
    if (!match) return null;
    const safeName = path.basename(match[1]);
    if (!safeName || safeName.includes("..")) return null;
    return `/uploads/floorplans/${safeName}`;
  }

  public static detectImageExt(buffer: Buffer): "png" | "jpg" | "webp" | null {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (isPng) return "png";

    const isJpeg =
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (isJpeg) return "jpg";

    const isWebp =
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";
    if (isWebp) return "webp";

    return null;
  }

  public static saveDataUrl(
    dataUrl: string,
    nameHint = "plano"
  ): StoredFloorplanAsset {
    const trimmed = typeof dataUrl === "string" ? dataUrl.trim() : "";
    const match = trimmed.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      throw new FloorplanValidationError(
        "Formato de plano inválido. Se requiere una imagen PNG, JPEG o WebP en base64."
      );
    }

    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length < 16) {
      throw new FloorplanValidationError("La imagen del plano está vacía o corrupta.");
    }
    if (buffer.length > MAX_FLOORPLAN_BYTES) {
      throw new FloorplanValidationError(
        "El plano arquitectónico supera el límite máximo permitido de 50 MB."
      );
    }

    const ext = FloorplanStorageAdapter.detectImageExt(buffer);
    if (!ext) {
      throw new FloorplanValidationError(
        "El archivo del plano no coincide con una firma binaria válida de PNG, JPEG o WebP."
      );
    }

    const base = path
      .basename(nameHint)
      .replace(/\.[^.]+$/i, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 56);

    const safeSlug = base || "plano";
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const fileName = `${safeSlug}-${uniqueSuffix}.${ext}`;
    const targetPath = path.join(FloorplanStorageAdapter.getUploadsDir(), fileName);

    fs.writeFileSync(targetPath, buffer);

    return {
      fileName,
      relativeUrl: `/uploads/floorplans/${fileName}`,
      sizeBytes: buffer.length,
    };
  }

  public static resolveForStorage(
    rawDataUrl?: string | null,
    nameHint = "plano"
  ): ResolvedFloorplanStorage {
    if (typeof rawDataUrl !== "string" || rawDataUrl.trim().length === 0) {
      return { storedUrl: null, createdRelativeUrl: null };
    }

    const trimmed = rawDataUrl.trim();
    if (FloorplanStorageAdapter.isBase64ImageDataUrl(trimmed)) {
      const saved = FloorplanStorageAdapter.saveDataUrl(trimmed, nameHint);
      return { storedUrl: saved.relativeUrl, createdRelativeUrl: saved.relativeUrl };
    }

    const existingRelative = FloorplanStorageAdapter.extractRelativeFloorplanPath(trimmed);
    if (existingRelative) {
      return { storedUrl: existingRelative, createdRelativeUrl: null };
    }

    if (/^https?:\/\//i.test(trimmed)) {
      return { storedUrl: trimmed, createdRelativeUrl: null };
    }

    throw new FloorplanValidationError(
      "Ruta o formato de plano arquitectónico inválido."
    );
  }

  public static deleteByUrl(floorplanUrl?: string | null): boolean {
    const relative = FloorplanStorageAdapter.extractRelativeFloorplanPath(floorplanUrl);
    if (!relative) return false;
    const safeName = path.basename(relative);
    const fullPath = path.join(FloorplanStorageAdapter.getUploadsDir(), safeName);
    if (!fs.existsSync(fullPath)) return false;

    try {
      fs.unlinkSync(fullPath);
      return true;
    } catch (err) {
      console.warn(`[FloorplanStorageAdapter] No se pudo eliminar ${safeName}:`, err);
      return false;
    }
  }
}
