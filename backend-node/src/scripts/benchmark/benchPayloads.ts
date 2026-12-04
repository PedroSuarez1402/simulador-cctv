/**
 * Constructores de cargas útiles sintéticas realistas (proyectos multi-cámara DORI/NVR/LPR,
 * muros opacos/vidrio y múltiples objetos 3D `.glb` del catálogo real).
 */
import { PERF_BENCH_PROJECT_PREFIX, VirtualUserSession } from "./benchTypes";

export interface CatalogObjectDto {
  id: string;
  name: string;
  typeKey: string;
  glbUrl: string;
  thumbnailUrl?: string | null;
  widthM: number;
  depthM: number;
  heightM: number;
  blocksVision: boolean;
}

export interface CatalogCameraDto {
  id: string;
  brand: string;
  model: string;
  megapixels: number;
  resolutionWidthPx?: number;
  resolutionHeightPx?: number;
  lensSpec: string;
  defaultFocalMm: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  irRangeM?: number;
  defaultReachM: number;
}

export function buildSyntheticProjectPayload(
  user: VirtualUserSession,
  waveTag: string,
  camerasCatalog: CatalogCameraDto[],
  objectsCatalog: CatalogObjectDto[],
  isUpdate = false
) {
  const camA = camerasCatalog[0];
  const camB = camerasCatalog[1 % Math.max(1, camerasCatalog.length)] ?? camA;

  const selectedObjects: CatalogObjectDto[] = [];
  if (objectsCatalog.length > 0) {
    for (let k = 0; k < 6; k++) {
      selectedObjects.push(objectsCatalog[(user.index + k * 5) % objectsCatalog.length]);
    }
  }

  const suffix = isUpdate ? " [Actualizado]" : "";
  const projectName = `${PERF_BENCH_PROJECT_PREFIX} ${waveTag}-U${String(user.index).padStart(3, "0")}${suffix}`;

  const cameras = [0, 1, 2, 3].map((idx) => {
    const spec = idx % 2 === 0 ? camA : camB;
    const isLpr = idx === 0;
    return {
      id: `cam-bench-${user.index}-${idx + 1}`,
      catalogId: spec?.id ?? null,
      name: `CAM-${String(idx + 1).padStart(2, "0")}`,
      brand: spec?.brand ?? "Dahua",
      model: spec?.model ?? "DH-IPC-HDBW3649E",
      xMeters: 2 + idx * 6.5,
      yMeters: idx % 2 === 0 ? 2.5 : 14.5,
      mountHeightM: 3.2,
      panDeg: idx * 75,
      tiltDeg: 18,
      focalLengthMm: spec?.defaultFocalMm ?? 2.8,
      lensSpec: spec?.lensSpec ?? "2.8",
      sensorWidthMm: spec?.sensorWidthMm ?? 5.37,
      sensorHeightMm: spec?.sensorHeightMm ?? 3.04,
      megapixels: spec?.megapixels ?? 4,
      resolutionWidthPx: spec?.resolutionWidthPx ?? 2560,
      resolutionHeightPx: spec?.resolutionHeightPx ?? 1440,
      irRangeM: spec?.irRangeM ?? 30,
      maxReachM: spec?.defaultReachM ?? 30,
      colorHex: "#005BAA",
      lprEnabled: isLpr,
      lprPlateStandard: isLpr ? "COL_PARTICULAR" : null,
      lprPlateHeightM: isLpr ? 0.55 : null,
      lprSpeedScenario: isLpr ? "parking_gate" : null,
      lprDesignSpeedKmh: isLpr ? 25 : null,
      lprLightingCondition: isLpr ? "day_night" : null,
      maxFps: isLpr ? 60 : 30,
      minShutterDenominator: isLpr ? 1000 : null,
      supportsHlc: isLpr,
      supportsSmartIr: true,
      lprProcessingMode: isLpr ? "edge_anpr" : null,
    };
  });

  const walls = [
    { id: `w-${user.index}-1`, x1Meters: 0, y1Meters: 0, x2Meters: 28, y2Meters: 0, heightM: 3.2, thicknessM: 0.2, wallType: "muro", shape_type: "line" },
    { id: `w-${user.index}-2`, x1Meters: 28, y1Meters: 0, x2Meters: 28, y2Meters: 18, heightM: 3.2, thicknessM: 0.2, wallType: "muro", shape_type: "line" },
    { id: `w-${user.index}-3`, x1Meters: 28, y1Meters: 18, x2Meters: 0, y2Meters: 18, heightM: 3.2, thicknessM: 0.2, wallType: "muro", shape_type: "line" },
    { id: `w-${user.index}-4`, x1Meters: 0, y1Meters: 18, x2Meters: 0, y2Meters: 0, heightM: 3.2, thicknessM: 0.2, wallType: "muro", shape_type: "line" },
    { id: `w-${user.index}-5`, x1Meters: 10, y1Meters: 0, x2Meters: 10, y2Meters: 11, heightM: 2.6, thicknessM: 0.12, wallType: "vidrio", shape_type: "line" },
    { id: `w-${user.index}-6`, x1Meters: 18, y1Meters: 6, x2Meters: 18, y2Meters: 18, heightM: 3.0, thicknessM: 0.2, wallType: "muro", shape_type: "line" },
  ];

  const objects = selectedObjects.map((obj, idx) => ({
    id: `obj-bench-${user.index}-${idx + 1}`,
    type: "custom_glb",
    label: obj.name,
    glbUrl: obj.glbUrl,
    xMeters: 4 + idx * 3.8,
    yMeters: 6 + (idx % 3) * 3.2,
    widthM: obj.widthM || 1.2,
    depthM: obj.depthM || 1.2,
    heightM: obj.heightM || 1.6,
    rotationDeg: (idx * 45) % 360,
    blocksVision: obj.blocksVision,
  }));

  return {
    name: projectName,
    author: user.fullName,
    organization: "Grupo ANS Benchmark",
    notes: isUpdate ? "Actualización concurrente DORI/NVR/LPR + objetos 3D GLB" : "Creación inicial",
    floorPlan: {
      name: "Plano_Bench_28x18m",
      dataUrl: null,
      widthPx: 1400,
      heightPx: 900,
      scalePxPerMeter: 50,
    },
    globalOffset3D: { x: 0, y: 0, z: 0 },
    cameras,
    walls,
    objects,
  };
}

