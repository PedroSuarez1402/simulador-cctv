/**
 * Patrón de Comportamiento: Strategy (refactoring.guru/design-patterns/strategy)
 * Motor del lado cliente (a 60 fps) para FOV óptico, DORI según IEC 62676-4 y oclusión 2D por barrido angular de rayos,
 * matemáticamente equivalente a las estrategias de Python (Iec62676DoriStrategy + AngularRaycastVisibilityStrategy).
 */
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  DoriBand,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
} from "../types";
import {
  resolveWallShape,
  toWallBoundarySegments,
} from "../geometry/WallShapeGeometry";
import { getFisheyeCoverageMode } from "./CameraMetadataResolver";

export interface ParsedLensInfo {
  kind: "fixed" | "varifocal" | "multifocal";
  minMm: number;
  maxMm: number;
  optionsMm: number[];
}

export function parseLensSpec(rawSpec: string): ParsedLensInfo {
  const cleaned = String(rawSpec || "2.8").replace(/mm/gi, "").trim();
  if (cleaned.includes("-")) {
    const parts = cleaned
      .split("-")
      .map((v) => parseFloat(v.trim()))
      .filter((n) => Number.isFinite(n) && n > 0.4);
    if (parts.length >= 2) {
      const lo = Math.min(parts[0], parts[1]);
      const hi = Math.max(parts[0], parts[1]);
      return { kind: "varifocal", minMm: lo, maxMm: hi, optionsMm: [lo, hi] };
    }
  }
  const nums = cleaned
    .split(/[\s,/]+/)
    .map((v) => parseFloat(v.trim()))
    .filter((n) => Number.isFinite(n) && n > 0.4);
  if (nums.length > 1) {
    return {
      kind: "multifocal",
      minMm: Math.min(...nums),
      maxMm: Math.max(...nums),
      optionsMm: nums,
    };
  }
  const f = nums[0] || 2.8;
  return { kind: "fixed", minMm: f, maxMm: f, optionsMm: [f] };
}

export function getHorizontalPixelsFromMp(
  mp: number,
  explicitWidthPx?: number | null,
  explicitHeightPx?: number | null
): { hPx: number; vPx: number } {
  if (
    typeof explicitWidthPx === "number" &&
    explicitWidthPx >= 320 &&
    typeof explicitHeightPx === "number" &&
    explicitHeightPx >= 240
  ) {
    return {
      hPx: Math.round(explicitWidthPx),
      vPx: Math.round(explicitHeightPx),
    };
  }

  const table: Array<[number, number, number]> = [
    [1, 1280, 720],
    [2, 1920, 1080],
    [4, 2688, 1520],
    [5, 2592, 1944],
    [6, 3288, 1850],
    [8, 3840, 2160],
    [12, 4000, 3000],
    [16, 5320, 3000],
    [32, 7680, 4320],
  ];
  for (const [m, w, h] of table) {
    if (Math.abs(mp - m) < 0.25) return { hPx: w, vPx: h };
  }
  const w = Math.round(Math.sqrt(Math.max(0.3, mp) * 1_000_000 * (16 / 9)));
  return { hPx: w, vPx: Math.round(w * (9 / 16)) };
}

export const SENSOR_FORMAT_PRESETS: Array<{
  label: string;
  widthMm: number;
  heightMm: number;
}> = [
  { label: '1/3"', widthMm: 4.8, heightMm: 3.6 },
  { label: '1/2.9"', widthMm: 5.14, heightMm: 2.89 },
  { label: '1/2.8"', widthMm: 5.37, heightMm: 3.04 },
  { label: '1/2.7"', widthMm: 5.37, heightMm: 3.02 },
  { label: '1/2.5"', widthMm: 5.76, heightMm: 3.24 },
  { label: '1/1.8"', widthMm: 7.18, heightMm: 4.04 },
  { label: '1/1.2"', widthMm: 10.67, heightMm: 6.0 },
  { label: '2/3"', widthMm: 8.8, heightMm: 6.6 },
];

export function sensorDimensionsFromLabel(label: string): {
  widthMm: number;
  heightMm: number;
} {
  const found = SENSOR_FORMAT_PRESETS.find((p) => p.label === label.trim());
  return found
    ? { widthMm: found.widthMm, heightMm: found.heightMm }
    : { widthMm: 5.37, heightMm: 3.04 };
}

interface Seg2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  h: number;
}

