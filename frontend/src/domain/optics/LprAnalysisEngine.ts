/**
 * Capa de Dominio - Óptica LPR/ANPR: LprAnalysisEngine
 * Motor matemático puro (sin dependencias de React ni Three.js) para validar
 * lectura automática de matrículas vehiculares (LPR / ANPR) con estándares
 * internacionales de placas y dimensiones personalizadas.
 */
import {
  CameraCatalogItem,
  PlacedCamera,
  PlacedSceneObject,
  ProjectSceneState,
  SceneObjectCatalogItem,
} from "../types";
import { resolveObjectLongitudinalAxis2D } from "../geometry/SceneTransform3D";
import { resolvePlacedCameraSpecs } from "./CameraMetadataResolver";
import {
  LPR_MAX_HORIZ_APTO_DEG,
  LPR_MAX_HORIZ_MARGINAL_DEG,
  LPR_MAX_VERT_APTO_DEG,
  LPR_MAX_VERT_MARGINAL_DEG,
  LPR_MIN_PX_APTO,
  LPR_MIN_PX_MARGINAL,
  LPR_PLATE_STANDARDS,
  LprPlateStandard,
  ResolvedLprConfig,
  resolveCameraLprConfig,
} from "./LprPlateStandards";
import { getHorizontalPixelsFromMp, parseLensSpec } from "./OpticalStrategy";
import { isTargetVisibleFromCamera } from "./TargetVisibilityEvaluator";

export {
  LPR_MAX_HORIZ_APTO_DEG,
  LPR_MAX_HORIZ_MARGINAL_DEG,
  LPR_MAX_VERT_APTO_DEG,
  LPR_MAX_VERT_MARGINAL_DEG,
  LPR_MIN_PX_APTO,
  LPR_MIN_PX_MARGINAL,
  LPR_PLATE_STANDARDS,
  resolveCameraLprConfig,
};
export type { LprPlateStandard, ResolvedLprConfig };

export interface CameraLprZone {
  config: ResolvedLprConfig;
  resolutionWidthPx: number;
  hfovDeg: number;
  minDistM: number;
  maxDistM: number;
  opticalMaxDistM: number;
  marginalMaxDistM: number;
  requiredPpm: number;
  hasValidWindow: boolean;
  warningMessage: string | null;
}

export type LprVerdict = "APTO" | "MARGINAL" | "NO_APTO";

export interface VehicleLprEvaluation {
  vehicleId: string;
  vehicleLabel: string;
  distanceM: number;
  plateWidthPx: number;
  verticalAngleDeg: number;
  horizontalAngleDeg: number;
  plateSide: "front" | "rear";
  verdict: LprVerdict;
  reasons: string[];
  shortReason: string;
}

export interface LprCameraReportPayload {
  cameraId: string;
  cameraName: string;
  standardLabel: string;
  plateDimensionsLabel: string;
  plateHeightM: number;
  resolutionWidthPx: number;
  hfovDeg: number;
  minDistM: number;
  maxDistM: number;
  hasValidWindow: boolean;
  warningMessage: string | null;
  vehicles: VehicleLprEvaluation[];
}

function resolveActiveCameraOptics(
  camera: PlacedCamera,
  catalog?: CameraCatalogItem[]
): { resolutionWidthPx: number; hfovDeg: number; hfovRad: number } {
  const specs = resolvePlacedCameraSpecs(camera, catalog);
  const { hPx } = getHorizontalPixelsFromMp(
    camera.megapixels,
    camera.resolutionWidthPx ?? specs.resolutionWidthPx,
    camera.resolutionHeightPx ?? specs.resolutionHeightPx
  );

  const focal = Math.max(0.5, camera.focalLengthMm);
  const sensorW = Math.max(1.0, camera.sensorWidthMm);
  const theoreticalHfovRad = 2 * Math.atan(sensorW / (2 * focal));
  const parsedLens = parseLensSpec(camera.lensSpec);
  const isAtNominalFocal =
    parsedLens.kind === "fixed" || Math.abs(focal - parsedLens.minMm) < 0.15;

  const rawHfovRad =
    isAtNominalFocal &&
    typeof camera.officialHfovDeg === "number" &&
    camera.officialHfovDeg >= 5 &&
    camera.officialHfovDeg <= 195
      ? (camera.officialHfovDeg * Math.PI) / 180
      : theoreticalHfovRad;

  const minRad = (2 * Math.PI) / 180;
  const maxRad = (148 * Math.PI) / 180;
  const hfovRad = Math.max(minRad, Math.min(maxRad, rawHfovRad));
  return {
    resolutionWidthPx: hPx,
    hfovDeg: Number(((hfovRad * 180) / Math.PI).toFixed(1)),
    hfovRad,
  };
}

