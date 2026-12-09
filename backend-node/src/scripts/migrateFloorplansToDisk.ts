/**
 * Script de Migración Idempotente: Planos Base64 en MySQL -> Archivos en `uploads/floorplans/`.
 * Recorre uno a uno los proyectos que aún tengan `floor_plan_data_url` con prefijo `data:image/`,
 * guarda el binario validado en disco y actualiza la columna a `/uploads/floorplans/...`.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { FloorplanStorageAdapter } from "../infrastructure/storage/FloorplanStorageAdapter";

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  let migratedCount = 0;
  let skippedCount = 0;
  let errorCount = 0;
  let bytesFreedInDb = 0;

  try {
    const candidates = await prisma.project.findMany({
      where: {
        floorPlanDataUrl: {
          startsWith: "data:image/",
        },
      },
      select: { id: true },
      orderBy: { updatedAt: "asc" },
    });

    console.info(
      `[migrate:floorplans] Directorio destino: ${FloorplanStorageAdapter.getUploadsDir()}`
    );
    console.info(
      `[migrate:floorplans] Proyectos con plano Base64 pendientes: ${candidates.length}`
    );

    for (const candidate of candidates) {
      const row = await prisma.project.findUnique({
        where: { id: candidate.id },
        select: {
          id: true,
          name: true,
          floorPlanName: true,
          floorPlanDataUrl: true,
        },
      });

      if (!row || !FloorplanStorageAdapter.isBase64ImageDataUrl(row.floorPlanDataUrl)) {
        skippedCount++;
        continue;
      }

      const rawBase64 = row.floorPlanDataUrl as string;
      let createdUrl: string | null = null;

      try {
        const stored = FloorplanStorageAdapter.saveDataUrl(
          rawBase64,
          row.floorPlanName || row.name || row.id
        );
        createdUrl = stored.relativeUrl;

        await prisma.project.update({
          where: { id: row.id },
          data: { floorPlanDataUrl: stored.relativeUrl },
        });

        migratedCount++;
        bytesFreedInDb += Math.max(0, rawBase64.length - stored.relativeUrl.length);
        console.info(
          `  [OK] ${row.id} ("${row.name}") -> ${stored.relativeUrl} (${(stored.sizeBytes / 1024).toFixed(1)} KB)`
        );
      } catch (err) {
        if (createdUrl) {
          FloorplanStorageAdapter.deleteByUrl(createdUrl);
        }
        errorCount++;
        console.error(
          `  [ERROR] ${row.id} ("${row.name}"):`,
          err instanceof Error ? err.message : err
        );
      }
    }

    const freedMb = (bytesFreedInDb / (1024 * 1024)).toFixed(2);
    console.info("------------------------------------------------------------");
    console.info(
      `[migrate:floorplans] Migrados: ${migratedCount} | Omitidos: ${skippedCount} | Errores: ${errorCount} | Liberado en MySQL: ${freedMb} MB`
    );

    if (errorCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((err) => {
  console.error("[migrate:floorplans] Fallo crítico:", err);
  process.exit(1);
});
