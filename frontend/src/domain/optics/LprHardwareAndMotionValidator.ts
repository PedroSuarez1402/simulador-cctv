/**
 * Capa de Dominio - Óptica LPR/ANPR: LprHardwareAndMotionValidator
 * Valida los pilares 3 y 4 de ingeniería LPR profesional:
 * - Dinámica vehicular (ventana de cruce, cuadros útiles capturados y Motion Blur por shutter).
 * - Compatibilidad real del datasheet de la cámara (lente, Fisheye, tamaño de sensor,
 *   HLC, WDR >= 120 dB, alcance IR, Smart IR y procesamiento Edge ANPR vs VMS/NVR).
 */
import {
  CameraCatalogItem,
  LprProcessingMode,
  PlacedCamera,
  PlacedSceneObject,
  SceneObjectCatalogItem,
} from "../types";
import { ResolvedCameraSpecs, resolvePlacedCameraSpecs } from "./CameraMetadataResolver";
import {
  LPR_MAX_BLUR_MM,
  LPR_MIN_FRAMES_APTO,
  LPR_MIN_FRAMES_MARGINAL,
  ResolvedLprConfig,
} from "./LprPlateStandards";
import { getHorizontalPixelsFromMp, parseLensSpec } from "./OpticalStrategy";

export interface ActiveCameraLprOptics {
  specs: ResolvedCameraSpecs;
  resolutionWidthPx: number;
  resolutionHeightPx: number;
  hfovDeg: number;
  vfovDeg: number;
  hfovRad: number;
  vfovRad: number;
}

export function resolveActiveCameraOptics(
  camera: PlacedCamera,
  catalog?: CameraCatalogItem[]
): ActiveCameraLprOptics {
  const specs = resolvePlacedCameraSpecs(camera, catalog);
  const { hPx, vPx } = getHorizontalPixelsFromMp(
    camera.megapixels,
    camera.resolutionWidthPx ?? specs.resolutionWidthPx,
    camera.resolutionHeightPx ?? specs.resolutionHeightPx
  );

  const focal = Math.max(0.5, camera.focalLengthMm);
  const theoreticalHfovRad = 2 * Math.atan(Math.max(1.0, camera.sensorWidthMm) / (2 * focal));
  const theoreticalVfovRad = 2 * Math.atan(Math.max(0.75, camera.sensorHeightMm) / (2 * focal));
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

  const rawVfovRad =
    isAtNominalFocal &&
    typeof camera.officialVfovDeg === "number" &&
    camera.officialVfovDeg >= 5 &&
    camera.officialVfovDeg <= 195
      ? (camera.officialVfovDeg * Math.PI) / 180
      : theoreticalVfovRad;

  const minRad = (2 * Math.PI) / 180;
  const maxRad = (148 * Math.PI) / 180;
  const hfovRad = Math.max(minRad, Math.min(maxRad, rawHfovRad));
  const vfovRad = Math.max(minRad, Math.min(maxRad, rawVfovRad));

  return {
    specs,
    resolutionWidthPx: hPx,
    resolutionHeightPx: vPx,
    hfovDeg: Number(((hfovRad * 180) / Math.PI).toFixed(1)),
    vfovDeg: Number(((vfovRad * 180) / Math.PI).toFixed(1)),
    hfovRad,
    vfovRad,
  };
}

const VEHICLE_NAME_REGEX =
  /veh[ií]culo|sed[aá]n|camioneta|furg[oó]n|auto(m[oó]vil)?|carro|coche|suv|pickup|bus|cami[oó]n|tr[aá]iler|tracto|moto|van|taxi|ambulancia|patrulla|vehicle|car|truck/i;

export function isVehicleSceneObject(
  obj: PlacedSceneObject,
  objectsCatalog?: SceneObjectCatalogItem[]
): boolean {
  if (obj.type === "vehicle_sedan" || obj.type === "vehicle_van") return true;
  if (objectsCatalog && objectsCatalog.length > 0) {
    const matched = objectsCatalog.find(
      (item) =>
        (obj.glbUrl && item.glbUrl === obj.glbUrl) ||
        item.name.trim().toLowerCase() === obj.label.trim().toLowerCase()
    );
    if (matched) return matched.category === "vehiculos";
  }
  return VEHICLE_NAME_REGEX.test(obj.label) || VEHICLE_NAME_REGEX.test(obj.glbUrl || "");
}

export type LprHardwareStatus = "optimal" | "warning" | "incompatible";

export interface LprMotionAndHardwareEvaluation {
  windowLengthM: number;
  transitTimeSec: number;
  capturedFrames: number;
  effectiveFps: number;
  requiredShutterDenominator: number;
  appliedShutterDenominator: number;
  requiredShutterLabel: string;
  blurDisplacementMm: number;
  hasMotionBlurRisk: boolean;
  framesStatus: "apto" | "marginal" | "insuficiente";
  hardwareStatus: LprHardwareStatus;
  lprProcessingMode: LprProcessingMode;
  lprProcessingLabel: string;
  blockers: string[];
  warnings: string[];
}