export function buildPdfExportPayload(
  user: VirtualUserSession,
  projectPayload: ReturnType<typeof buildSyntheticProjectPayload>
) {
  return {
    format: "pdf",
    projectName: projectPayload.name,
    author: user.fullName,
    organization: "Grupo ANS Benchmark",
    notes: "Prueba de estrés ReportLab/Uvicorn",
    scalePxPerMeter: 50,
    totalWalls: projectPayload.walls.length,
    totalObstacles: projectPayload.objects.length,
    plan2dDataUrl: null,
    cameras: projectPayload.cameras.map((cam) => ({
      camera: cam,
      hfovDeg: 94.5,
      vfovDeg: 52.1,
      deadZoneM: 1.8,
      identificationM: 6.2,
      recognitionM: 12.4,
      observationM: 24.8,
      detectionM: 30.0,
      occludedPct: 12.5,
      povSnapshotDataUrl: null,
    })),
    nvrSizing: {
      retentionDays: 30,
      codec: "H.265",
      fps: 15,
      hoursPerDay: 24,
      sceneComplexity: "medium",
      cameraCount: projectPayload.cameras.length,
      totalBitrateMbps: 16.4,
      recommendedNvrBandwidthMbps: 24.6,
      totalStorageGb: 5313,
      totalStorageTb: 5.19,
      recommendedDrivesLabel: "1 × 6 TB WD Purple",
      totalPoeWatts: 34.0,
      recommendedPoeBudgetWatts: 45.0,
      recommendedSwitchPorts: 8,
      cameras: projectPayload.cameras.map((cam) => ({
        cameraName: cam.name,
        displayName: `${cam.brand} ${cam.model}`,
        resolutionLabel: "4 MP",
        bitrateMbps: 4.1,
        storageGb: 1328,
        effectivePowerWatts: 8.5,
      })),
    },
    lprValidations: [],
  };
}
