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
  wallType: "muro" | "vidrio";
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

export interface CctvProject {
  id: string;
  name: string;
  author: string;
  organization: string;
  notes: string;
  floorPlan: FloorPlanMetadata;
  cameras: PlacedCamera[];
  walls: PlacedWall[];
  objects: PlacedSceneObject[];
  updatedAt: string;
}