export function evaluateLprMotionAndHardware(
  camera: PlacedCamera,
  specs: ResolvedCameraSpecs,
  config: ResolvedLprConfig,
  minDistM: number,
  maxDistM: number,
  hasValidWindow: boolean
): LprMotionAndHardwareEvaluation {
  const windowLengthM = hasValidWindow
    ? Math.max(0, Number((maxDistM - minDistM).toFixed(2)))
    : 0;
  const speedMps = Math.max(0.5, config.designSpeedKmh / 3.6);
  const transitTimeSec = hasValidWindow
    ? Number((windowLengthM / speedMps).toFixed(2))
    : 0;

  const effectiveFps = Math.max(1, specs.maxFps);
  const capturedFrames = hasValidWindow
    ? Math.floor((windowLengthM / speedMps) * effectiveFps)
    : 0;

  const requiredShutterDenominator = Math.max(
    config.requiredShutterDenominator,
    Math.ceil((speedMps * 1000) / LPR_MAX_BLUR_MM)
  );
  const appliedShutterDenominator = Math.min(
    Math.max(30, specs.minShutterDenominator),
    requiredShutterDenominator
  );
  const blurDisplacementMm = Number(
    ((speedMps / Math.max(1, appliedShutterDenominator)) * 1000).toFixed(1)
  );
  const hasMotionBlurRisk = blurDisplacementMm > LPR_MAX_BLUR_MM;

  const framesStatus: LprMotionAndHardwareEvaluation["framesStatus"] =
    capturedFrames >= LPR_MIN_FRAMES_APTO
      ? "apto"
      : capturedFrames >= LPR_MIN_FRAMES_MARGINAL
        ? "marginal"
        : "insuficiente";

  const blockers: string[] = [];
  const warnings: string[] = [];

  if (specs.category === "fisheye" || specs.lensType === "fisheye") {
    blockers.push("Cámara Fisheye incompatible con LPR por distorsión hemisférica.");
  }

  if (hasValidWindow && capturedFrames <= 1) {
    blockers.push(
      `Ventana corta (${windowLengthM.toFixed(1)} m) a ${config.designSpeedKmh} km/h: ` +
        `solo captura ${capturedFrames} cuadro(s) a ${effectiveFps} FPS (mín. ${LPR_MIN_FRAMES_APTO}).`
    );
  } else if (hasValidWindow && capturedFrames === LPR_MIN_FRAMES_MARGINAL) {
    warnings.push(
      `Margen justo: solo 2 cuadros en ventana a ${config.designSpeedKmh} km/h ` +
        `(${effectiveFps} FPS; rec. ≥ ${LPR_MIN_FRAMES_APTO} cuadros).`
    );
  }

  if (hasMotionBlurRisk) {
    blockers.push(
      `Motion Blur (${blurDisplacementMm} mm > ${LPR_MAX_BLUR_MM} mm): obturador máx. ` +
        `1/${specs.minShutterDenominator} s insuficiente para ${config.designSpeedKmh} km/h ` +
        `(req. ≤ 1/${requiredShutterDenominator} s).`
    );
  }

  if (camera.focalLengthMm < 5.0) {
    warnings.push(
      `Lente gran angular (${camera.focalLengthMm} mm): se recomienda teleobjetivo/varifocal ≥ 6 mm para concentrar píxeles en el carril.`
    );
  }

  if (effectiveFps < config.recommendedFps) {
    warnings.push(
      `Tasa de captura (${effectiveFps} FPS) inferior a los ${config.recommendedFps} FPS ` +
        `recomendados para ${config.speedScenarioLabel.split(" (")[0]}.`
    );
  }

  if (config.lightingCondition === "day_night") {
    if (specs.sensorWidthMm < 6.8) {
      warnings.push(
        `Sensor ${specs.sensorFormatLabel} pequeño para obturación rápida nocturna (rec. ≥ 1/1.8").`
      );
    }
    if (!specs.supportsHlc) {
      warnings.push(
        "Sin HLC confirmado en datasheet: los faros nocturnos pueden encandilar la matrícula."
      );
    }
    if ((specs.wdrDb ?? 0) < 120) {
      warnings.push(
        `WDR ${specs.wdrDb ? `${specs.wdrDb} dB` : "no especificado"} (< 120 dB): bajo contraste frente a luces altas.`
      );
    }
    if (hasValidWindow && (specs.irRangeM ?? 0) < maxDistM) {
      warnings.push(
        `Alcance IR (${specs.irRangeM ?? 0} m) menor que el extremo de captura LPR (${maxDistM.toFixed(1)} m).`
      );
    }
    if (!specs.supportsSmartIr) {
      warnings.push(
        "Sin Smart IR LPR confirmado: riesgo de quemado blanco en placas retrorreflectivas."
      );
    }
  }

  const hardwareStatus: LprHardwareStatus =
    blockers.length > 0 ? "incompatible" : warnings.length > 0 ? "warning" : "optimal";

  const lprProcessingLabel =
    specs.lprProcessingMode === "edge_anpr"
      ? "ANPR Edge en cámara"
      : specs.lprProcessingMode === "vms_server"
        ? "Requiere VMS / NVR"
        : "Sin analítica LPR";

  return {
    windowLengthM,
    transitTimeSec,
    capturedFrames,
    effectiveFps,
    requiredShutterDenominator,
    appliedShutterDenominator,
    requiredShutterLabel: `≤ 1/${requiredShutterDenominator} s`,
    blurDisplacementMm,
    hasMotionBlurRisk,
    framesStatus,
    hardwareStatus,
    lprProcessingMode: specs.lprProcessingMode,
    lprProcessingLabel,
    blockers,
    warnings,
  };
}
