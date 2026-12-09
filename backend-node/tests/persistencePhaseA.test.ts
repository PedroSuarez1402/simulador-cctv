import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import cors from "cors";
import express from "express";
import { CctvSimulationFacade } from "../src/application/facades/CctvSimulationFacade";
import { prisma } from "../src/infrastructure/database/prismaClient";
import { ShadowUserSyncService } from "../src/infrastructure/security/ShadowUserSyncService";
import { FloorplanStorageAdapter } from "../src/infrastructure/storage/FloorplanStorageAdapter";
import { ProjectController } from "../src/presentation/controllers/ProjectController";
import { AuthenticatedRequest } from "../src/presentation/middlewares/authMiddleware";

// PNG mínimo válido (1x1 px transparente)
const TINY_PNG_BASE64 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const INVALID_PNG_BASE64 = `data:image/png;base64,${Buffer.from("NOT_A_VALID_PNG_IMAGE_DATA").toString("base64")}`;

const RUN_TAG = `phasea-${Date.now()}`;
const createdUserIds: bigint[] = [];
const createdProjectIds: string[] = [];
const createdFloorplanPaths: string[] = [];

function buildSamplePayload(overrides: Record<string, unknown> = {}) {
  return {
    name: `Proyecto Prueba ${RUN_TAG}`,
    author: "Ingeniero QA",
    organization: "Empresa Demo SaaS",
    organizationId: "org-acme-01",
    notes: "Prueba automatizada Fase A",
    floorPlan: { name: "Planta Baja.png", dataUrl: null, widthPx: 800, heightPx: 600, scalePxPerMeter: 50 },
    globalOffset3D: { x: 0, y: 0, z: 0 },
    cameras: [
      {
        id: "cam-01", catalogId: null, name: "CAM-01", brand: "Axis", model: "P1465",
        xMeters: 2, yMeters: 3, mountHeightM: 3, panDeg: 45, tiltDeg: 15, focalLengthMm: 2.8,
        lensSpec: "2.8", sensorWidthMm: 5.12, sensorHeightMm: 2.88, megapixels: 2, maxReachM: 25, colorHex: "#005BAA",
      },
    ],
    walls: [
      { id: "wall-01", x1Meters: 0, y1Meters: 0, x2Meters: 5, y2Meters: 0, heightM: 3, thicknessM: 0.2, wallType: "muro" },
    ],
    objects: [
      {
        id: "obj-01", type: "person", label: "Persona", glbUrl: "/models/person.glb",
        xMeters: 1, yMeters: 1, widthM: 0.6, depthM: 0.6, heightM: 1.75, rotationDeg: 0, blocksVision: true,
      },
    ],
    ...overrides,
  };
}

