/**
 * Capa de Dominio: Tipos e Interfaces del Simulador CCTV.
 * Define las entidades para cámaras, catálogo, muros, obstáculos 3D, bandas DORI y estado del proyecto.
 */
export type WallType = "muro" | "vidrio";

export type WallShapeType = "line" | "rect" | "cyl" | "poly";

export interface WallGeometryParams {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  depth?: number;
  radius?: number;
  points?: Array<[number, number]>;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  h?: number;
}

export type GlbObjectType =
  | "person"
  | "vehicle_sedan"
  | "vehicle_van"
  | "desk_workstation"
  | "server_rack"
  | "turnstile"
  | "tree_foliage"
  | "door_frame"
  | "custom_glb";

export interface CameraCatalogItem {
  id: string;
  brand: string;
  model: string;
  category: "bullet" | "dome" | "turret" | "ptz" | "box";
  megapixels: number;
  lensSpec: string;
  defaultFocalMm: number;
  sensorFormatLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  defaultReachM: number;
  updatedAt?: string;
}

export interface PlacedCamera {
  id: string;
  catalogId: string | null;
  name: string;
  brand: string;
  model: string;
  xMeters: number;
  yMeters: number;
  mountHeightM: number;
  panDeg: number;
  tiltDeg: number;
  focalLengthMm: number;
  lensSpec: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  megapixels: number;
  maxReachM: number;
  colorHex: string;
}

export interface PlacedWall {
  id: string;
  x1Meters: number;
  y1Meters: number;
  x2Meters: number;
  y2Meters: number;
  heightM: number;
  thicknessM: number;
  wallType: WallType;
  shape_type?: WallShapeType;
  geometry?: WallGeometryParams;
}

export interface PlacedSceneObject {
  id: string;
  type: GlbObjectType;
  label: string;
  glbUrl: string;
  xMeters: number;
  yMeters: number;
  widthM: number;
  depthM: number;
  heightM: number;
  rotationDeg: number;
  blocksVision: boolean;
}

export interface FloorPlanMetadata {
  name: string;
  dataUrl: string | null;
  widthPx: number;
  heightPx: number;
  scalePxPerMeter: number;
}

export interface GlobalOffset3D {
  x: number;
  y: number;
  z: number;
}

export interface ProjectSceneState {
  projectName: string;
  author: string;
  organization: string;
  notes: string;
  floorPlan: FloorPlanMetadata;
  globalOffset3D?: GlobalOffset3D;
  cameras: PlacedCamera[];
  walls: PlacedWall[];
  objects: PlacedSceneObject[];
}

