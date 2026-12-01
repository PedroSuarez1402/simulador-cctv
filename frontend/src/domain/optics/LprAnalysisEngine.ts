/**
 * Capa de Dominio - Óptica LPR/ANPR: LprAnalysisEngine
 * Motor matemático puro (sin dependencias de React ni Three.js) que valida
 * los 4 pilares profesionales LPR/ANPR: geometría 3D del carril, densidad de
 * píxeles (ancho de placa + altura de carácter), dinámica vehicular (velocidad,
 * cuadros útiles y shutter) y compatibilidad real del datasheet de la cámara.
 */
import {
  CameraCatalogItem,
  PlacedCamera,
  PlacedSceneObject,
  ProjectSceneState,
  SceneObjectCatalogItem,
} from "../types";
import { resolveObjectLongitudinalAxis2D } from "../geometry/SceneTransform3D";
import { ResolvedCameraSpecs } from "./CameraMetadataResolver";
import {
  LprMotionAndHardwareEvaluation,
  evaluateLprMotionAndHardware,
  isVehicleSceneObject,
  resolveActiveCameraOptics,
} from "./LprHardwareAndMotionValidator";
import {
  LPR_MAX_HORIZ_APTO_DEG,
  LPR_MAX_HORIZ_MARGINAL_DEG,
  LPR_MAX_VERT_APTO_DEG,
  LPR_MAX_VERT_MARGINAL_DEG,
  LPR_MIN_CHAR_HEIGHT_PX_APTO,
  LPR_MIN_CHAR_HEIGHT_PX_MARGINAL,
  LPR_MIN_PX_APTO,
  LPR_MIN_PX_MARGINAL,
  LPR_PLATE_STANDARDS,
  LPR_SPEED_SCENARIOS,
  LprPlateStandard,
  LprSpeedScenarioPreset,
  ResolvedLprConfig,
  resolveCameraLprConfig,
} from "./LprPlateStandards";
import { isTargetVisibleFromCamera } from "./TargetVisibilityEvaluator";

export {
  LPR_MAX_HORIZ_APTO_DEG,
  LPR_MAX_HORIZ_MARGINAL_DEG,
  LPR_MAX_VERT_APTO_DEG,
  LPR_MAX_VERT_MARGINAL_DEG,
  LPR_MIN_CHAR_HEIGHT_PX_APTO,
  LPR_MIN_CHAR_HEIGHT_PX_MARGINAL,
  LPR_MIN_PX_APTO,
  LPR_MIN_PX_MARGINAL,
  LPR_PLATE_STANDARDS,
  LPR_SPEED_SCENARIOS,
  isVehicleSceneObject,
  resolveCameraLprConfig,
};
export type {
  LprMotionAndHardwareEvaluation,
  LprPlateStandard,
  LprSpeedScenarioPreset,
  ResolvedLprConfig,
};

export interface CameraLprZone {
  config: ResolvedLprConfig;
  specs: ResolvedCameraSpecs;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  hfovDeg: number;
  vfovDeg: number;
  minDistM: number;
  maxDistM: number;
  opticalMaxDistM: number;
  marginalMaxDistM: number;
  requiredPpm: number;
  hasValidWindow: boolean;
  warningMessage: string | null;
  motionAndHardware: LprMotionAndHardwareEvaluation;
}

export type LprVerdict = "APTO" | "MARGINAL" | "NO_APTO";

export interface VehicleLprEvaluation {
  vehicleId: string;
  vehicleLabel: string;
  distanceM: number;
  plateWidthPx: number;
  charHeightPx: number;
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
  speedScenarioLabel: string;
  designSpeedKmh: number;
  lightingLabel: string;
  capturedFrames: number;
  transitTimeSec: number;
  effectiveFps: number;
  requiredShutterLabel: string;
  blurDisplacementMm: number;
  hardwareStatus: string;
  hardwareWarnings: string[];
  vehicles: VehicleLprEvaluation[];
}

