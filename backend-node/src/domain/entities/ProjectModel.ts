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
  resolutionWidthPx?: number | null;
  resolutionHeightPx?: number | null;
  officialHfovDeg?: number | null;
  officialVfovDeg?: number | null;
  irRangeM?: number | null;
  maxReachM: number;
  colorHex: string;
  lprEnabled?: boolean;
  lprPlateStandard?: string | null;
  lprCustomPlateWidthMm?: number | null;
  lprCustomPlateHeightMm?: number | null;
  lprPlateHeightM?: number | null;
  lprSpeedScenario?: string | null;
  lprDesignSpeedKmh?: number | null;
  lprLightingCondition?: string | null;
  maxFps?: number | null;
  minShutterDenominator?: number | null;
  supportsHlc?: boolean | null;
  supportsSmartIr?: boolean | null;
  lprProcessingMode?: string | null;
}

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

export interface PlacedWall {
  id: string;
  x1Meters: number;
  y1Meters: number;
  x2Meters: number;
  y2Meters: number;
  heightM: number;
  thicknessM: number;
  wallType: "muro" | "vidrio";
  shape_type?: WallShapeType;
  geometry?: WallGeometryParams;
}

export interface PlacedSceneObject {
  id: string;
  type:
    | "person"
    | "vehicle_sedan"
    | "vehicle_van"
    | "desk_workstation"
    | "server_rack"
    | "turnstile"
    | "tree_foliage"
    | "door_frame"
    | "custom_glb";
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

export interface ProjectSummary {
  id: string;
  userId: string | null;
  organizationId: string | null;
  version: number;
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

export interface CctvProject {
  id: string;
  userId?: string | null;
  organizationId?: string | null;
  version: number;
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

export type ProjectSaveInput = Omit<CctvProject, "id" | "updatedAt" | "version"> & {
  id?: string;
  version?: number;
  expectedVersion?: number;
};
