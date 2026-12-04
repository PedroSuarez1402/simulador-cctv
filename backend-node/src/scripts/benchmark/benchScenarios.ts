/**
 * Escenarios concurrentes HTTP de ingeniería CCTV:
 * 1) Verificación SSO RS256 + Permisos en tiempo real
 * 2) Catálogo + descarga de múltiples objetos 3D `.glb` optimizados
 * 3) CRUD simultáneo en proyectos distintos (MySQL + Prisma)
 * 4) Motor analítico Python + ráfaga PDF (10 y 25 simultáneas)
 */
import { performance } from "perf_hooks";
import {
  buildPdfExportPayload,
  buildSyntheticProjectPayload,
  CatalogCameraDto,
  CatalogObjectDto,
} from "./benchPayloads";
import { computeLatencyStats } from "./benchTelemetry";
import { PhaseResult, RequestSample, VirtualUserSession } from "./benchTypes";

async function timedFetch(url: string, init: RequestInit): Promise<RequestSample> {
  const start = performance.now();
  try {
    const res = await fetch(url, init);
    const buf = Buffer.from(await res.arrayBuffer());
    const durationMs = performance.now() - start;
    let errorType: string | undefined;
    if (!res.ok) {
      const raw = buf.toString("utf8").slice(0, 240);
      errorType = `HTTP_${res.status}`;
      try {
        const j = JSON.parse(raw) as { error?: string; detail?: string };
        const msg = (j.error || j.detail || "").replace(/\s+/g, " ").trim();
        if (msg) errorType = `HTTP_${res.status}:${msg.slice(0, 90)}`;
      } catch {
        // ignore non-json
      }
    }
    return {
      durationMs,
      statusCode: res.status,
      ok: res.ok,
      bytes: buf.length,
      errorType,
    };
  } catch (err) {
    const durationMs = performance.now() - start;
    const msg = err instanceof Error ? err.message : String(err);
    return {
      durationMs,
      statusCode: 0,
      ok: false,
      bytes: 0,
      errorType: msg.slice(0, 60),
    };
  }
}

