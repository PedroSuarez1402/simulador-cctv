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

export type CameraCategoryType =
  | "bullet"
  | "dome"
  | "turret"
  | "ptz"
  | "fisheye"
  | "multisensor"
  | "box";

export type CameraLensType =
  | "fixed"
  | "varifocal_manual"
  | "motorized_zoom"
  | "fisheye";

export type SceneObjectCategory =
  | "personas"
  | "vehiculos"
  | "mobiliario"
  | "accesos"
  | "infraestructura"
  | "vegetacion"
  | "arquitectura"
  | "personalizado";

export interface SceneObjectCatalogItem {
  id: string;
  name: string;
  category: SceneObjectCategory;
  typeKey: GlbObjectType | string;
  glbUrl: string;
  thumbnailUrl?: string | null;
  widthM: number;
  depthM: number;
  heightM: number;
  blocksVision: boolean;
  accentHex: string;
  isBuiltIn: boolean;
  createdByUserId?: string | null;
  createdByName?: string | null;
  updatedAt?: string;
}

export interface CameraCatalogItem {
  id: string;
  brand: string;
  model: string;
  partNumber?: string | null;
  category: CameraCategoryType;
  megapixels: number;
  resolutionWidthPx?: number;
  resolutionHeightPx?: number;
  lensType?: CameraLensType;
  lensSpec: string;
  minFocalMm?: number;
  maxFocalMm?: number;
  defaultFocalMm: number;
  officialHfovDeg?: number | null;
  officialVfovDeg?: number | null;
  sensorFormatLabel: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  irRangeM?: number;
  defaultReachM: number;
  wdrDb?: number | null;
  maxFps?: number | null;
  minShutterDenominator?: number | null;
  supportsHlc?: boolean | null;
  supportsSmartIr?: boolean | null;
  lprProcessingMode?: LprProcessingMode | null;
  ipRating?: string | null;
  ikRating?: string | null;
  powerSpec?: string | null;
  createdByUserId?: string | null;
  createdByName?: string | null;
  updatedAt?: string;
}

export type LprPlateStandardId =
  | "colombia"
  | "mercosur"
  | "north_america"
  | "europe"
  | "custom";

export type LprSpeedScenarioId =
  | "access_gate"
  | "urban_lane"
  | "highway_toll";

export type LprLightingCondition = "day_night" | "day_only";

export type LprProcessingMode = "none" | "vms_server" | "edge_anpr";

