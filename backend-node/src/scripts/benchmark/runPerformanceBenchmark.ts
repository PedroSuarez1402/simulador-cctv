/**
 * Runner CLI de Pruebas de Carga y Estrés (100 y 500 Usuarios Concurrentes).
 * Uso: npx tsx src/scripts/benchmark/runPerformanceBenchmark.ts [--wave=all|100|500] [--label=baseline|optimized] [--json-out=path] [--baseline-json=path] [--write-report]
 */
import dotenv from "dotenv";
import fs from "fs";
import os from "os";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

import { GlbAssetStorageAdapter } from "../../infrastructure/storage/GlbAssetStorageAdapter";
import { startCompiledBenchmarkEnvironment } from "./benchEnvironment";
import { BenchmarkProvisioner } from "./benchProvisioner";
import { buildPerformanceMarkdownReport, writeMarkdownReport } from "./benchReportGenerator";
import { runWaveScenarios } from "./benchScenarios";
import { ProcessResourceMonitor } from "./benchTelemetry";
import { BenchmarkRunArtifact, GlbCatalogStats, WaveBenchmarkResult } from "./benchTypes";

function parseArg(prefix: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${prefix}=`));
  return hit ? hit.slice(prefix.length + 1) : undefined;
}

function collectGlbStats(): GlbCatalogStats {
  const dir = GlbAssetStorageAdapter.getUploadsDir();
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".glb"))
    : [];
  const samples = files.map((fileName) => ({
    fileName,
    bytes: fs.statSync(path.join(dir, fileName)).size,
  }));
  const totalBytes = samples.reduce((acc, s) => acc + s.bytes, 0);
  const sizesKb = samples.map((s) => s.bytes / 1024);

  return {
    catalogObjectsCount: samples.length,
    uploadedFilesCount: samples.length,
    avgFileKb: samples.length > 0 ? Number((totalBytes / samples.length / 1024).toFixed(1)) : 0,
    minFileKb: sizesKb.length > 0 ? Number(Math.min(...sizesKb).toFixed(1)) : 0,
    maxFileKb: sizesKb.length > 0 ? Number(Math.max(...sizesKb).toFixed(1)) : 0,
    totalDiskMb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    samples,
  };
}

async function main(): Promise<void> {
  const waveArg = parseArg("--wave") || "all";
  const label = parseArg("--label") || "run";
  const jsonOut = parseArg("--json-out");
  const baselineJsonPath = parseArg("--baseline-json");
  const shouldWriteReport = process.argv.includes("--write-report");

  const waveCounts =
    waveArg === "100" ? [100] : waveArg === "500" ? [500] : [100, 500];

  const provisioner = new BenchmarkProvisioner();
  const glbStats = collectGlbStats();
  const mysqlMaxConnections = await provisioner.getMysqlMaxConnections();

  // Limpieza preventiva por si hubo una corrida previa interrumpida
  await provisioner.cleanupAllSyntheticData();

  const envHandle = await startCompiledBenchmarkEnvironment({
    corePort: 4101,
    nodePort: 4001,
    pythonPort: 8002,
    redisUrl: (process.env.REDIS_URL || "").trim(),
  });

  const waves: WaveBenchmarkResult[] = [];

  try {
    for (const count of waveCounts) {
      const waveTag = `W${count}`;
      console.info(`[Benchmark:${label}] Provisionando ${count} usuarios sintéticos...`);
      const users = await provisioner.provisionWaveUsers(waveTag, count);

      const monitor = new ProcessResourceMonitor(envHandle.pids);
      monitor.start(750);

      const startedAtIso = new Date().toISOString();
      const waveStart = Date.now();
      console.info(`[Benchmark:${label}] Ejecutando Escenario ${count} usuarios concurrentes...`);
      const phases = await runWaveScenarios({
        waveTag,
        concurrency: count,
        backendBaseUrl: envHandle.backendNodeBaseUrl,
        users,
      });
      const totalWallMs = Date.now() - waveStart;
      const finishedAtIso = new Date().toISOString();
      const resources = await monitor.stop();

      waves.push({
        waveLabel: count === 100 ? "Escenario A" : "Escenario B",
        concurrency: count,
        startedAtIso,
        finishedAtIso,
        totalWallMs,
        phases,
        resources,
      });

      // Limpiar datos sintéticos entre oleadas para aislar Escenario A y Escenario B
      await provisioner.cleanupAllSyntheticData();
    }
  } finally {
    const cleanup = await provisioner.cleanupAllSyntheticData();
    const residual = await provisioner.verifyZeroResidualSyntheticData();
    await envHandle.stop();
    await provisioner.disconnect();

    console.info("[Benchmark] Limpieza final:", JSON.stringify({ cleanup, residual }));
    if (
      residual.residualProjects !== 0 ||
      residual.residualCctvUsers !== 0 ||
      residual.residualCoreUsers !== 0
    ) {
      throw new Error(`Quedaron datos sintéticos residuales: ${JSON.stringify(residual)}`);
    }
  }

  const artifact: BenchmarkRunArtifact = {
    runLabel: label,
    environment: {
      cpuModel: os.cpus()[0]?.model?.trim() || "CPU desconocida",
      cpuCores: os.cpus().length,
      totalRamGb: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
      freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(2)),
      mysqlMaxConnections,
      redisEnabled: Boolean((process.env.REDIS_URL || "").trim()),
      nodeVersion: process.version,
    },
    glbStats,
    waves,
  };

  if (jsonOut) {
    fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
    fs.writeFileSync(jsonOut, JSON.stringify(artifact, null, 2), "utf8");
  }

  if (shouldWriteReport) {
    const baseline =
      baselineJsonPath && fs.existsSync(baselineJsonPath)
        ? (JSON.parse(fs.readFileSync(baselineJsonPath, "utf8")) as BenchmarkRunArtifact)
        : null;
    const reportPath = path.resolve(__dirname, "../../../../doc/informe-rendimiento-cctv.md");
    const md = buildPerformanceMarkdownReport({
      primaryRun: artifact,
      baselineRun: baseline,
      optimizationsApplied: [],
    });
    writeMarkdownReport(reportPath, md);
  }

  console.info("=== BENCHMARK RESULT SUMMARY ===");
  for (const w of artifact.waves) {
    console.info(`\n[${w.waveLabel} - ${w.concurrency} usuarios] RAM Peak MB -> core:${w.resources.ansCorePeakMb} node:${w.resources.backendNodePeakMb} python:${w.resources.backendPythonPeakMb}`);
    for (const p of w.phases) {
      console.info(
        `  - ${p.phaseId}: ok=${p.stats.successCount}/${p.stats.count} (${p.stats.successRatePct}%) | rps=${p.stats.rps} | p50=${p.stats.p50Ms}ms p95=${p.stats.p95Ms}ms p99=${p.stats.p99Ms}ms max=${p.stats.maxMs}ms | ${(p.stats.totalBytes / (1024 * 1024)).toFixed(2)}MB`
      );
    }
  }
}

void main().catch((err) => {
  console.error("[Benchmark] Error fatal:", err);
  process.exit(1);
});