async function runConcurrentBatch<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const current = items[cursor++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

function rewriteAssetUrl(rawUrl: string, backendBaseUrl: string): string | null {
  if (!rawUrl || !rawUrl.includes("/uploads/")) return null;
  try {
    const idx = rawUrl.indexOf("/uploads/");
    return `${backendBaseUrl}${rawUrl.slice(idx)}`;
  } catch {
    return null;
  }
}

export async function runWaveScenarios(params: {
  waveTag: string;
  concurrency: number;
  backendBaseUrl: string;
  users: VirtualUserSession[];
}): Promise<PhaseResult[]> {
  const { waveTag, concurrency, backendBaseUrl, users } = params;
  const phases: PhaseResult[] = [];

  // Fase 1A: SSO en frío (primer contacto por usuario -> RS256 + CorePermissionResolver + JIT Shadow Sync)
  const ssoColdSamples: RequestSample[] = [];
  const coldStart = performance.now();
  await runConcurrentBatch(users, concurrency, async (user) => {
    ssoColdSamples.push(
      await timedFetch(`${backendBaseUrl}/api/projects`, {
        method: "GET",
        headers: { Authorization: `Bearer ${user.token}` },
      })
    );
  });
  phases.push({
    phaseId: "sso_cold",
    title: "SSO RS256 + Permisos + Shadow Sync (Frío)",
    concurrency,
    stats: computeLatencyStats(ssoColdSamples, performance.now() - coldStart),
  });

  // Fase 1B: SSO en caliente (micro-caché / Redis + caché shadow sync)
  const ssoWarmSamples: RequestSample[] = [];
  const warmStart = performance.now();
  await runConcurrentBatch(users, concurrency, async (user) => {
    ssoWarmSamples.push(
      await timedFetch(`${backendBaseUrl}/api/projects`, {
        method: "GET",
        headers: { Authorization: `Bearer ${user.token}` },
      })
    );
  });
  phases.push({
    phaseId: "sso_warm",
    title: "SSO RS256 + Permisos en Caché (Caliente)",
    concurrency,
    stats: computeLatencyStats(ssoWarmSamples, performance.now() - warmStart),
  });

  // Obtener catálogo real de cámaras y objetos 3D para las siguientes fases
  const seedToken = users[0]?.token || "";
  const [camRes, objRes] = await Promise.all([
    fetch(`${backendBaseUrl}/api/catalog`, {
      headers: { Authorization: `Bearer ${seedToken}` },
    }),
    fetch(`${backendBaseUrl}/api/catalog/objects`, {
      headers: { Authorization: `Bearer ${seedToken}` },
    }),
  ]);
  const camJson = (await camRes.json()) as { items?: CatalogCameraDto[] };
  const objJson = (await objRes.json()) as { items?: CatalogObjectDto[] };
  const camerasCatalog = camJson.items ?? [];
  const objectsCatalog = objJson.items ?? [];

  const uploadedGlbUrls = objectsCatalog
    .map((o) => rewriteAssetUrl(o.glbUrl, backendBaseUrl))
    .filter((u): u is string => Boolean(u));
  const uploadedThumbUrls = objectsCatalog
    .map((o) => (o.thumbnailUrl ? rewriteAssetUrl(o.thumbnailUrl, backendBaseUrl) : null))
    .filter((u): u is string => Boolean(u));

  // Fase 2: Carga de catálogos + descarga concurrente de múltiples .glb optimizados + miniaturas
  const catalogAndGlbSamples: RequestSample[] = [];
  const catStart = performance.now();
  await runConcurrentBatch(users, concurrency, async (user) => {
    const headers = { Authorization: `Bearer ${user.token}` };
    const calls: Promise<RequestSample>[] = [
      timedFetch(`${backendBaseUrl}/api/catalog`, { method: "GET", headers }),
      timedFetch(`${backendBaseUrl}/api/catalog/objects`, { method: "GET", headers }),
    ];

    // Cada usuario descarga 4 modelos .glb distintos y 2 miniaturas reales desde disco
    for (let k = 0; k < 4 && uploadedGlbUrls.length > 0; k++) {
      const glbUrl = uploadedGlbUrls[(user.index + k * 7) % uploadedGlbUrls.length];
      calls.push(timedFetch(glbUrl, { method: "GET" }));
    }
    for (let k = 0; k < 2 && uploadedThumbUrls.length > 0; k++) {
      const thumbUrl = uploadedThumbUrls[(user.index + k * 3) % uploadedThumbUrls.length];
      calls.push(timedFetch(thumbUrl, { method: "GET" }));
    }

    const resList = await Promise.all(calls);
    catalogAndGlbSamples.push(...resList);
  });
  phases.push({
    phaseId: "catalog_glb",
    title: "Catálogos + Descarga Múltiple .GLB Optimizados",
    concurrency,
    stats: computeLatencyStats(catalogAndGlbSamples, performance.now() - catStart),
    notes: `${uploadedGlbUrls.length} modelos .glb optimizados disponibles`,
  });

  // Fase 3: Creación, consulta y actualización concurrente de proyectos distintos en MySQL/Prisma
  const projectCrudSamples: RequestSample[] = [];
  const userProjects = new Map<number, ReturnType<typeof buildSyntheticProjectPayload>>();
  const crudStart = performance.now();

  await runConcurrentBatch(users, concurrency, async (user) => {
    const initialPayload = buildSyntheticProjectPayload(
      user,
      waveTag,
      camerasCatalog,
      objectsCatalog,
      false
    );
    userProjects.set(user.index, initialPayload);

    const createStart = performance.now();
    let createdId = "";
    try {
      const res = await fetch(`${backendBaseUrl}/api/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify(initialPayload),
      });
      const txt = await res.text();
      const durationMs = performance.now() - createStart;
      let errType: string | undefined;
      if (!res.ok) {
        errType = `POST_HTTP_${res.status}`;
        try {
          const j = JSON.parse(txt) as { error?: string; detail?: string };
          const msg = (j.error || j.detail || "").replace(/\s+/g, " ").trim();
          if (msg) errType = `POST_HTTP_${res.status}:${msg.slice(0, 90)}`;
        } catch {
          // ignore
        }
      }
      projectCrudSamples.push({
        durationMs,
        statusCode: res.status,
        ok: res.ok,
        bytes: Buffer.byteLength(txt),
        errorType: errType,
      });
      if (res.ok) {
        const parsed = JSON.parse(txt) as { project?: { id?: string } };
        createdId = parsed.project?.id ?? "";
      }
    } catch (err) {
      projectCrudSamples.push({
        durationMs: performance.now() - createStart,
        statusCode: 0,
        ok: false,
        bytes: 0,
        errorType: err instanceof Error ? err.message.slice(0, 60) : "NET_ERR",
      });
    }

    projectCrudSamples.push(
      await timedFetch(`${backendBaseUrl}/api/projects`, {
        method: "GET",
        headers: { Authorization: `Bearer ${user.token}` },
      })
    );

    if (createdId) {
      const updatedPayload = buildSyntheticProjectPayload(
        user,
        waveTag,
        camerasCatalog,
        objectsCatalog,
        true
      );
      projectCrudSamples.push(
        await timedFetch(`${backendBaseUrl}/api/projects/${encodeURIComponent(createdId)}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${user.token}`,
          },
          body: JSON.stringify(updatedPayload),
        })
      );
    }
  });

  phases.push({
    phaseId: "projects_mysql",
    title: "CRUD Proyectos Distintos (4 Cámaras, 6 Muros, 6 .GLB)",
    concurrency,
    stats: computeLatencyStats(projectCrudSamples, performance.now() - crudStart),
  });

  // Fase 4A: Simulación óptica concurrente en Python FastAPI
  const analyzeSamples: RequestSample[] = [];
  const analyzeStart = performance.now();
  await runConcurrentBatch(users, concurrency, async (user) => {
    const payload = userProjects.get(user.index)!;
    analyzeSamples.push(
      await timedFetch(`${backendBaseUrl}/api/simulation/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          cameras: payload.cameras,
          walls: payload.walls,
          objects: payload.objects,
        }),
      })
    );
  });
  phases.push({
    phaseId: "python_analyze",
    title: "Motor Óptico Python (POST /api/simulation/analyze)",
    concurrency,
    stats: computeLatencyStats(analyzeSamples, performance.now() - analyzeStart),
  });

  // Fase 4B: Ráfaga escalonada de exportación PDF (10 y 25 simultáneas)
  for (const pdfConcurrency of [10, 25]) {
    const pdfUsers = users.slice(0, pdfConcurrency);
    const pdfSamples: RequestSample[] = [];
    const pdfStart = performance.now();
    await runConcurrentBatch(pdfUsers, pdfConcurrency, async (user) => {
      const payload = userProjects.get(user.index)!;
      pdfSamples.push(
        await timedFetch(`${backendBaseUrl}/api/reports/export`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${user.token}`,
          },
          body: JSON.stringify(buildPdfExportPayload(user, payload)),
        })
      );
    });
    phases.push({
      phaseId: `pdf_burst_${pdfConcurrency}`,
      title: `Exportación PDF ReportLab (Ráfaga ${pdfConcurrency} simultáneas)`,
      concurrency: pdfConcurrency,
      stats: computeLatencyStats(pdfSamples, performance.now() - pdfStart),
    });
  }

  return phases;
}