export function calculateCameraLprZone(
  camera: PlacedCamera,
  catalog?: CameraCatalogItem[]
): CameraLprZone {
  const config = resolveCameraLprConfig(camera);
  const optics = resolveActiveCameraOptics(camera, catalog);
  const deltaH = Math.max(0, camera.mountHeightM - config.plateHeightM);
  const minDistRaw =
    deltaH > 0 ? deltaH / Math.tan((LPR_MAX_VERT_APTO_DEG * Math.PI) / 180) : 0.5;
  const minDistM = Number(Math.max(0.5, minDistRaw).toFixed(2));

  const tanHalfH = Math.max(0.015, Math.tan(optics.hfovRad / 2));
  const tanHalfV = Math.max(0.01, Math.tan(optics.vfovRad / 2));
  const opticalMaxWidth =
    (config.plateWidthM * optics.resolutionWidthPx) / (2 * LPR_MIN_PX_APTO * tanHalfH);
  const opticalMaxChar =
    (config.charHeightSizeM * optics.resolutionHeightPx) /
    (2 * LPR_MIN_CHAR_HEIGHT_PX_APTO * tanHalfV);
  const marginalMaxWidth =
    (config.plateWidthM * optics.resolutionWidthPx) / (2 * LPR_MIN_PX_MARGINAL * tanHalfH);
  const marginalMaxChar =
    (config.charHeightSizeM * optics.resolutionHeightPx) /
    (2 * LPR_MIN_CHAR_HEIGHT_PX_MARGINAL * tanHalfV);

  const opticalMaxDistM = Number(Math.min(opticalMaxWidth, opticalMaxChar).toFixed(2));
  const marginalMaxDistM = Number(Math.min(marginalMaxWidth, marginalMaxChar).toFixed(2));
  const maxDistM = Number(Math.min(opticalMaxDistM, Math.max(0.5, camera.maxReachM)).toFixed(2));
  const requiredPpm = Math.round(LPR_MIN_PX_APTO / Math.max(0.05, config.plateWidthM));
  const hasValidWindow = maxDistM > minDistM + 0.1;

  const motionAndHardware = evaluateLprMotionAndHardware(
    camera,
    optics.specs,
    config,
    minDistM,
    maxDistM,
    hasValidWindow
  );

  const warningMessage = !hasValidWindow
    ? `Altura excesiva (${camera.mountHeightM.toFixed(1)}m) o lente muy abierto (${optics.hfovDeg}°): ` +
      `sin ventana LPR válida (Mín. ${minDistM.toFixed(1)}m ≥ Máx. ${maxDistM.toFixed(1)}m).`
    : motionAndHardware.blockers[0] ?? null;

  return {
    config,
    specs: optics.specs,
    resolutionWidthPx: optics.resolutionWidthPx,
    resolutionHeightPx: optics.resolutionHeightPx,
    hfovDeg: optics.hfovDeg,
    vfovDeg: optics.vfovDeg,
    minDistM,
    maxDistM,
    opticalMaxDistM,
    marginalMaxDistM,
    requiredPpm,
    hasValidWindow,
    warningMessage,
    motionAndHardware,
  };
}

