/**
 * Patrón Creacional: Factory Method (refactoring.guru/design-patterns/factory-method)
 * Genera un plano arquitectónico base calibrado (1200x750 px a 25 px/m = 48m x 30m)
 * y una escena corporativa de CCTV preconfigurada con cámaras, muros ('muro' + 'vidrio') y modelos 3D .glb.
 */
import { ProjectSceneState } from "../types";

export function generateDemoFloorPlanDataUrl(): {
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  scalePxPerMeter: number;
} {
  const widthPx = 1200;
  const heightPx = 750;
  const scalePxPerMeter = 25; // 48m x 30m real scale

  if (typeof document === "undefined") {
    return { dataUrl: "", widthPx, heightPx, scalePxPerMeter };
  }

  const canvas = document.createElement("canvas");
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { dataUrl: "", widthPx, heightPx, scalePxPerMeter };
  }

  // Architectural blueprint light-slate paper background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Fine 1-meter grid + bold 5-meter grid
  for (let x = 0; x <= widthPx; x += scalePxPerMeter) {
    const isMajor = (x / scalePxPerMeter) % 5 === 0;
    ctx.strokeStyle = isMajor ? "#cbd5e1" : "#e2e8f0";
    ctx.lineWidth = isMajor ? 1.1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, heightPx);
    ctx.stroke();
  }
  for (let y = 0; y <= heightPx; y += scalePxPerMeter) {
    const isMajor = (y / scalePxPerMeter) % 5 === 0;
    ctx.strokeStyle = isMajor ? "#cbd5e1" : "#e2e8f0";
    ctx.lineWidth = isMajor ? 1.1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(widthPx, y);
    ctx.stroke();
  }

  const m = (meters: number) => meters * scalePxPerMeter;

  // Exterior parking zone on right (x: 34m..46m, y: 3m..27m)
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(m(34), m(3), m(12), m(24));
  ctx.strokeStyle = "#94a3b8";
  ctx.setLineDash([8, 6]);
  for (let py = 6; py <= 22; py += 3.2) {
    ctx.beginPath();
    ctx.moveTo(m(35), m(py));
    ctx.lineTo(m(41), m(py));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Interior floor zones
  const zones = [
    { x: 3, y: 3, w: 15, h: 12, fill: "#eff6ff", title: "RECEPCIÓN Y ACCESO", sub: "15.0 m × 12.0 m" },
    { x: 18, y: 3, w: 16, h: 12, fill: "#ecfdf5", title: "CENTRO DE DATOS (CPD)", sub: "16.0 m × 12.0 m" },
    { x: 3, y: 15, w: 31, h: 12, fill: "#fefce8", title: "SALA OPERATIVA / OFICINAS", sub: "31.0 m × 12.0 m" },
  ];

  for (const z of zones) {
    ctx.fillStyle = z.fill;
    ctx.fillRect(m(z.x), m(z.y), m(z.w), m(z.h));
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(m(z.x), m(z.y), m(z.w), m(z.h));

    ctx.fillStyle = "#334155";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText(z.title, m(z.x) + 14, m(z.y) + 26);
    ctx.fillStyle = "#64748b";
    ctx.font = "12px sans-serif";
    ctx.fillText(z.sub, m(z.x) + 14, m(z.y) + 44);
  }

  ctx.fillStyle = "#334155";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("ESTACIONAMIENTO EXTERIOR", m(34.6), m(4.2));
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "#475569";
  ctx.fillText("12.0 m × 24.0 m | Cota ref: 10.0 m", m(34.6), m(5.0));

  // Reference 10m architectural scale bar at bottom
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(m(3), m(28.6));
  ctx.lineTo(m(13), m(28.6));
  ctx.moveTo(m(3), m(28.3));
  ctx.lineTo(m(3), m(28.9));
  ctx.moveTo(m(13), m(28.3));
  ctx.lineTo(m(13), m(28.9));
  ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 12px sans-serif";
  ctx.fillText("Referencia de Calibración: 10.00 m", m(3.4), m(28.2));

  return {
    dataUrl: canvas.toDataURL("image/png"),
    widthPx,
    heightPx,
    scalePxPerMeter,
  };
}

