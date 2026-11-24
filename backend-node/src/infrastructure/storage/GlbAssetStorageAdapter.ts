/**
 * Patrón Estructural: Adapter (refactoring.guru/design-patterns/adapter)
 * Responsabilidad Única (SRP): Persistir archivos binarios 3D (.glb) en disco local
 * (`backend-node/uploads/models/`) evitando inflado Base64 (+33%) en JSON y límites
 * de `max_allowed_packet` en MySQL, validando cabecera binaria glTF (`0x676C5446`).
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

const GLB_MAGIC_ASCII = "glTF";
export const MAX_GLB_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB binarios puros

export interface StoredGlbAsset {
  fileName: string;
  relativeUrl: string;
  sizeBytes: number;
}

export class GlbAssetStorageAdapter {
  private static readonly uploadsDir = path.resolve(
    __dirname,
    "../../../uploads/models"
  );

  public static getUploadsDir(): string {
    if (!fs.existsSync(GlbAssetStorageAdapter.uploadsDir)) {
      fs.mkdirSync(GlbAssetStorageAdapter.uploadsDir, { recursive: true });
    }
    return GlbAssetStorageAdapter.uploadsDir;
  }

  public static saveGlbBuffer(
    buffer: Buffer,
    originalFilename = "model.glb"
  ): StoredGlbAsset {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
      throw new Error("El archivo .glb está vacío o es demasiado pequeño.");
    }

    if (buffer.length > MAX_GLB_UPLOAD_BYTES) {
      throw new Error(
        `El archivo .glb supera el tamaño máximo permitido (${Math.round(
          MAX_GLB_UPLOAD_BYTES / (1024 * 1024)
        )} MB).`
      );
    }

    const magic = buffer.subarray(0, 4).toString("ascii");
    if (magic !== GLB_MAGIC_ASCII) {
      throw new Error(
        "El archivo subido no es un binario glTF (.glb) válido (cabecera glTF ausente)."
      );
    }

    const base = path
      .basename(originalFilename)
      .replace(/\.glb$/i, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 64);

    const safeSlug = base || "modelo-3d";
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const fileName = `${safeSlug}-${uniqueSuffix}.glb`;
    const targetPath = path.join(GlbAssetStorageAdapter.getUploadsDir(), fileName);

    fs.writeFileSync(targetPath, buffer);

    return {
      fileName,
      relativeUrl: `/uploads/models/${fileName}`,
      sizeBytes: buffer.length,
    };
  }

  public static deleteByUrl(glbUrl: string): void {
    const match = glbUrl.match(/\/uploads\/models\/([^/?#]+\.glb)$/i);
    if (!match) return;
    const safeName = path.basename(match[1]);
    const fullPath = path.join(GlbAssetStorageAdapter.getUploadsDir(), safeName);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch (err) {
        console.warn(`[GlbAssetStorageAdapter] No se pudo eliminar ${safeName}:`, err);
      }
    }
  }
}
