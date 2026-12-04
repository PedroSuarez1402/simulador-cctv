/**
 * Orquestador temporal de procesos compilados (no `dev`, sin hot-reload)
 * para ejecutar la suite de carga de forma aislada y cerrarlos limpiamente.
 */
import { ChildProcess, execFile, spawn } from "child_process";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface CompiledEnvironmentHandle {
  ansCoreBaseUrl: string;
  backendNodeBaseUrl: string;
  backendPythonBaseUrl: string;
  pids: {
    ansCorePid?: number;
    backendNodePid?: number;
    backendPythonPid?: number;
  };
  stop: () => Promise<void>;
}

async function waitForHttpHealth(
  url: string,
  label: string,
  timeoutMs = 20_000
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";

  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  throw new Error(`Timeout esperando servicio ${label} en ${url}: ${lastError}`);
}

async function killProcessTree(proc: ChildProcess | null): Promise<void> {
  if (!proc || !proc.pid) return;
  try {
    if (process.platform === "win32") {
      await execFileAsync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], {
        timeout: 5000,
      }).catch(() => undefined);
    } else {
      proc.kill("SIGTERM");
    }
  } catch {
    // Ignorar si ya terminó
  }
}

function loadCleanServiceEnv(
  serviceDir: string,
  overrides: Record<string, string>
): NodeJS.ProcessEnv {
  const baseEnv: NodeJS.ProcessEnv = { ...process.env };
  // Evitar contaminación cruzada de variables .env del proceso padre
  delete baseEnv.DATABASE_URL;
  delete baseEnv.PORT;
  delete baseEnv.REDIS_URL;
  delete baseEnv.JWT_SECRET_KEY;
  delete baseEnv.JWT_ISSUER;
  delete baseEnv.JWT_PRIVATE_KEY;
  delete baseEnv.JWT_PUBLIC_KEY;
  delete baseEnv.FRONTEND_URL;

  const envPath = path.join(serviceDir, ".env");
  const parsedFile = fs.existsSync(envPath)
    ? dotenv.parse(fs.readFileSync(envPath, "utf8"))
    : {};

  return {
    ...baseEnv,
    ...parsedFile,
    ...overrides,
  };
}

async function resolveRealChildPid(parentPid?: number): Promise<number | undefined> {
  if (!parentPid || process.platform !== "win32") return parentPid;
  let current = parentPid;
  for (let depth = 0; depth < 3; depth++) {
    try {
      const cmd = `Get-CimInstance Win32_Process -Filter "ParentProcessId=${current}" | Select-Object -ExpandProperty ProcessId`;
      const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-Command", cmd], {
        timeout: 3000,
      });
      const childIds = stdout
        .split(/\r?\n/)
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (childIds.length === 0) break;
      current = childIds[0];
    } catch {
      break;
    }
  }
  return current;
}

export async function startCompiledBenchmarkEnvironment(options?: {
  corePort?: number;
  nodePort?: number;
  pythonPort?: number;
  redisUrl?: string;
}): Promise<CompiledEnvironmentHandle> {
  const corePort = options?.corePort ?? 4101;
  const nodePort = options?.nodePort ?? 4001;
  const pythonPort = options?.pythonPort ?? 8002;

  const repoRoot = path.resolve(__dirname, "../../../..");
  const ansCoreDir = path.resolve(repoRoot, "../ans-core/backend");
  const backendNodeDir = path.resolve(repoRoot, "backend-node");
  const backendPythonDir = path.resolve(repoRoot, "backend-python");

  const ansCoreEntry = path.join(ansCoreDir, "dist/server.js");
  const backendNodeEntry = path.join(backendNodeDir, "dist/server.js");
  const pythonExe = path.join(backendPythonDir, ".venv/Scripts/python.exe");

  if (!fs.existsSync(ansCoreEntry)) {
    throw new Error(`No existe compilado de ans-core: ${ansCoreEntry}`);
  }
  if (!fs.existsSync(backendNodeEntry)) {
    throw new Error(`No existe compilado de backend-node: ${backendNodeEntry}`);
  }
  if (!fs.existsSync(pythonExe)) {
    throw new Error(`No existe entorno Python venv: ${pythonExe}`);
  }

  const ansCoreBaseUrl = `http://127.0.0.1:${corePort}/api/core`;
  const backendNodeBaseUrl = `http://127.0.0.1:${nodePort}`;
  const backendPythonBaseUrl = `http://127.0.0.1:${pythonPort}/api/v1`;

  const pythonProc = spawn(
    pythonExe,
    ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(pythonPort), "--log-level", "warning"],
    {
      cwd: backendPythonDir,
      stdio: "ignore",
      windowsHide: true,
    }
  );

  const ansCoreProc = spawn(process.execPath, [ansCoreEntry], {
    cwd: ansCoreDir,
    env: loadCleanServiceEnv(ansCoreDir, {
      NODE_ENV: "production",
      PORT: String(corePort),
      REDIS_URL: options?.redisUrl ?? "",
    }),
    stdio: "ignore",
    windowsHide: true,
  });

  const backendNodeProc = spawn(process.execPath, [backendNodeEntry], {
    cwd: backendNodeDir,
    env: loadCleanServiceEnv(backendNodeDir, {
      NODE_ENV: "production",
      PORT: String(nodePort),
      ANS_CORE_API_URL: ansCoreBaseUrl,
      PYTHON_ENGINE_URL: backendPythonBaseUrl,
      REDIS_URL: options?.redisUrl ?? "",
      ENABLE_OAUTH_PORT_8000: "false",
    }),
    stdio: "ignore",
    windowsHide: true,
  });

  try {
    await Promise.all([
      waitForHttpHealth(`${backendPythonBaseUrl}/health`, "backend-python"),
      waitForHttpHealth(`${ansCoreBaseUrl}/health`, "ans-core"),
      waitForHttpHealth(`${backendNodeBaseUrl}/api/health`, "backend-node"),
    ]);
  } catch (err) {
    await Promise.all([
      killProcessTree(backendNodeProc),
      killProcessTree(ansCoreProc),
      killProcessTree(pythonProc),
    ]);
    throw err;
  }

  const realPythonPid = await resolveRealChildPid(pythonProc.pid);

  return {
    ansCoreBaseUrl,
    backendNodeBaseUrl,
    backendPythonBaseUrl,
    pids: {
      ansCorePid: ansCoreProc.pid,
      backendNodePid: backendNodeProc.pid,
      backendPythonPid: realPythonPid,
    },
    stop: async () => {
      await Promise.all([
        killProcessTree(backendNodeProc),
        killProcessTree(ansCoreProc),
        killProcessTree(pythonProc),
      ]);
    },
  };
}