function raySegmentHit(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  s: Seg2D
): number | null {
  const sx = s.x2 - s.x1;
  const sy = s.y2 - s.y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = s.x1 - ox;
  const qpy = s.y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;
  if (t >= 0.02 && u >= -1e-6 && u <= 1.000001) return t;
  return null;
}

interface Circle2D {
  cx: number;
  cy: number;
  radius: number;
  h: number;
}

function rayCircleHit(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  c: Circle2D
): number | null {
  const fx = ox - c.cx;
  const fy = oy - c.cy;
  const a = dx * dx + dy * dy;
  const b = 2 * (fx * dx + fy * dy);
  const cc = fx * fx + fy * fy - c.radius * c.radius;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);
  if (t1 >= 0.02) return t1;
  if (t1 < 0.02 && t2 >= 0.02 && cc < -0.02) return 0.02;
  return null;
}

function obstacleToSegments(o: PlacedSceneObject): Seg2D[] {
  const hw = o.widthM / 2;
  const hd = o.depthM / 2;
  const rad = (o.rotationDeg * Math.PI) / 180;
  const ca = Math.cos(rad);
  const sa = Math.sin(rad);
  const local: Array<[number, number]> = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  const world = local.map(([lx, ly]) => [
    o.xMeters + lx * ca - ly * sa,
    o.yMeters + lx * sa + ly * ca,
  ]);
  const out: Seg2D[] = [];
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = world[i];
    const [x2, y2] = world[(i + 1) % 4];
    out.push({ x1, y1, x2, y2, h: o.heightM });
  }
  return out;
}

function polygonArea(pts: Array<[number, number]>): number {
  if (pts.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) * 0.5;
}

export interface OpticalStrategy {
  analyzeCamera(
    cam: PlacedCamera,
    walls: PlacedWall[],
    objects: PlacedSceneObject[],
    catalog?: CameraCatalogItem[]
  ): CameraAnalysisResult;
}

export class Iec62676OpticalStrategy implements OpticalStrategy {
  private static readonly DORI_LEVELS: Array<{
    level: DoriBand["level"];
    labelEs: string;
    ppm: number;
    color: string;
  }> = [
    { level: "identification", labelEs: "Identificación", ppm: 250, color: "#ef4444" },
    { level: "recognition", labelEs: "Reconocimiento", ppm: 125, color: "#f59e0b" },
    { level: "observation", labelEs: "Observación", ppm: 62, color: "#10b981" },
    { level: "detection", labelEs: "Detección", ppm: 25, color: "#3b82f6" },
  ];