export function calculateCameraLprZone(
  camera: PlacedCamera,
  catalog?: CameraCatalogItem[]
): CameraLprZone {
  const config = resolveCameraLprConfig(camera);
  const { resolutionWidthPx, hfovDeg, hfovRad } = resolveActiveCameraOptics(
    camera,
    catalog
  );

  const deltaH = Math.max(0, camera.mountHeightM - config.plateHeightM);
  const minDistRaw =
    deltaH > 0 ? deltaH / Math.tan((LPR_MAX_VERT_APTO_DEG * Math.PI) / 180) : 0.5;
  const minDistM = Number(Math.max(0.5, minDistRaw).toFixed(2));

  const tanHalf = Math.max(0.015, Math.tan(hfovRad / 2));
  const opticalMaxRaw =
    (config.plateWidthM * resolutionWidthPx) / (2 * LPR_MIN_PX_APTO * tanHalf);
  const marginalMaxRaw =
    (config.plateWidthM * resolutionWidthPx) / (2 * LPR_MIN_PX_MARGINAL * tanHalf);

  const opticalMaxDistM = Number(opticalMaxRaw.toFixed(2));
  const marginalMaxDistM = Number(marginalMaxRaw.toFixed(2));
  const maxDistM = Number(Math.min(opticalMaxDistM, Math.max(0.5, camera.maxReachM)).toFixed(2));
  const requiredPpm = Math.round(LPR_MIN_PX_APTO / Math.max(0.05, config.plateWidthM));
  const hasValidWindow = maxDistM > minDistM + 0.1;

  let warningMessage: string | null = null;
  if (!hasValidWindow) {
    warningMessage =
      `Altura excesiva (${camera.mountHeightM.toFixed(1)}m) o lente muy abierto (${hfovDeg}°): ` +
      `sin ventana LPR válida (Mín. ${minDistM.toFixed(1)}m ≥ Máx. ${maxDistM.toFixed(1)}m).`;
  }

  return {
    config,
    resolutionWidthPx,
    hfovDeg,
    minDistM,
    maxDistM,
    opticalMaxDistM,
    marginalMaxDistM,
    requiredPpm,
    hasValidWindow,
    warningMessage,
  };
}

const VEHICLE_NAME_REGEX =
  /veh[ií]culo|sed[aá]n|camioneta|furg[oó]n|auto(m[oó]vil)?|carro|coche|suv|pickup|bus|cami[oó]n|tr[aá]iler|tracto|moto|van|taxi|ambulancia|patrulla|vehicle|car|truck/i;

export function isVehicleSceneObject(
  obj: PlacedSceneObject,
  objectsCatalog?: SceneObjectCatalogItem[]
): boolean {
  if (obj.type === "vehicle_sedan" || obj.type === "vehicle_van") {
    return true;
  }
  if (objectsCatalog && objectsCatalog.length > 0) {
    const matched = objectsCatalog.find(
      (item) =>
        (obj.glbUrl && item.glbUrl === obj.glbUrl) ||
        item.name.trim().toLowerCase() === obj.label.trim().toLowerCase()
    );
    if (matched) {
      return matched.category === "vehiculos";
    }
  }
  return VEHICLE_NAME_REGEX.test(obj.label) || VEHICLE_NAME_REGEX.test(obj.glbUrl || "");
}

