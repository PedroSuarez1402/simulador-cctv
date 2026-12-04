/**
 * Contratos de dominio y constantes de seguridad de datos para la Suite de Benchmark.
 */
export const PERF_BENCH_EMAIL_PREFIX = "perf-bench-";
export const PERF_BENCH_EMAIL_DOMAIN = "grupoans.local";
export const PERF_BENCH_PROJECT_PREFIX = "[PERF-BENCH]";

export interface VirtualUserSession {
  index: number;
  coreUserId: string;
  email: string;
  fullName: string;
  token: string;
}

export interface RequestSample {
  durationMs: number;
  statusCode: number;
  ok: boolean;
  bytes: number;
  errorType?: string;
}

export interface LatencyStats {
  count: number;
  successCount: number;
  errorCount: number;
  successRatePct: number;
  rps: number;
  totalDurationMs: number;
  minMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  totalBytes: number;
  bandwidthMBps: number;
  statusBreakdown: Record<string, number>;
  errorBreakdown: Record<string, number>;
}

export interface PhaseResult {
  phaseId: string;
  title: string;
  concurrency: number;
  stats: LatencyStats;
  notes?: string;
}

export interface ResourcePeakStats {
  ansCorePeakMb: number;
  ansCoreAvgMb: number;
  backendNodePeakMb: number;
  backendNodeAvgMb: number;
  backendPythonPeakMb: number;
  backendPythonAvgMb: number;
  samplesCount: number;
}

export interface GlbCatalogStats {
  catalogObjectsCount: number;
  uploadedFilesCount: number;
  avgFileKb: number;
  minFileKb: number;
  maxFileKb: number;
  totalDiskMb: number;
  samples: Array<{ fileName: string; bytes: number }>;
}

export interface WaveBenchmarkResult {
  waveLabel: string;
  concurrency: number;
  startedAtIso: string;
  finishedAtIso: string;
  totalWallMs: number;
  phases: PhaseResult[];
  resources: ResourcePeakStats;
}

export interface BenchmarkRunArtifact {
  runLabel: string;
  environment: {
    cpuModel: string;
    cpuCores: number;
    totalRamGb: number;
    freeRamGb: number;
    mysqlMaxConnections: number;
    redisEnabled: boolean;
    nodeVersion: string;
  };
  glbStats: GlbCatalogStats;
  waves: WaveBenchmarkResult[];
}