  public analyzeCamera(
    cam: PlacedCamera,
    walls: PlacedWall[],
    objects: PlacedSceneObject[],
    catalog?: CameraCatalogItem[]
  ): CameraAnalysisResult {
    const focal = Math.max(0.5, cam.focalLengthMm);
    const sw = Math.max(1.0, cam.sensorWidthMm);
    const sh = Math.max(0.75, cam.sensorHeightMm);

    const theoreticalHfovRad = 2 * Math.atan(sw / (2 * focal));
    const theoreticalVfovRad = 2 * Math.atan(sh / (2 * focal));
    const theoreticalHfovDeg = Number(((theoreticalHfovRad * 180) / Math.PI).toFixed(1));
    const theoreticalVfovDeg = Number(((theoreticalVfovRad * 180) / Math.PI).toFixed(1));

    const parsedLens = parseLensSpec(cam.lensSpec);
    const isAtNominalFocal =
      parsedLens.kind === "fixed" || Math.abs(focal - parsedLens.minMm) < 0.15;
    const fisheyeMode = getFisheyeCoverageMode(cam, undefined, catalog);
    const zenithalFisheye = fisheyeMode === "circle_360";
    const wallFisheye = fisheyeMode === "semicircle_180";

    const hfovRad =
      zenithalFisheye
        ? Math.PI * 2
        : wallFisheye
          ? Math.PI
          : isAtNominalFocal &&
              typeof cam.officialHfovDeg === "number" &&
              cam.officialHfovDeg >= 5 &&
              cam.officialHfovDeg <= 195
            ? (cam.officialHfovDeg * Math.PI) / 180
            : theoreticalHfovRad;

    const vfovRad =
      isAtNominalFocal &&
      typeof cam.officialVfovDeg === "number" &&
      cam.officialVfovDeg >= 5 &&
      cam.officialVfovDeg <= 195
        ? (Math.min(180, cam.officialVfovDeg) * Math.PI) / 180
        : Math.min(Math.PI, theoreticalVfovRad);

    const hfovDeg = (hfovRad * 180) / Math.PI;
    const vfovDeg = Math.min(180, (vfovRad * 180) / Math.PI);

    const tiltRad = (Math.max(0, Math.min(89.5, cam.tiltDeg)) * Math.PI) / 180;
    const isEquidistantWide = zenithalFisheye || wallFisheye || hfovRad >= (150 * Math.PI) / 180;
    const clampedRectilinearHalfRad = Math.min((148 * Math.PI) / 180, hfovRad) / 2;
    const halfSpanFactor = isEquidistantWide
      ? Math.max(0.8, Math.min(Math.PI, hfovRad) * 0.5)
      : Math.tan(clampedRectilinearHalfRad);

    const alphaLow = tiltRad + vfovRad / 2;
    let deadZoneM = 0;
    if (!zenithalFisheye && !wallFisheye && alphaLow < (89.5 * Math.PI) / 180) {
      deadZoneM = alphaLow <= 1e-3 ? cam.maxReachM : Math.max(0, cam.mountHeightM / Math.tan(alphaLow));
    }
    deadZoneM = Number(Math.min(deadZoneM, cam.maxReachM).toFixed(2));

    const zDz = deadZoneM * Math.cos(tiltRad) + cam.mountHeightM * Math.sin(tiltRad);
    const deadZoneWidthM =
      zenithalFisheye || wallFisheye ? 0 : Number((2 * zDz * halfSpanFactor).toFixed(2));

    const effectiveReachM = cam.maxReachM;
    const zReach =
      effectiveReachM * Math.cos(tiltRad) +
      Math.max(0, cam.mountHeightM - 1.6) * Math.sin(tiltRad);
    const fovWidthAtReachM =
      zenithalFisheye || wallFisheye
        ? Number((2 * effectiveReachM).toFixed(2))
        : Number((2 * zReach * halfSpanFactor).toFixed(2));

    const { hPx, vPx } = getHorizontalPixelsFromMp(
      cam.megapixels,
      cam.resolutionWidthPx,
      cam.resolutionHeightPx
    );
    const cosT = Math.max(0.1, Math.cos(tiltRad));
    const dySin = Math.max(0, cam.mountHeightM - 0.8) * Math.sin(tiltRad);

    const doriBands: DoriBand[] = [];
    let prevEnd = deadZoneM;
    for (const spec of Iec62676OpticalStrategy.DORI_LEVELS) {
      const maxSceneW = hPx / spec.ppm;
      const rawX =
        zenithalFisheye || wallFisheye
          ? Math.max(0, maxSceneW / Math.PI)
          : (maxSceneW / Math.max(1e-5, 2 * halfSpanFactor) - dySin) / cosT;
      const clampedEnd = Number(Math.max(deadZoneM, Math.min(effectiveReachM, rawX)).toFixed(2));
      const startM = Number(Math.min(prevEnd, clampedEnd).toFixed(2));
      const zEnd = clampedEnd * Math.cos(tiltRad) + dySin;
      const widthAtEndM =
        zenithalFisheye || wallFisheye
          ? Number((2 * clampedEnd).toFixed(2))
          : Number((2 * zEnd * halfSpanFactor).toFixed(2));
      doriBands.push({
        level: spec.level,
        labelEs: spec.labelEs,
        ppmThreshold: spec.ppm,
        startM,
        endM: clampedEnd,
        widthAtEndM,
        colorHex: spec.color,
      });
      prevEnd = Math.max(prevEnd, clampedEnd);
    }

    // 2D Angular Raycast Visibility & Blind-Spot Occlusion
    const panRad = (cam.panDeg * Math.PI) / 180;
    const halfFov = wallFisheye
      ? Math.PI / 2
      : Math.min((179 * Math.PI) / 180, hfovRad) / 2;
    const startAng = panRad - halfFov;
    const endAng = panRad + halfFov;

    const segs: Seg2D[] = [];
    const circles: Circle2D[] = [];
    for (const w of walls) {
      const resolved = resolveWallShape(w);
      if (w.wallType !== "vidrio" && resolved.heightM > 0.3) {
        if (resolved.shapeType === "cyl") {
          circles.push({
            cx: resolved.cx,
            cy: resolved.cy,
            radius: resolved.radius,
            h: resolved.heightM,
          });
        } else {
          for (const seg of toWallBoundarySegments(w)) {
            segs.push({ ...seg, h: resolved.heightM });
          }
        }
      }
    }
    for (const o of objects) {
      if (o.blocksVision && o.heightM >= 0.8) {
        segs.push(...obstacleToSegments(o));
      }
    }

    const baseSamples = zenithalFisheye ? 144 : 84;
    const angles: number[] = [];
    const normalizeFullCircle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const normDelta = (a: number) => Math.atan2(Math.sin(a - panRad), Math.cos(a - panRad));

    if (zenithalFisheye) {
      for (let i = 0; i < baseSamples; i++) {
        angles.push(-Math.PI + (2 * Math.PI * i) / baseSamples);
      }
    } else {
      for (let i = 0; i <= baseSamples; i++) {
        angles.push(startAng + (endAng - startAng) * (i / baseSamples));
      }
    }

    const pushIfInCone = (cand: number) => {
      if (zenithalFisheye) {
        angles.push(normalizeFullCircle(cand));
      } else if (Math.abs(normDelta(cand)) <= halfFov) {
        angles.push(cand);
      }
    };

    for (const s of segs) {
      for (const [vx, vy] of [
        [s.x1, s.y1],
        [s.x2, s.y2],
      ]) {
        const ang = Math.atan2(vy - cam.yMeters, vx - cam.xMeters);
        for (const eps of [-1e-4, 0, 1e-4]) {
          pushIfInCone(ang + eps);
        }
      }
    }

    for (const c of circles) {
      const distC = Math.hypot(c.cx - cam.xMeters, c.cy - cam.yMeters);
      if (distC > c.radius + 1e-4) {
        const centerAng = Math.atan2(c.cy - cam.yMeters, c.cx - cam.xMeters);
        const tangentHalf = Math.asin(Math.min(1, c.radius / distC));
        for (const tangentAng of [centerAng - tangentHalf, centerAng + tangentHalf]) {
          for (const eps of [-1e-4, 0, 1e-4]) {
            pushIfInCone(tangentAng + eps);
          }
        }
        const arcSamples = 16;
        for (let k = 1; k < arcSamples; k++) {
          const arcAng = centerAng - tangentHalf + (2 * tangentHalf * k) / arcSamples;
          pushIfInCone(arcAng);
        }
      }
    }

    if (zenithalFisheye) {
      angles.sort((a, b) => a - b);
    } else {
      angles.sort((a, b) => normDelta(a) - normDelta(b));
    }

    const visibilityPolygonM: Array<[number, number]> = zenithalFisheye
      ? []
      : [[cam.xMeters, cam.yMeters]];
    const unoccludedConeM: Array<[number, number]> = zenithalFisheye
      ? []
      : [[cam.xMeters, cam.yMeters]];

    if (zenithalFisheye) {
      for (let i = 0; i < baseSamples; i++) {
        const a = -Math.PI + (2 * Math.PI * i) / baseSamples;
        unoccludedConeM.push([
          cam.xMeters + effectiveReachM * Math.cos(a),
          cam.yMeters + effectiveReachM * Math.sin(a),
        ]);
      }
    } else {
      for (let i = 0; i <= baseSamples; i++) {
        const a = startAng + (endAng - startAng) * (i / baseSamples);
        unoccludedConeM.push([
          cam.xMeters + effectiveReachM * Math.cos(a),
          cam.yMeters + effectiveReachM * Math.sin(a),
        ]);
      }
    }

    const targetEvalH = 1.0;
    const isBlockerOccludingRay = (blockerH: number, t: number): boolean => {
      const rayH =
        cam.mountHeightM -
        (cam.mountHeightM - targetEvalH) * (t / Math.max(0.1, effectiveReachM));
      return blockerH >= Math.min(rayH, cam.mountHeightM - 0.15) || blockerH >= 1.7;
    };

    for (const ang of angles) {
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let minT = effectiveReachM;
      for (const s of segs) {
        const t = raySegmentHit(cam.xMeters, cam.yMeters, dx, dy, s);
        if (t !== null && t < minT && isBlockerOccludingRay(s.h, t)) {
          minT = t;
        }
      }
      for (const c of circles) {
        const t = rayCircleHit(cam.xMeters, cam.yMeters, dx, dy, c);
        if (t !== null && t < minT && isBlockerOccludingRay(c.h, t)) {
          minT = t;
        }
      }
      visibilityPolygonM.push([cam.xMeters + minT * dx, cam.yMeters + minT * dy]);
    }

    const coneArea = polygonArea(unoccludedConeM);
    const visArea = polygonArea(visibilityPolygonM);
    const occludedAreaRatio =
      coneArea > 1e-4 ? Number(Math.max(0, Math.min(1, 1 - visArea / coneArea)).toFixed(4)) : 0;

    const irRangeM = typeof cam.irRangeM === "number" && cam.irRangeM > 0 ? cam.irRangeM : undefined;
    const irExceeded = irRangeM !== undefined ? effectiveReachM > irRangeM : false;

    return {
      cameraId: cam.id,
      hfovDeg: Number(hfovDeg.toFixed(1)),
      vfovDeg: Number(vfovDeg.toFixed(1)),
      theoreticalHfovDeg,
      theoreticalVfovDeg,
      horizontalPixels: hPx,
      verticalPixels: vPx,
      deadZoneM,
      deadZoneWidthM,
      effectiveReachM: Number(effectiveReachM.toFixed(2)),
      fovWidthAtReachM,
      irRangeM,
      irExceeded,
      doriBands,
      visibilityPolygonM,
      unoccludedConeM,
      occludedAreaRatio,
    };
  }
}

