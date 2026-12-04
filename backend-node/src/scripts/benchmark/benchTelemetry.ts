/**
 * Telemetría de rendimiento: percentiles, throughput, desglose de errores
 * y muestreador de memoria RAM (WorkingSet MB) por PID de servicio.
 */
import { execFile } from "child_process";
import { promisify } from "util";
import {
  LatencyStats,
  RequestSample,
  ResourcePeakStats,
} from "./benchTypes";

const execFileAsync = promisify(execFile);

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return Number(sorted[idx].toFixed(2));
}

export function computeLatencyStats(
  samples: RequestSample[],
  wallDurationMs: number
): LatencyStats {
  const durations = samples.map((s) => s.durationMs).sort((a, b) => a - b);
  const count = samples.length;
  const successCount = samples.filter((s) => s.ok).length;
  const errorCount = count - successCount;
  const sumMs = durations.reduce((acc, v) => acc + v, 0);
  const totalBytes = samples.reduce((acc, s) => acc + s.bytes, 0);

  const statusBreakdown: Record<string, number> = {};
  const errorBreakdown: Record<string, number> = {};

  for (const s of samples) {
    const key = s.statusCode > 0 ? `HTTP ${s.statusCode}` : "NET_ERR";
    statusBreakdown[key] = (statusBreakdown[key] ?? 0) + 1;
    if (!s.ok) {
      const errKey = s.errorType || key;
      errorBreakdown[errKey] = (errorBreakdown[errKey] ?? 0) + 1;
    }
  }

  const safeWallSec = Math.max(0.001, wallDurationMs / 1000);
  const totalMb = totalBytes / (1024 * 1024);

  return {
    count,
    successCount,
    errorCount,
    successRatePct: count > 0 ? Number(((successCount / count) * 100).toFixed(2)) : 0,
    rps: Number((count / safeWallSec).toFixed(2)),
    totalDurationMs: Number(wallDurationMs.toFixed(1)),
    minMs: durations.length > 0 ? Number(durations[0].toFixed(2)) : 0,
    avgMs: count > 0 ? Number((sumMs / count).toFixed(2)) : 0,
    p50Ms: percentile(durations, 50),
    p95Ms: percentile(durations, 95),
    p99Ms: percentile(durations, 99),
    maxMs: durations.length > 0 ? Number(durations[durations.length - 1].toFixed(2)) : 0,
    totalBytes,
    bandwidthMBps: Number((totalMb / safeWallSec).toFixed(2)),
    statusBreakdown,
    errorBreakdown,
  };
}

export interface ServicePids {
  ansCorePid?: number;
  backendNodePid?: number;
  backendPythonPid?: number;
}

export class ProcessResourceMonitor {
  private timer: NodeJS.Timeout | null = null;
  private sampling = false;
  private coreSamples: number[] = [];
  private nodeSamples: number[] = [];
  private pythonSamples: number[] = [];

  constructor(private readonly pids: ServicePids) {}

  public start(intervalMs = 750): void {
    void this.sampleOnce();
    this.timer = setInterval(() => {
      void this.sampleOnce();
    }, intervalMs);
  }

  public async stop(): Promise<ResourcePeakStats> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await this.sampleOnce();

    const avg = (arr: number[]) =>
      arr.length > 0 ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0;
    const peak = (arr: number[]) =>
      arr.length > 0 ? Number(Math.max(...arr).toFixed(1)) : 0;

    return {
      ansCorePeakMb: peak(this.coreSamples),
      ansCoreAvgMb: avg(this.coreSamples),
      backendNodePeakMb: peak(this.nodeSamples),
      backendNodeAvgMb: avg(this.nodeSamples),
      backendPythonPeakMb: peak(this.pythonSamples),
      backendPythonAvgMb: avg(this.pythonSamples),
      samplesCount: Math.max(
        this.coreSamples.length,
        this.nodeSamples.length,
        this.pythonSamples.length
      ),
    };
  }

  private async sampleOnce(): Promise<void> {
    if (this.sampling) return;
    const pidList = [
      this.pids.ansCorePid,
      this.pids.backendNodePid,
      this.pids.backendPythonPid,
    ].filter((id): id is number => typeof id === "number" && id > 0);

    if (pidList.length === 0) return;
    this.sampling = true;

    try {
      const cmd = `Get-Process -Id ${pidList.join(",")} -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64 | ConvertTo-Json -Compress`;
      const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-Command", cmd], {
        timeout: 2000,
      });
      const trimmed = stdout.trim();
      if (!trimmed) return;
      const parsed = JSON.parse(trimmed) as
        | { Id: number; WorkingSet64: number }
        | Array<{ Id: number; WorkingSet64: number }>;
      const rows = Array.isArray(parsed) ? parsed : [parsed];

      for (const row of rows) {
        const mb = row.WorkingSet64 / (1024 * 1024);
        if (row.Id === this.pids.ansCorePid) this.coreSamples.push(mb);
        if (row.Id === this.pids.backendNodePid) this.nodeSamples.push(mb);
        if (row.Id === this.pids.backendPythonPid) this.pythonSamples.push(mb);
      }
    } catch {
      // Ignorar fallos transitorios de muestreo
    } finally {
      this.sampling = false;
    }
  }
}
