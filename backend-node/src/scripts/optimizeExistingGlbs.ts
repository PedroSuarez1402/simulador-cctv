/**
 * Script CLI de Optimización en Lote de Modelos 3D (.glb) Existentes.
 * Escanea `backend-node/uploads/models/*.glb`, aplica decimación MeshoptSimplifier,
 * compresión WebP (<=1024px) y EXT_meshopt_compression, validando integridad antes
 * de reemplazar atómicamente cada archivo en disco.
 */
import fs from "fs";
import path from "path";
import { GlbAssetStorageAdapter } from "../infrastructure/storage/GlbAssetStorageAdapter";
import { GlbOptimizationAdapter } from "../infrastructure/storage/GlbOptimizationAdapter";

const DEFAULT_MIN_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

async function main(): Promise<void> {
  const processAll = process.argv.includes("--all");
  const modelsDir = GlbAssetStorageAdapter.getUploadsDir();
  const files = fs
    .readdirSync(modelsDir)
    .filter((name) => name.toLowerCase().endsWith(".glb"))
    .sort();

  console.log(
    `[optimize:glbs] Directorio: ${modelsDir} (${files.length} archivos .glb encontrados)`
  );

  let totalBeforeBytes = 0;
  let totalAfterBytes = 0;
  let optimizedCount = 0;

  for (const fileName of files) {
    const fullPath = path.join(modelsDir, fileName);
    const stat = fs.statSync(fullPath);
    totalBeforeBytes += stat.size;

    if (!processAll && stat.size < DEFAULT_MIN_SIZE_BYTES) {
      totalAfterBytes += stat.size;
      console.log(
        `  [SKIP] ${fileName} (${(stat.size / (1024 * 1024)).toFixed(2)} MB < 2 MB)`
      );
      continue;
    }

    const inputBuffer = fs.readFileSync(fullPath);
    const result = await GlbOptimizationAdapter.optimizeBuffer(inputBuffer);

    if (
      !result.wasOptimized ||
      result.optimizedSizeBytes >= result.originalSizeBytes ||
      result.buffer.subarray(0, 4).toString("ascii") !== "glTF"
    ) {
      totalAfterBytes += stat.size;
      console.log(
        `  [KEEP] ${fileName} (${(stat.size / (1024 * 1024)).toFixed(2)} MB — sin mejora adicional)`
      );
      continue;
    }

    const tmpPath = `${fullPath}.opt.tmp`;
    fs.writeFileSync(tmpPath, result.buffer);
    fs.renameSync(tmpPath, fullPath);

    optimizedCount += 1;
    totalAfterBytes += result.optimizedSizeBytes;

    const beforeMb = (result.originalSizeBytes / (1024 * 1024)).toFixed(2);
    const afterMb = (result.optimizedSizeBytes / (1024 * 1024)).toFixed(2);
    console.log(
      `  [OK]   ${fileName}: ${beforeMb} MB -> ${afterMb} MB (-${result.savedPercent}%) | tris: ${result.originalTriangles.toLocaleString()} -> ${result.optimizedTriangles.toLocaleString()}`
    );
  }

  const totalBeforeMb = (totalBeforeBytes / (1024 * 1024)).toFixed(2);
  const totalAfterMb = (totalAfterBytes / (1024 * 1024)).toFixed(2);
  const totalSavedPct =
    totalBeforeBytes > 0
      ? (((totalBeforeBytes - totalAfterBytes) / totalBeforeBytes) * 100).toFixed(1)
      : "0.0";

  console.log("------------------------------------------------------------");
  console.log(
    `[optimize:glbs] Optimizados: ${optimizedCount}/${files.length} archivos`
  );
  console.log(
    `[optimize:glbs] Total en disco: ${totalBeforeMb} MB -> ${totalAfterMb} MB (-${totalSavedPct}%)`
  );
}

main().catch((err) => {
  console.error("[optimize:glbs] Error fatal:", err);
  process.exit(1);
});