export interface PlacedCamera {
  id: string;
  catalogId: string | null;
  name: string;
  brand: string;
  model: string;
  category?: CameraCategoryType;
  partNumber?: string | null;
  lensType?: CameraLensType;
  sensorFormatLabel?: string;
  minFocalMm?: number;
  maxFocalMm?: number;
  wdrDb?: number | null;
  maxFps?: number | null;
  minShutterDenominator?: number | null;
  supportsHlc?: boolean | null;
  supportsSmartIr?: boolean | null;
  lprProcessingMode?: LprProcessingMode | null;
  ipRating?: string | null;
  ikRating?: string | null;
  powerSpec?: string | null;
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
  resolutionWidthPx?: number;
  resolutionHeightPx?: number;
  officialHfovDeg?: number | null;
  officialVfovDeg?: number | null;
  irRangeM?: number;
  maxReachM: number;
  colorHex: string;
  lprEnabled?: boolean;
  lprPlateStandard?: LprPlateStandardId;
  lprCustomPlateWidthMm?: number;
  lprCustomPlateHeightMm?: number;
  lprPlateHeightM?: number;
  lprSpeedScenario?: LprSpeedScenarioId;
  lprDesignSpeedKmh?: number;
  lprLightingCondition?: LprLightingCondition;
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

export type VideoCodecType = "H.264" | "H.265" | "H.265+";

export type SceneComplexityType = "low" | "medium" | "high";

export interface ProjectNvrSizingConfig {
  retentionDays: number;
  codec: VideoCodecType;
  fps: number;
  hoursPerDay: number;
  sceneComplexity: SceneComplexityType;
  poeWattsOverrides?: Record<string, number>;
}

export type NvrSizingConfig = ProjectNvrSizingConfig;

export interface ProjectSceneState {
  projectName: string;
  author: string;
  organization: string;
  notes: string;
  floorPlan: FloorPlanMetadata;
  globalOffset3D?: GlobalOffset3D;
  nvrSizingConfig?: ProjectNvrSizingConfig;
  cameras: PlacedCamera[];
  walls: PlacedWall[];
  objects: PlacedSceneObject[];
}

export interface SavedProjectSummary {
  id: string;
  userId: string | null;
  organizationId?: string | null;
  version?: number;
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
  organizationId?: string | null;
  version?: number;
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
  theoreticalHfovDeg?: number;
  theoreticalVfovDeg?: number;
  horizontalPixels?: number;
  verticalPixels?: number;
  deadZoneM: number;
  deadZoneWidthM: number;
  effectiveReachM: number;
  fovWidthAtReachM: number;
  irRangeM?: number;
  irExceeded?: boolean;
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

export const DEFAULT_LOCAL_SCENE_OBJECT_CATALOG: SceneObjectCatalogItem[] = [
  {
    id: "obj-cat-person",
    name: "Persona (1.75m)",
    category: "personas",
    typeKey: "person",
    glbUrl: "/models/person.glb",
    widthM: 0.55,
    depthM: 0.42,
    heightM: 1.75,
    blocksVision: false,
    accentHex: "#38bdf8",
    isBuiltIn: true,
  },
  {
    id: "obj-cat-vehicle-sedan",
    name: "Vehículo Sedán",
    category: "vehiculos",
    typeKey: "vehicle_sedan",
    glbUrl: "/models/vehicle_sedan.glb",
    widthM: 1.85,
    depthM: 4.5,
    heightM: 1.48,
    blocksVision: true,
    accentHex: "#60a5fa",
    isBuiltIn: true,
  },
  {
    id: "obj-cat-vehicle-van",
    name: "Furgoneta / Van",
    category: "vehiculos",
    typeKey: "vehicle_van",
    glbUrl: "/models/vehicle_van.glb",
    widthM: 2.05,
    depthM: 5.2,
    heightM: 2.25,
    blocksVision: true,
    accentHex: "#cbd5e1",
    isBuiltIn: true,
  },
  {
    id: "obj-cat-server-rack",
    name: "Rack Servidor 42U",
    category: "infraestructura",
    typeKey: "server_rack",
    glbUrl: "/models/server_rack.glb",
    widthM: 0.8,
    depthM: 1.0,
    heightM: 2.05,
    blocksVision: true,
    accentHex: "#34d399",
    isBuiltIn: true,
  },
  {
    id: "obj-cat-desk-workstation",
    name: "Puesto Trabajo",
    category: "mobiliario",
    typeKey: "desk_workstation",
    glbUrl: "/models/desk_workstation.glb",
    widthM: 1.4,
    depthM: 0.75,
    heightM: 1.15,
    blocksVision: false,
    accentHex: "#fbbf24",
    isBuiltIn: true,
  },
  {
    id: "obj-cat-turnstile",
    name: "Torniquete Acceso",
    category: "accesos",
    typeKey: "turnstile",
    glbUrl: "/models/turnstile.glb",
    widthM: 0.38,
    depthM: 1.2,
    heightM: 1.02,
    blocksVision: false,
    accentHex: "#a78bfa",
    isBuiltIn: true,
  },
  {
    id: "obj-cat-tree-foliage",
    name: "Árbol Exterior",
    category: "vegetacion",
    typeKey: "tree_foliage",
    glbUrl: "/models/tree_foliage.glb",
    widthM: 2.4,
    depthM: 2.4,
    heightM: 3.6,
    blocksVision: true,
    accentHex: "#22c55e",
    isBuiltIn: true,
  },
  {
    id: "obj-cat-door-frame",
    name: "Puerta Abatible",
    category: "arquitectura",
    typeKey: "door_frame",
    glbUrl: "/models/door_frame.glb",
    widthM: 0.95,
    depthM: 0.2,
    heightM: 2.1,
    blocksVision: true,
    accentHex: "#f97316",
    isBuiltIn: true,
  },
];

export const DEFAULT_LOCAL_CATALOG: CameraCatalogItem[] = [
  {
    id: "cat-dahua-hdbw3649e",
    brand: "Dahua",
    model: "DH-IPC-HDBW3649E-S-IL",
    partNumber: "DH-IPC-HDBW3649E-S-IL-0280B",
    category: "dome",
    megapixels: 6,
    resolutionWidthPx: 3288,
    resolutionHeightPx: 1850,
    lensType: "fixed",
    lensSpec: "2.8 3.6",
    minFocalMm: 2.8,
    maxFocalMm: 3.6,
    defaultFocalMm: 2.8,
    officialHfovDeg: 104,
    officialVfovDeg: 55,
    sensorFormatLabel: '1/2.7"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.02,
    irRangeM: 30,
    defaultReachM: 30,
    wdrDb: 120,
    ipRating: "IP67",
    ikRating: "IK10",
    powerSpec: "12VDC / PoE (802.3af)",
  },
  {
    id: "cat-dome-2mp-28",
    brand: "OptiSec",
    model: "DomeHD-200F",
    partNumber: "OS-DM200F-28",
    category: "dome",
    megapixels: 2,
    resolutionWidthPx: 1920,
    resolutionHeightPx: 1080,
    lensType: "fixed",
    lensSpec: "2.8",
    minFocalMm: 2.8,
    maxFocalMm: 2.8,
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/2.8"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.04,
    irRangeM: 30,
    defaultReachM: 22,
    wdrDb: 120,
    ipRating: "IP67",
    ikRating: "IK10",
    powerSpec: "12VDC / PoE",
  },
  {
    id: "cat-turret-4mp-28",
    brand: "OptiSec",
    model: "TurretPro-400W",
    partNumber: "OS-TR400W-28",
    category: "turret",
    megapixels: 4,
    resolutionWidthPx: 2688,
    resolutionHeightPx: 1520,
    lensType: "fixed",
    lensSpec: "2.8 4.0 6.0",
    minFocalMm: 2.8,
    maxFocalMm: 6.0,
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/2.7"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.02,
    irRangeM: 30,
    defaultReachM: 28,
    wdrDb: 120,
    ipRating: "IP67",
    powerSpec: "12VDC / PoE",
  },
  {
    id: "cat-bullet-4mp-vari",
    brand: "OptiSec",
    model: "BulletVF-412Z",
    partNumber: "OS-BL412Z-VF",
    category: "bullet",
    megapixels: 4,
    resolutionWidthPx: 2688,
    resolutionHeightPx: 1520,
    lensType: "motorized_zoom",
    lensSpec: "2.8-12",
    minFocalMm: 2.8,
    maxFocalMm: 12.0,
    defaultFocalMm: 4.0,
    sensorFormatLabel: '1/2.8"',
    sensorWidthMm: 5.37,
    sensorHeightMm: 3.04,
    irRangeM: 50,
    defaultReachM: 38,
    wdrDb: 120,
    ipRating: "IP67",
    ikRating: "IK10",
    powerSpec: "12VDC / PoE",
  },
  {
    id: "cat-turret-8mp-4k",
    brand: "VigiCore",
    model: "Ultra4K-800T",
    partNumber: "VC-U4K800T",
    category: "turret",
    megapixels: 8,
    resolutionWidthPx: 3840,
    resolutionHeightPx: 2160,
    lensType: "fixed",
    lensSpec: "2.8 4.0",
    minFocalMm: 2.8,
    maxFocalMm: 4.0,
    defaultFocalMm: 2.8,
    sensorFormatLabel: '1/1.8"',
    sensorWidthMm: 7.18,
    sensorHeightMm: 4.04,
    irRangeM: 40,
    defaultReachM: 36,
    wdrDb: 120,
    ipRating: "IP67",
    powerSpec: "12VDC / PoE",
  },
  {
    id: "cat-bullet-8mp-lpr",
    brand: "VigiCore",
    model: "TeleLPR-832",
    partNumber: "VC-LPR832-Z",
    category: "bullet",
    megapixels: 8,
    resolutionWidthPx: 3840,
    resolutionHeightPx: 2160,
    lensType: "motorized_zoom",
    lensSpec: "8-32",
    minFocalMm: 8.0,
    maxFocalMm: 32.0,
    defaultFocalMm: 12.0,
    sensorFormatLabel: '1/1.8"',
    sensorWidthMm: 7.18,
    sensorHeightMm: 4.04,
    irRangeM: 80,
    defaultReachM: 60,
    wdrDb: 140,
    maxFps: 60,
    minShutterDenominator: 10000,
    supportsHlc: true,
    supportsSmartIr: true,
    lprProcessingMode: "edge_anpr",
    ipRating: "IP67",
    ikRating: "IK10",
    powerSpec: "12VDC / PoE+",
  },
  {
    id: "cat-pano-12mp-wide",
    brand: "NovaVision",
    model: "WideMatrix-12M",
    partNumber: "NV-WM12M-18",
    category: "dome",
    megapixels: 12,
    resolutionWidthPx: 4000,
    resolutionHeightPx: 3000,
    lensType: "fixed",
    lensSpec: "1.8 2.8",
    minFocalMm: 1.8,
    maxFocalMm: 2.8,
    defaultFocalMm: 1.8,
    sensorFormatLabel: '1/1.2"',
    sensorWidthMm: 10.67,
    sensorHeightMm: 6.0,
    irRangeM: 30,
    defaultReachM: 32,
    wdrDb: 120,
    ipRating: "IP67",
    ikRating: "IK10",
    powerSpec: "12VDC / PoE",
  },
];
