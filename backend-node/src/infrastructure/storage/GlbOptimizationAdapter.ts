/**
 * Patrón Estructural: Adapter (refactoring.guru/design-patterns/adapter)
 * Responsabilidad Única (SRP): Optimizar automáticamente binarios .glb pesados
 * reduciendo exceso de polígonos (decimación con MeshoptSimplifier), recomprimiendo
 * texturas a WebP (<= 1024 px) mediante Sharp y empaquetando geometría con
 * EXT_meshopt_compression, preservando intactas las proporciones y Bounding Box.
 */
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  meshopt,
  prune,
  simplify,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const GLB_MAGIC_ASCII = "glTF";
export const TARGET_MAX_TRIANGLES = 25_000;
export const MAX_TEXTURE_SIZE = 1024;
export const SKIP_BELOW_BYTES = 150 * 1024;

export interface GlbOptimizationResult {
  buffer: Buffer;
  wasOptimized: boolean;
  originalSizeBytes: number;
  optimizedSizeBytes: number;
  savedPercent: number;
  originalTriangles: number;
  optimizedTriangles: number;
}

function countDocumentTriangles(doc: Document): number {
  let total = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      if (indices) {
        total += Math.floor(indices.getCount() / 3);
      } else {
        const pos = prim.getAttribute("POSITION");
        if (pos) {
          total += Math.floor(pos.getCount() / 3);
        }
      }
    }
  }
  return total;
}

export class GlbOptimizationAdapter {
  private static readyPromise: Promise<void> | null = null;

  private static ensureReady(): Promise<void> {
    if (!GlbOptimizationAdapter.readyPromise) {
      GlbOptimizationAdapter.readyPromise = Promise.all([
        MeshoptDecoder.ready,
        MeshoptEncoder.ready,
        MeshoptSimplifier.ready,
      ]).then(() => undefined);
    }
    return GlbOptimizationAdapter.readyPromise;
  }

  public static async optimizeBuffer(
    inputBuffer: Buffer
  ): Promise<GlbOptimizationResult> {
    const originalSizeBytes = inputBuffer.length;
    const fallbackResult = (triangles = 0): GlbOptimizationResult => ({
      buffer: inputBuffer,
      wasOptimized: false,
      originalSizeBytes,
      optimizedSizeBytes: originalSizeBytes,
      savedPercent: 0,
      originalTriangles: triangles,
      optimizedTriangles: triangles,
    });

    if (
      !Buffer.isBuffer(inputBuffer) ||
      originalSizeBytes < 12 ||
      inputBuffer.subarray(0, 4).toString("ascii") !== GLB_MAGIC_ASCII ||
      originalSizeBytes < SKIP_BELOW_BYTES
    ) {
      return fallbackResult(0);
    }

    let originalTriangles = 0;
    try {
      await GlbOptimizationAdapter.ensureReady();

      const io = new NodeIO()
        .registerExtensions(ALL_EXTENSIONS)
        .registerDependencies({
          "meshopt.decoder": MeshoptDecoder,
          "meshopt.encoder": MeshoptEncoder,
        });

      const doc = await io.readBinary(new Uint8Array(inputBuffer));
      originalTriangles = countDocumentTriangles(doc);

      if (originalTriangles > TARGET_MAX_TRIANGLES) {
        const ratio = Math.max(
          0.003,
          Math.min(1, TARGET_MAX_TRIANGLES / originalTriangles)
        );
        await doc.transform(
          weld({ overwrite: false }),
          simplify({
            simplifier: MeshoptSimplifier,
            ratio,
            error: 0.015,
          })
        );

        const afterFirstPass = countDocumentTriangles(doc);
        if (afterFirstPass > TARGET_MAX_TRIANGLES * 2.5) {
          const secondRatio = Math.max(
            0.003,
            Math.min(1, TARGET_MAX_TRIANGLES / afterFirstPass)
          );
          await doc.transform(
            weld({ overwrite: true }),
            simplify({
              simplifier: MeshoptSimplifier,
              ratio: secondRatio,
              error: 0.025,
            })
          );
        }
      }

      if (doc.getRoot().listTextures().length > 0) {
        await doc.transform(
          textureCompress({
            encoder: sharp,
            targetFormat: "webp",
            resize: [MAX_TEXTURE_SIZE, MAX_TEXTURE_SIZE],
            quality: 80,
          })
        );
      }

      await doc.transform(
        dedup(),
        prune(),
        meshopt({
          encoder: MeshoptEncoder,
          level: "medium",
        })
      );

      const outUint8 = await io.writeBinary(doc);
      const outBuf = Buffer.from(outUint8);
      const optimizedTriangles = countDocumentTriangles(doc);

      if (outBuf.length >= originalSizeBytes) {
        return fallbackResult(originalTriangles);
      }

      const savedPercent = Number(
        (((originalSizeBytes - outBuf.length) / originalSizeBytes) * 100).toFixed(1)
      );

      return {
        buffer: outBuf,
        wasOptimized: true,
        originalSizeBytes,
        optimizedSizeBytes: outBuf.length,
        savedPercent,
        originalTriangles,
        optimizedTriangles,
      };
    } catch (err) {
      console.warn(
        "[GlbOptimizationAdapter] Se usará el archivo .glb original tras fallo de optimización:",
        err
      );
      return fallbackResult(originalTriangles);
    }
  }
}