export function evaluateVehicleLpr(
  camera: PlacedCamera,
  vehicle: PlacedSceneObject,
  catalog?: CameraCatalogItem[]
): VehicleLprEvaluation {
  const zone = calculateCameraLprZone(camera, catalog);
  const { config, motionAndHardware } = zone;
  const optics = resolveActiveCameraOptics(camera, catalog);

  const dx = vehicle.xMeters - camera.xMeters;
  const dy = vehicle.yMeters - camera.yMeters;
  const dist2d = Math.max(0.25, Math.hypot(dx, dy));
  const vertRad = Math.atan2(Math.abs(camera.mountHeightM - config.plateHeightM), dist2d);
  const verticalAngleDeg = Number(((vertRad * 180) / Math.PI).toFixed(1));

  const { x: longAxisX, y: longAxisY } = resolveObjectLongitudinalAxis2D(vehicle);
  const dot = (-dx / dist2d) * longAxisX + (-dy / dist2d) * longAxisY;
  const horizRad = Math.acos(Math.min(1, Math.max(0, Math.abs(dot))));
  const horizontalAngleDeg = Number(((horizRad * 180) / Math.PI).toFixed(1));
  const plateSide: "front" | "rear" = dot >= 0 ? "front" : "rear";

  const sceneWidthM = 2 * dist2d * Math.tan(optics.hfovRad / 2);
  const sceneHeightM = 2 * dist2d * Math.tan(optics.vfovRad / 2);
  const plateWidthPx = Math.max(
    0,
    Math.round(((config.plateWidthM * Math.cos(horizRad)) / Math.max(0.05, sceneWidthM)) * optics.resolutionWidthPx)
  );
  const charHeightPx = Math.max(
    0,
    Math.round(((config.charHeightSizeM * Math.cos(vertRad)) / Math.max(0.05, sceneHeightM)) * optics.resolutionHeightPx)
  );

  const reasons: string[] = [...motionAndHardware.blockers];
  if (plateWidthPx < LPR_MIN_PX_APTO) {
    reasons.push(`Ancho en placa ${plateWidthPx} px (mín. ${LPR_MIN_PX_APTO} px)`);
  }
  if (charHeightPx < LPR_MIN_CHAR_HEIGHT_PX_APTO) {
    reasons.push(`Altura carácter ${charHeightPx} px (mín. ${LPR_MIN_CHAR_HEIGHT_PX_APTO} px)`);
  }
  if (verticalAngleDeg > LPR_MAX_VERT_APTO_DEG) {
    reasons.push(`Ángulo vertical ${verticalAngleDeg}° (máx. ${LPR_MAX_VERT_APTO_DEG}°)`);
  }
  if (horizontalAngleDeg > LPR_MAX_HORIZ_APTO_DEG) {
    reasons.push(`Ángulo horizontal ${horizontalAngleDeg}° (máx. ${LPR_MAX_HORIZ_APTO_DEG}°)`);
  }

  let verdict: LprVerdict = "NO_APTO";
  if (motionAndHardware.hardwareStatus === "incompatible") {
    verdict = "NO_APTO";
  } else if (
    plateWidthPx >= LPR_MIN_PX_APTO &&
    charHeightPx >= LPR_MIN_CHAR_HEIGHT_PX_APTO &&
    verticalAngleDeg <= LPR_MAX_VERT_APTO_DEG &&
    horizontalAngleDeg <= LPR_MAX_HORIZ_APTO_DEG
  ) {
    verdict = motionAndHardware.hardwareStatus === "warning" ? "MARGINAL" : "APTO";
    if (verdict === "MARGINAL" && motionAndHardware.warnings[0]) {
      reasons.push(motionAndHardware.warnings[0]);
    }
  } else if (
    plateWidthPx >= LPR_MIN_PX_MARGINAL &&
    charHeightPx >= LPR_MIN_CHAR_HEIGHT_PX_MARGINAL &&
    verticalAngleDeg <= LPR_MAX_VERT_MARGINAL_DEG &&
    horizontalAngleDeg <= LPR_MAX_HORIZ_MARGINAL_DEG
  ) {
    verdict = "MARGINAL";
  }

  let shortReason = "Cumple 4 pilares ANPR";
  if (verdict !== "APTO") {
    if (motionAndHardware.hardwareStatus === "incompatible") {
      shortReason = motionAndHardware.blockers[0];
    } else if (horizontalAngleDeg > LPR_MAX_HORIZ_APTO_DEG) {
      shortReason = `Ángulo horizontal ${horizontalAngleDeg}° (máx. ${LPR_MAX_HORIZ_APTO_DEG}°)`;
    } else if (verticalAngleDeg > LPR_MAX_VERT_APTO_DEG) {
      shortReason = `Ángulo vertical ${verticalAngleDeg}° (máx. ${LPR_MAX_VERT_APTO_DEG}°)`;
    } else if (plateWidthPx < LPR_MIN_PX_APTO) {
      shortReason = `Ancho en placa ${plateWidthPx} px (mín. ${LPR_MIN_PX_APTO} px)`;
    } else if (charHeightPx < LPR_MIN_CHAR_HEIGHT_PX_APTO) {
      shortReason = `Altura carácter ${charHeightPx} px (mín. ${LPR_MIN_CHAR_HEIGHT_PX_APTO} px)`;
    } else {
      shortReason = motionAndHardware.warnings[0] ?? "Observaciones en datasheet LPR";
    }
  }

  return {
    vehicleId: vehicle.id,
    vehicleLabel: vehicle.label,
    distanceM: Number(dist2d.toFixed(2)),
    plateWidthPx,
    charHeightPx,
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
  const vehicles = scene.objects.filter((obj) => isVehicleSceneObject(obj, objectsCatalog));

  return lprCameras.map((cam) => {
    const zone = calculateCameraLprZone(cam, catalog);
    const mh = zone.motionAndHardware;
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
      speedScenarioLabel: zone.config.speedScenarioLabel,
      designSpeedKmh: zone.config.designSpeedKmh,
      lightingLabel: zone.config.lightingLabel,
      capturedFrames: mh.capturedFrames,
      transitTimeSec: mh.transitTimeSec,
      effectiveFps: mh.effectiveFps,
      requiredShutterLabel: mh.requiredShutterLabel,
      blurDisplacementMm: mh.blurDisplacementMm,
      hardwareStatus: mh.hardwareStatus,
      hardwareWarnings: [...mh.blockers, ...mh.warnings],
      vehicles: vehicles
        .filter((v) => isTargetVisibleFromCamera(cam, v, scene.walls, scene.objects, catalog))
        .map((v) => evaluateVehicleLpr(cam, v, catalog))
        .sort((a, b) => a.distanceM - b.distanceM),
    };
  });
}