export interface SavedProjectSummary {
  id: string;
  userId: string | null;
  name: string;
  author: string;
  organization: string;
  floorPlanName: string;
  cameraCount: number;
  wallCount: number;
  objectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RemoteCctvProject {
  id: string;
  userId?: string | null;
  name: string;
  author: string;
  organization: string;
  notes: string;
  floorPlan: FloorPlanMetadata;
  globalOffset3D?: GlobalOffset3D;
  cameras: PlacedCamera[];
  walls: PlacedWall[];
  objects: PlacedSceneObject[];
  updatedAt: string;
}

export interface DoriBand {
  level: "identification" | "recognition" | "observation" | "detection";
  labelEs: string;
  ppmThreshold: number;
  startM: number;
  endM: number;
  widthAtEndM: number;
  colorHex: string;
}

export interface CameraAnalysisResult {
  cameraId: string;
  hfovDeg: number;
  vfovDeg: number;
  deadZoneM: number;
  deadZoneWidthM: number;
  effectiveReachM: number;
  fovWidthAtReachM: number;
  doriBands: DoriBand[];
  visibilityPolygonM: Array<[number, number]>;
  unoccludedConeM: Array<[number, number]>;
  occludedAreaRatio: number;
}

export interface GlbPresetDefinition {
  type: GlbObjectType;
  label: string;
  glbUrl: string;
  widthM: number;
  depthM: number;
  heightM: number;
  blocksVision: boolean;
  accentHex: string;
}

export const GLB_OBJECT_PRESETS: GlbPresetDefinition[] = [
  {
    type: "person",
    label: "Persona (1.75m)",
    glbUrl: "/models/person.glb",
    widthM: 0.55,
    depthM: 0.42,
    heightM: 1.75,
    blocksVision: false,
    accentHex: "#38bdf8",
  },
  {
    type: "vehicle_sedan",
    label: "Vehículo Sedán",
    glbUrl: "/models/vehicle_sedan.glb",
    widthM: 1.85,
    depthM: 4.5,
    heightM: 1.48,
    blocksVision: true,
    accentHex: "#60a5fa",
  },
  {
    type: "vehicle_van",
    label: "Furgoneta / Van",
    glbUrl: "/models/vehicle_van.glb",
    widthM: 2.05,
    depthM: 5.2,
    heightM: 2.25,
    blocksVision: true,
    accentHex: "#cbd5e1",
  },
  {
    type: "server_rack",
    label: "Rack Servidor 42U",
    glbUrl: "/models/server_rack.glb",
    widthM: 0.8,
    depthM: 1.0,
    heightM: 2.05,
    blocksVision: true,
    accentHex: "#34d399",
  },
  {
    type: "desk_workstation",
    label: "Puesto Trabajo",
    glbUrl: "/models/desk_workstation.glb",
    widthM: 1.4,
    depthM: 0.75,
    heightM: 1.15,
    blocksVision: false,
    accentHex: "#fbbf24",
  },
  {
    type: "turnstile",
    label: "Torniquete Acceso",
    glbUrl: "/models/turnstile.glb",
    widthM: 0.38,
    depthM: 1.2,
    heightM: 1.02,
    blocksVision: false,
    accentHex: "#a78bfa",
  },
  {
    type: "tree_foliage",
    label: "Árbol Exterior",
    glbUrl: "/models/tree_foliage.glb",
    widthM: 2.4,
    depthM: 2.4,
    heightM: 3.6,
    blocksVision: true,
    accentHex: "#22c55e",
  },
  {
    type: "door_frame",
    label: "Puerta Abatible",
    glbUrl: "/models/door_frame.glb",
    widthM: 0.95,
    depthM: 0.2,
    heightM: 2.1,
    blocksVision: true,
    accentHex: "#f97316",
  },
];

export const DEFAULT_LOCAL_CATALOG: CameraCatalogItem[] = [
  {
    id: "cat-dome-2mp-28",
    brand: "OptiSec",
    model: "DomeHD-200F",
    category: "dome",
    megapixels: 2,
    lensSpec: "2.8",
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/2.8"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.04,
    defaultReachM: 22,
  },
  {
    id: "cat-turret-4mp-28",
    brand: "OptiSec",
    model: "TurretPro-400W",
    category: "turret",
    megapixels: 4,
    lensSpec: "2.8 4.0 6.0",
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/2.7"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.02,
    defaultReachM: 28,
  },
  {
    id: "cat-bullet-4mp-vari",
    brand: "OptiSec",
    model: "BulletVF-412Z",
    category: "bullet",
    megapixels: 4,
    lensSpec: "2.8-12",
    defaultFocalMm: 4.0,
    sensorFormatLabel: '1/2.8"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.04,
    defaultReachM: 38,
  },
  {
    id: "cat-turret-8mp-4k",
    brand: "VigiCore",
    model: "Ultra4K-800T",
    category: "turret",
    megapixels: 8,
    lensSpec: "2.8 4.0",
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/1.8"',
    sensorWidthMm: 7.18,
    sensorHeightMm: 4.04,
    defaultReachM: 36,
  },
  {
    id: "cat-bullet-8mp-lpr",
    brand: "VigiCore",
    model: "TeleLPR-832",
    category: "bullet",
    megapixels: 8,
    lensSpec: "8-32",
    defaultFocalMm: 12.0,
    sensorFormatLabel: '1/1.8"',
    sensorWidthMm: 7.18,
    sensorHeightMm: 4.04,
    defaultReachM: 60,
  },
  {
    id: "cat-pano-12mp-wide",
    brand: "NovaVision",
    model: "WideMatrix-12M",
    category: "dome",
    megapixels: 12,
    lensSpec: "1.8 2.8",
    defaultFocalMm: 1.8,
    sensorFormatLabel: '1/1.2"',
    sensorWidthMm: 10.67,
    sensorHeightMm: 6.0,
    defaultReachM: 32,
  },
];