export function evaluateVehicleLpr(
  camera: PlacedCamera,
  vehicle: PlacedSceneObject,
  catalog?: CameraCatalogItem[]
): VehicleLprEvaluation {
  const config = resolveCameraLprConfig(camera);
  const { resolutionWidthPx, hfovRad } = resolveActiveCameraOptics(camera, catalog);

  const dx = vehicle.xMeters - camera.xMeters;
  const dy = vehicle.yMeters - camera.yMeters;
  const dist2d = Math.max(0.25, Math.hypot(dx, dy));

  const verticalAngleDeg = Number(
    ((Math.atan2(Math.abs(camera.mountHeightM - config.plateHeightM), dist2d) * 180) / Math.PI).toFixed(1)
  );

  const { x: longAxisX, y: longAxisY } = resolveObjectLongitudinalAxis2D(vehicle);
  const rayToCamX = -dx / dist2d;
  const rayToCamY = -dy / dist2d;

  const dot = rayToCamX * longAxisX + rayToCamY * longAxisY;
  const clampedAbsDot = Math.min(1, Math.max(0, Math.abs(dot)));
  const horizRad = Math.acos(clampedAbsDot);
  const horizontalAngleDeg = Number(((horizRad * 180) / Math.PI).toFixed(1));
  const plateSide: "front" | "rear" = dot >= 0 ? "front" : "rear";

  const sceneWidthM = 2 * dist2d * Math.tan(hfovRad / 2);
  const effectivePlateWidthM = config.plateWidthM * Math.cos(horizRad);
  const plateWidthPx = Math.max(
    0,
    Math.round((effectivePlateWidthM / Math.max(0.05, sceneWidthM)) * resolutionWidthPx)
  );

  const reasons: string[] = [];
  if (plateWidthPx < LPR_MIN_PX_APTO) {
    reasons.push(`Ancho en placa ${plateWidthPx} px (mín. ${LPR_MIN_PX_APTO} px)`);
  }
  if (verticalAngleDeg > LPR_MAX_VERT_APTO_DEG) {
    reasons.push(`Ángulo vertical ${verticalAngleDeg}° (máx. ${LPR_MAX_VERT_APTO_DEG}°)`);
  }
  if (horizontalAngleDeg > LPR_MAX_HORIZ_APTO_DEG) {
    reasons.push(`Ángulo horizontal ${horizontalAngleDeg}° (máx. ${LPR_MAX_HORIZ_APTO_DEG}°)`);
  }

  let verdict: LprVerdict = "NO_APTO";
  if (
    plateWidthPx >= LPR_MIN_PX_APTO &&
    verticalAngleDeg <= LPR_MAX_VERT_APTO_DEG &&
    horizontalAngleDeg <= LPR_MAX_HORIZ_APTO_DEG
  ) {
    verdict = "APTO";
  } else if (
    plateWidthPx >= LPR_MIN_PX_MARGINAL &&
    verticalAngleDeg <= LPR_MAX_VERT_MARGINAL_DEG &&
    horizontalAngleDeg <= LPR_MAX_HORIZ_MARGINAL_DEG
  ) {
    verdict = "MARGINAL";
  }

  let shortReason = "Cumple criterios ANPR";
  if (verdict !== "APTO") {
    if (horizontalAngleDeg > LPR_MAX_HORIZ_APTO_DEG) {
      shortReason = `Ángulo horizontal ${horizontalAngleDeg}° (máx. ${LPR_MAX_HORIZ_APTO_DEG}°)`;
    } else if (verticalAngleDeg > LPR_MAX_VERT_APTO_DEG) {
      shortReason = `Ángulo vertical ${verticalAngleDeg}° (máx. ${LPR_MAX_VERT_APTO_DEG}°)`;
    } else {
      shortReason = `Ancho en placa ${plateWidthPx} px (mín. ${LPR_MIN_PX_APTO} px)`;
    }
  }

  return {
    vehicleId: vehicle.id,
    vehicleLabel: vehicle.label,
    distanceM: Number(dist2d.toFixed(2)),
    plateWidthPx,
    verticalAngleDeg,
    horizontalAngleDeg,
    plateSide,
    verdict,
    reasons,
    shortReason,
  };
}

export function buildProjectLprReportSummary(
  scene: ProjectSceneState,
  catalog?: CameraCatalogItem[],
  objectsCatalog?: SceneObjectCatalogItem[]
): LprCameraReportPayload[] {
  const lprCameras = scene.cameras.filter((cam) => cam.lprEnabled === true);
  if (lprCameras.length === 0) return [];

  const vehicles = scene.objects.filter((obj) =>
    isVehicleSceneObject(obj, objectsCatalog)
  );

  return lprCameras.map((cam) => {
    const zone = calculateCameraLprZone(cam, catalog);
    const evaluatedVehicles = vehicles
      .filter((v) =>
        isTargetVisibleFromCamera(cam, v, scene.walls, scene.objects, catalog)
      )
      .map((v) => evaluateVehicleLpr(cam, v, catalog))
      .sort((a, b) => a.distanceM - b.distanceM);

    return {
      cameraId: cam.id,
      cameraName: cam.name,
      standardLabel: zone.config.standardLabel,
      plateDimensionsLabel: `${zone.config.plateWidthMm} × ${zone.config.plateHeightMm} mm`,
      plateHeightM: zone.config.plateHeightM,
      resolutionWidthPx: zone.resolutionWidthPx,
      hfovDeg: zone.hfovDeg,
      minDistM: zone.minDistM,
      maxDistM: zone.maxDistM,
      hasValidWindow: zone.hasValidWindow,
      warningMessage: zone.warningMessage,
      vehicles: evaluatedVehicles,
    };
  });
}