export function createInitialDemoProject(authorName?: string): ProjectSceneState {
  const plan = generateDemoFloorPlanDataUrl();
  return {
    projectName: "Sede Corporativa & Centro de Datos",
    author: authorName?.trim() || "Ingeniería CCTV",
    organization: "Grupo ANS",
    notes:
      "Diseño base con cobertura DORI IEC 62676-4, tabiquería opaca y de vidrio templado, y modelos 3D optimizados en formato .glb.",
    floorPlan: {
      name: "Plano_Planta_Corporativa_Base.png",
      dataUrl: plan.dataUrl || null,
      widthPx: plan.widthPx,
      heightPx: plan.heightPx,
      scalePxPerMeter: plan.scalePxPerMeter,
    },
    globalOffset3D: { x: 0, y: 0, z: 0 },
    cameras: [
      {
        id: "cam-01",
        catalogId: "cat-turret-4mp-28",
        name: "CAM-01 Recepción",
        brand: "OptiSec",
        model: "TurretPro-400W",
        xMeters: 4.0,
        yMeters: 4.2,
        mountHeightM: 3.0,
        panDeg: 35,
        tiltDeg: 16,
        focalLengthMm: 2.8,
        lensSpec: "2.8 4.0 6.0",
        sensorWidthMm: 5.37,
        sensorHeightMm: 3.02,
        megapixels: 4,
        maxReachM: 20,
        colorHex: "#0ea5e9",
      },
      {
        id: "cam-02",
        catalogId: "cat-turret-8mp-4k",
        name: "CAM-02 Sala CPD 4K",
        brand: "VigiCore",
        model: "Ultra4K-800T",
        xMeters: 19.2,
        yMeters: 4.2,
        mountHeightM: 3.1,
        panDeg: 32,
        tiltDeg: 18,
        focalLengthMm: 2.8,
        lensSpec: "2.8 4.0",
        sensorWidthMm: 7.18,
        sensorHeightMm: 4.04,
        megapixels: 8,
        maxReachM: 22,
        colorHex: "#8b5cf6",
      },
      {
        id: "cam-03",
        catalogId: "cat-bullet-4mp-vari",
        name: "CAM-03 Sala Operativa",
        brand: "OptiSec",
        model: "BulletVF-412Z",
        xMeters: 4.2,
        yMeters: 25.5,
        mountHeightM: 3.2,
        panDeg: -16,
        tiltDeg: 14,
        focalLengthMm: 4.0,
        lensSpec: "2.8-12",
        sensorWidthMm: 5.37,
        sensorHeightMm: 3.04,
        megapixels: 4,
        maxReachM: 28,
        colorHex: "#10b981",
      },
      {
        id: "cam-04",
        catalogId: "cat-bullet-8mp-lpr",
        name: "CAM-04 Parking LPR",
        brand: "VigiCore",
        model: "TeleLPR-832",
        xMeters: 39.8,
        yMeters: 25.8,
        mountHeightM: 3.5,
        panDeg: -95,
        tiltDeg: 11,
        focalLengthMm: 8.0,
        lensSpec: "8-32",
        sensorWidthMm: 7.18,
        sensorHeightMm: 4.04,
        megapixels: 8,
        maxReachM: 26,
        colorHex: "#f59e0b",
      },
    ],
    walls: [
      // Outer building perimeter (opaque 'muro')
      { id: "w-1", x1Meters: 3, y1Meters: 3, x2Meters: 34, y2Meters: 3, heightM: 3.2, thicknessM: 0.22, wallType: "muro" },
      { id: "w-2", x1Meters: 34, y1Meters: 3, x2Meters: 34, y2Meters: 27, heightM: 3.2, thicknessM: 0.22, wallType: "muro" },
      { id: "w-3", x1Meters: 34, y1Meters: 27, x2Meters: 3, y2Meters: 27, heightM: 3.2, thicknessM: 0.22, wallType: "muro" },
      { id: "w-4", x1Meters: 3, y1Meters: 27, x2Meters: 3, y2Meters: 3, heightM: 3.2, thicknessM: 0.22, wallType: "muro" },
      // Partition between Reception and Data Center (opaque 'muro' with doorway gap)
      { id: "w-5", x1Meters: 18, y1Meters: 3, x2Meters: 18, y2Meters: 10.5, heightM: 3.0, thicknessM: 0.18, wallType: "muro" },
      { id: "w-6", x1Meters: 18, y1Meters: 12.2, x2Meters: 18, y2Meters: 15, heightM: 3.0, thicknessM: 0.18, wallType: "muro" },
      // Glass partition ('vidrio' — lets camera vision pass!) between Reception and Open Office
      { id: "w-7", x1Meters: 3, y1Meters: 15, x2Meters: 18, y2Meters: 15, heightM: 2.8, thicknessM: 0.1, wallType: "vidrio" },
      // Opaque wall between Data Center and Open Office
      { id: "w-8", x1Meters: 18, y1Meters: 15, x2Meters: 34, y2Meters: 15, heightM: 3.0, thicknessM: 0.18, wallType: "muro" },
    ],
    objects: [
      {
        id: "obj-turn-1",
        type: "turnstile",
        label: "Torniquete Acceso 1",
        glbUrl: "/models/turnstile.glb",
        xMeters: 9.5,
        yMeters: 8.5,
        widthM: 0.38,
        depthM: 1.2,
        heightM: 1.02,
        rotationDeg: 0,
        blocksVision: false,
      },
      {
        id: "obj-person-1",
        type: "person",
        label: "Visitante Recepción",
        glbUrl: "/models/person.glb",
        xMeters: 10.6,
        yMeters: 9.4,
        widthM: 0.55,
        depthM: 0.42,
        heightM: 1.75,
        rotationDeg: -140,
        blocksVision: false,
      },
      {
        id: "obj-rack-1",
        type: "server_rack",
        label: "Rack Servidor A1",
        glbUrl: "/models/server_rack.glb",
        xMeters: 25.0,
        yMeters: 7.5,
        widthM: 0.85,
        depthM: 1.05,
        heightM: 2.05,
        rotationDeg: 0,
        blocksVision: true,
      },
      {
        id: "obj-rack-2",
        type: "server_rack",
        label: "Rack Servidor A2",
        glbUrl: "/models/server_rack.glb",
        xMeters: 26.5,
        yMeters: 9.2,
        widthM: 0.85,
        depthM: 1.05,
        heightM: 2.05,
        rotationDeg: 0,
        blocksVision: true,
      },
      {
        id: "obj-desk-1",
        type: "desk_workstation",
        label: "Isla Operativa 1",
        glbUrl: "/models/desk_workstation.glb",
        xMeters: 13.5,
        yMeters: 20.5,
        widthM: 1.5,
        depthM: 0.8,
        heightM: 1.15,
        rotationDeg: 90,
        blocksVision: false,
      },
      {
        id: "obj-person-2",
        type: "person",
        label: "Operador Sala",
        glbUrl: "/models/person.glb",
        xMeters: 19.0,
        yMeters: 21.0,
        widthM: 0.55,
        depthM: 0.42,
        heightM: 1.75,
        rotationDeg: -90,
        blocksVision: false,
      },
      {
        id: "obj-car-1",
        type: "vehicle_sedan",
        label: "Vehículo Visitante",
        glbUrl: "/models/vehicle_sedan.glb",
        xMeters: 38.2,
        yMeters: 11.2,
        widthM: 1.85,
        depthM: 4.5,
        heightM: 1.48,
        rotationDeg: 90,
        blocksVision: true,
      },
      {
        id: "obj-tree-1",
        type: "tree_foliage",
        label: "Árbol Perimetral",
        glbUrl: "/models/tree_foliage.glb",
        xMeters: 43.2,
        yMeters: 16.5,
        widthM: 2.3,
        depthM: 2.3,
        heightM: 3.5,
        rotationDeg: 0,
        blocksVision: true,
      },
    ],
  };
}

/**
 * Genera un proyecto completamente limpio (sin cámaras, muros ni objetos)
 * para trazado manual o carga de planos personalizados desde cero.
 */
export function createEmptyProject(authorName?: string): ProjectSceneState {
  return {
    projectName: "Nuevo Proyecto CCTV",
    author: authorName?.trim() || "Ingeniería CCTV",
    organization: "Grupo ANS",
    notes: "Lienzo limpio sin muros ni cámaras predefinidas.",
    floorPlan: {
      dataUrl: "",
      widthPx: 1200,
      heightPx: 750,
      scalePxPerMeter: 25,
      name: "Lienzo en Blanco (48m x 30m)",
    },
    globalOffset3D: { x: 0, y: 0, z: 0 },
    cameras: [],
    walls: [],
    objects: [],
  };
}