describe("Fase A: Persistencia SaaS, core_user_id, planos en disco y control de versiones", () => {
  let server: http.Server;
  let baseUrl = "";
  const facade = new CctvSimulationFacade();

  before(async () => {
    const app = express();
    app.use(cors({ origin: ["http://localhost:3000"], credentials: true }));
    app.use(express.json({ limit: "10mb" }));
    app.use(
      "/uploads/floorplans",
      express.static(FloorplanStorageAdapter.getUploadsDir(), {
        setHeaders: (res) => {
          res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
          res.setHeader("Vary", "Origin");
        },
      })
    );
    const controller = new ProjectController(facade);
    const injectTestUser = (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      const rawId = req.header("x-test-user-id");
      if (rawId) {
        (req as AuthenticatedRequest).user = {
          id: BigInt(rawId), coreUserId: `core-${rawId}`, email: `${rawId}@test.local`,
          roleId: 1, authMethod: "password", permissions: ["cctv.module.access"],
        };
      }
      next();
    };
    app.get("/api/projects", injectTestUser, controller.list);
    app.get("/api/projects/:id", injectTestUser, controller.getById);
    app.post("/api/projects", injectTestUser, controller.create);
    app.post("/api/projects/:id/duplicate", injectTestUser, controller.duplicate);
    app.put("/api/projects/:id", injectTestUser, controller.update);
    app.delete("/api/projects/:id", injectTestUser, controller.delete);

    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (createdProjectIds.length > 0) {
      await prisma.project.deleteMany({ where: { id: { in: createdProjectIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.usuario.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    for (const rel of createdFloorplanPaths) {
      FloorplanStorageAdapter.deleteByUrl(rel);
    }
    await prisma.$disconnect();
  });

  async function api(method: string, route: string, userId: bigint, body?: unknown) {
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers: { "Content-Type": "application/json", "x-test-user-id": String(userId) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  it("vincula usuarios históricos por correo y preserva ID y proyectos ante cambio de email usando core_user_id", async () => {
    const sync = new ShadowUserSyncService();
    const oldEmail = `${RUN_TAG}-legacy@ans.local`;
    const newEmail = `${RUN_TAG}-renamed@ans.local`;
    const coreSub = `sub-${RUN_TAG}`;

    const legacyUser = await prisma.usuario.create({
      data: { email: oldEmail, nombre: "Usuario Histórico", isActive: true, coreUserId: null },
    });
    createdUserIds.push(legacyUser.id);

    const legacyProj = await facade.saveProjectForUser(buildSamplePayload({ name: `Legacy-${RUN_TAG}` }), legacyUser.id);
    createdProjectIds.push(legacyProj.id);

    const linked = await sync.resolveLocalUser({ coreUserId: coreSub, email: oldEmail, fullName: "Usuario Histórico" });
    assert.equal(linked.id, legacyUser.id);

    const dbLinked = await prisma.usuario.findUnique({ where: { id: legacyUser.id } });
    assert.equal(dbLinked?.coreUserId, coreSub);

    const afterRename = await sync.resolveLocalUser({ coreUserId: coreSub, email: newEmail, fullName: "Nombre Actualizado" });
    assert.equal(afterRename.id, legacyUser.id);
    assert.equal(afterRename.email, newEmail);
    assert.equal(afterRename.nombre, "Nombre Actualizado");

    const projects = await facade.listProjectsForUser(afterRename.id);
    assert.ok(projects.some((p) => p.id === legacyProj.id));
  });

  it("externaliza planos Base64 a disco, conserva rutas existentes, valida firma y limpia por referencias", async () => {
    const owner = await prisma.usuario.create({
      data: { email: `${RUN_TAG}-fp@ans.local`, nombre: "Owner Planos", coreUserId: `sub-fp-${RUN_TAG}` },
    });
    createdUserIds.push(owner.id);

    // Rechaza Base64 con magic bytes inválidos
    const badRes = await api("POST", "/api/projects", owner.id, buildSamplePayload({
      floorPlan: { name: "corrupto.png", dataUrl: INVALID_PNG_BASE64, widthPx: 100, heightPx: 100, scalePxPerMeter: 50 },
    }));
    assert.equal(badRes.status, 400);

    // Guarda plano PNG válido Base64 -> se guarda como archivo en disco y en BD queda ruta relativa
    const createRes = await api("POST", "/api/projects", owner.id, buildSamplePayload({
      floorPlan: { name: "Plano Sede Norte.png", dataUrl: TINY_PNG_BASE64, widthPx: 100, heightPx: 100, scalePxPerMeter: 50 },
    }));
    assert.equal(createRes.status, 201);
    const projId = createRes.json.project.id as string;
    createdProjectIds.push(projId);

    const dbRow = await prisma.project.findUnique({ where: { id: projId } });
    assert.ok(dbRow?.floorPlanDataUrl?.startsWith("/uploads/floorplans/"));
    assert.ok(dbRow?.floorPlanDataUrl?.endsWith(".png"));
    const relPath = dbRow!.floorPlanDataUrl!;
    createdFloorplanPaths.push(relPath);

    const diskPath = path.join(FloorplanStorageAdapter.getUploadsDir(), path.basename(relPath));
    assert.equal(fs.existsSync(diskPath), true);
    const magic = fs.readFileSync(diskPath).subarray(0, 4);
    assert.deepEqual([...magic], [0x89, 0x50, 0x4e, 0x47]);

    // Sirve la imagen vía HTTP estático con cabeceras CORS válidas para Canvas/Three.js
    const imgHttp = await fetch(createRes.json.project.floorPlan.dataUrl, {
      headers: { Origin: "http://localhost:3000" },
    });
    assert.equal(imgHttp.status, 200);
    assert.equal(imgHttp.headers.get("access-control-allow-origin"), "http://localhost:3000");
    assert.equal(imgHttp.headers.get("cross-origin-resource-policy"), "cross-origin");
    assert.ok((imgHttp.headers.get("vary") ?? "").toLowerCase().includes("origin"));

    // Re-guardar enviando la URL pública existente no reescribe el archivo
    const reSaveRes = await api("PUT", `/api/projects/${projId}`, owner.id, buildSamplePayload({
      expectedVersion: 1,
      floorPlan: { name: "Plano Sede Norte.png", dataUrl: createRes.json.project.floorPlan.dataUrl, widthPx: 100, heightPx: 100, scalePxPerMeter: 50 },
    }));
    assert.equal(reSaveRes.status, 200);
    const dbAfter = await prisma.project.findUnique({ where: { id: projId } });
    assert.equal(dbAfter?.floorPlanDataUrl, relPath);

    // Duplicar comparte el archivo; borrar uno no borra del disco; borrar ambos sí lo elimina
    const dupRes = await api("POST", `/api/projects/${projId}/duplicate`, owner.id, {});
    assert.equal(dupRes.status, 201);
    const dupId = dupRes.json.project.id as string;
    createdProjectIds.push(dupId);

    const del1 = await api("DELETE", `/api/projects/${projId}`, owner.id);
    assert.equal(del1.status, 200);
    assert.equal(fs.existsSync(diskPath), true);

    const del2 = await api("DELETE", `/api/projects/${dupId}`, owner.id);
    assert.equal(del2.status, 200);
    assert.equal(fs.existsSync(diskPath), false);
  });

  it("aplica aislamiento 404 uniforme, listado ligero, duplicación y bloqueo optimista 409 VERSION_CONFLICT", async () => {
    const userA = await prisma.usuario.create({
      data: { email: `${RUN_TAG}-a@ans.local`, nombre: "Usuario A", coreUserId: `sub-a-${RUN_TAG}` },
    });
    const userB = await prisma.usuario.create({
      data: { email: `${RUN_TAG}-b@ans.local`, nombre: "Usuario B", coreUserId: `sub-b-${RUN_TAG}` },
    });
    createdUserIds.push(userA.id, userB.id);

    const createA = await api("POST", "/api/projects", userA.id, buildSamplePayload());
    assert.equal(createA.status, 201);
    const projId = createA.json.project.id as string;
    createdProjectIds.push(projId);
    assert.equal(createA.json.project.version, 1);
    assert.equal(createA.json.project.organizationId, "org-acme-01");

    // Usuario B recibe 404 uniforme en todas las operaciones sobre proyecto ajeno
    assert.equal((await api("GET", `/api/projects/${projId}`, userB.id)).status, 404);
    assert.equal((await api("PUT", `/api/projects/${projId}`, userB.id, buildSamplePayload())).status, 404);
    assert.equal((await api("POST", `/api/projects/${projId}/duplicate`, userB.id, {})).status, 404);
    assert.equal((await api("DELETE", `/api/projects/${projId}`, userB.id)).status, 404);

    // Listado ligero sin planos pesados
    const listA = await api("GET", "/api/projects", userA.id);
    assert.equal(listA.status, 200);
    const summary = listA.json.projects.find((p: { id: string }) => p.id === projId);
    assert.ok(summary);
    assert.equal(summary.version, 1);
    assert.equal(summary.organizationId, "org-acme-01");
    assert.equal(summary.cameraCount, 1);
    assert.equal(summary.wallCount, 1);
    assert.equal(summary.objectCount, 1);
    assert.equal("floorPlanDataUrl" in summary, false);
    assert.equal("floorPlan" in summary, false);

    // Duplicación nace en versión 1 con nuevos IDs compuestos
    const dupA = await api("POST", `/api/projects/${projId}/duplicate`, userA.id, { name: "Copia SaaS" });
    assert.equal(dupA.status, 201);
    createdProjectIds.push(dupA.json.project.id);
    assert.equal(dupA.json.project.version, 1);
    assert.equal(dupA.json.project.name, "Copia SaaS");
    assert.equal(dupA.json.project.cameras.length, 1);

    // Actualización con expectedVersion correcto -> v2
    const updOk = await api("PUT", `/api/projects/${projId}`, userA.id, buildSamplePayload({ expectedVersion: 1, name: "V2" }));
    assert.equal(updOk.status, 200);
    assert.equal(updOk.json.project.version, 2);

    // Actualización con expectedVersion obsoleto -> 409 VERSION_CONFLICT
    const updConflict = await api("PUT", `/api/projects/${projId}`, userA.id, buildSamplePayload({ expectedVersion: 1, name: "Stale" }));
    assert.equal(updConflict.status, 409);
    assert.equal(updConflict.json.code, "VERSION_CONFLICT");
    assert.equal(updConflict.json.currentVersion, 2);
    assert.equal(updConflict.json.expectedVersion, 1);

    // Actualización retrocompatible sin expectedVersion -> v3
    const updCompat = await api("PUT", `/api/projects/${projId}`, userA.id, buildSamplePayload({ name: "V3 Compat" }));
    assert.equal(updCompat.status, 200);
    assert.equal(updCompat.json.project.version, 3);
  });
});