export function evaluateTargetTelemetry(
  cam: PlacedCamera,
  targetX: number,
  targetY: number,
  targetH = 1.6,
  catalog?: CameraCatalogItem[]
): { distanceM: number; ppm: number; doriLabel: string; doriColor: string; inHorizontalCone: boolean } {
  const dx = targetX - cam.xMeters;
  const dy = targetY - cam.yMeters;
  const dist2d = Math.hypot(dx, dy);
  const focal = Math.max(0.5, cam.focalLengthMm);
  const theoreticalHfovRad = 2 * Math.atan(Math.max(1, cam.sensorWidthMm) / (2 * focal));
  const parsedLens = parseLensSpec(cam.lensSpec);
  const isAtNominalFocal =
    parsedLens.kind === "fixed" || Math.abs(focal - parsedLens.minMm) < 0.15;
  const hfovRad =
    isAtNominalFocal &&
    typeof cam.officialHfovDeg === "number" &&
    cam.officialHfovDeg >= 5 &&
    cam.officialHfovDeg <= 195
      ? (cam.officialHfovDeg * Math.PI) / 180
      : theoreticalHfovRad;

  const fisheyeMode = getFisheyeCoverageMode(cam, undefined, catalog);
  const zenithalFisheye = fisheyeMode === "circle_360";
  const wallFisheye = fisheyeMode === "semicircle_180";
  const panRad = (cam.panDeg * Math.PI) / 180;
  const angleToTarget = Math.atan2(dy, dx);
  const deltaAng = Math.abs(Math.atan2(Math.sin(angleToTarget - panRad), Math.cos(angleToTarget - panRad)));
  const inHorizontalCone =
    zenithalFisheye || (wallFisheye ? deltaAng <= Math.PI / 2 : deltaAng <= hfovRad / 2);

  const tiltRad = (cam.tiltDeg * Math.PI) / 180;
  const opticalDepth = Math.max(
    0.2,
    dist2d * Math.cos(tiltRad) + Math.max(0, cam.mountHeightM - targetH * 0.5) * Math.sin(tiltRad)
  );
  const isEquidistantWide = zenithalFisheye || wallFisheye || hfovRad >= (150 * Math.PI) / 180;
  const sceneWidth = isEquidistantWide
    ? Math.max(
        0.2,
        (zenithalFisheye
          ? Math.hypot(dist2d, Math.max(0.2, cam.mountHeightM - targetH * 0.5))
          : opticalDepth) * Math.max(1.2, Math.min(Math.PI, hfovRad))
      )
    : 2 * opticalDepth * Math.tan(Math.min((148 * Math.PI) / 180, hfovRad) / 2);
  const { hPx } = getHorizontalPixelsFromMp(
    cam.megapixels,
    cam.resolutionWidthPx,
    cam.resolutionHeightPx
  );
  const ppm = Math.round(hPx / Math.max(0.1, sceneWidth));

  let doriLabel = "Sub-estándar (<25 PPM)";
  let doriColor = "#94a3b8";
  if (ppm >= 250) {
    doriLabel = "Identificación (≥250 PPM)";
    doriColor = "#ef4444";
  } else if (ppm >= 125) {
    doriLabel = "Reconocimiento (≥125 PPM)";
    doriColor = "#f59e0b";
  } else if (ppm >= 62) {
    doriLabel = "Observación (≥62 PPM)";
    doriColor = "#10b981";
  } else if (ppm >= 25) {
    doriLabel = "Detección (≥25 PPM)";
    doriColor = "#3b82f6";
  }

  return {
    distanceM: Number(dist2d.toFixed(2)),
    ppm,
    doriLabel,
    doriColor,
    inHorizontalCone,
  };
}
