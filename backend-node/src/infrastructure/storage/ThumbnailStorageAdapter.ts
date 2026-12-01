/**
 * Patrón Estructural: Adapter (refactoring.guru/design-patterns/adapter)
 * Responsabilidad Única (SRP): Persistir miniaturas estáticas (.webp / .png / .jpg) de modelos 3D
 * en disco local (`backend-node/uploads/thumbnails/`) validando formato y magic bytes,
 * evitando descargar archivos .glb de +100 MB en el navegador solo para renderizar miniaturas.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

export const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024; // 2 MB

export interface StoredThumbnailAsset {
  fileName: string;
  relativeUrl: string;
  sizeBytes: number;
}

export class ThumbnailStorageAdapter {
  private static readonly uploadsDir = path.resolve(
    __dirname,
    "../../../uploads/thumbnails"
  );

  public static getUploadsDir(): string {
    if (!fs.existsSync(ThumbnailStorageAdapter.uploadsDir)) {
      fs.mkdirSync(ThumbnailStorageAdapter.uploadsDir, { recursive: true });
    }
    return ThumbnailStorageAdapter.uploadsDir;
  }

  public static saveDataUrl(
    dataUrl: string,
    nameHint = "thumb"
  ): StoredThumbnailAsset {
    const trimmed = typeof dataUrl === "string" ? dataUrl.trim() : "";
    const match = trimmed.match(/^data:image\/(webp|png|jpeg|jpg);base64,(.+)$/i);
    if (!match) {
      throw new Error(
        "Formato de miniatura inválido. Se requiere data URL base64 de WebP, PNG o JPEG."
      );
    }

    const declaredSubtype = match[1].toLowerCase();
    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length < 16) {
      throw new Error("La imagen miniatura está vacía o corrupta.");
    }
    if (buffer.length > MAX_THUMBNAIL_BYTES) {
      throw new Error("La imagen miniatura supera el límite máximo de 2 MB.");
    }

    const ext = ThumbnailStorageAdapter.detectImageExt(buffer, declaredSubtype);
    if (!ext) {
      throw new Error(
        "La miniatura no coincide con una firma binaria válida de WebP, PNG o JPEG."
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

    const safeSlug = base || "objeto-3d";
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const fileName = `${safeSlug}-${uniqueSuffix}.${ext}`;
    const targetPath = path.join(ThumbnailStorageAdapter.getUploadsDir(), fileName);

    fs.writeFileSync(targetPath, buffer);

    return {
      fileName,
      relativeUrl: `/uploads/thumbnails/${fileName}`,
      sizeBytes: buffer.length,
    };
  }

  private static detectImageExt(
    buffer: Buffer,
    declaredSubtype: string
  ): "webp" | "png" | "jpg" | null {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (isPng) return "png";

    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";
    if (isWebp) return "webp";

    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (isJpeg) return "jpg";

    if (declaredSubtype === "webp" || declaredSubtype === "png") {
      return null;
    }
    return null;
  }

  public static deleteByUrl(thumbnailUrl?: string | null): void {
    if (!thumbnailUrl) return;
    const match = thumbnailUrl.match(
      /\/uploads\/thumbnails\/([^/?#]+\.(?:webp|png|jpg|jpeg))$/i
    );
    if (!match) return;
    const safeName = path.basename(match[1]);
    const fullPath = path.join(ThumbnailStorageAdapter.getUploadsDir(), safeName);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch (err) {
        console.warn(`[ThumbnailStorageAdapter] No se pudo eliminar ${safeName}:`, err);
      }
    }
  }
}
