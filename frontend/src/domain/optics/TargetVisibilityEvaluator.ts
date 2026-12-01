/**
 * Capa de Dominio - Óptica 3D: TargetVisibilityEvaluator
 * Evaluador matemático puro (sin React ni Three.js) de visibilidad real por línea
 * de vista 3D: verifica encuadre horizontal/vertical del frustum y descarta objetivos
 * ocultos detrás de muros opacos u otros volúmenes 3D sólidos (como vehículos o muebles).
 */
import {
  CameraCatalogItem,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
} from "../types";
import { toCanvasRotationRad } from "../geometry/SceneTransform3D";
import {
  resolveWallShape,
  toWallBoundarySegments,
} from "../geometry/WallShapeGeometry";
import { getFisheyeCoverageMode } from "./CameraMetadataResolver";
import { parseLensSpec } from "./OpticalStrategy";

interface OccluderSeg2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  heightM: number;
}

interface OccluderCircle2D {
  cx: number;
  cy: number;
  radius: number;
  heightM: number;
}

interface SamplePoint3D {
  x: number;
  y: number;
  z: number;
}

function raySegmentHitDist(
  ox: number,
  oy: number,
  ux: number,
  uy: number,
  s: OccluderSeg2D
): number | null {
  const sx = s.x2 - s.x1;
  const sy = s.y2 - s.y1;
  const denom = ux * sy - uy * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = s.x1 - ox;
  const qpy = s.y1 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * uy - qpy * ux) / denom;
  if (t >= 0.05 && u >= -1e-6 && u <= 1.000001) return t;
  return null;
}

function rayCircleHitDist(
  ox: number,
  oy: number,
  ux: number,
  uy: number,
  c: OccluderCircle2D
): number | null {
  const fx = ox - c.cx;
  const fy = oy - c.cy;
  const b = 2 * (fx * ux + fy * uy);
  const cc = fx * fx + fy * fy - c.radius * c.radius;
  const disc = b * b - 4 * cc;
  if (disc < 0) return null;
  const sqrtDisc = Math.sqrt(disc);
  const t1 = (-b - sqrtDisc) * 0.5;
  const t2 = (-b + sqrtDisc) * 0.5;
  if (t1 >= 0.05) return t1;
  if (t1 < 0.05 && t2 >= 0.05 && cc < -0.02) return 0.05;
  return null;
}

function buildObjectOccluderSegments(obj: PlacedSceneObject): OccluderSeg2D[] {
  const hw = obj.widthM * 0.47;
  const hd = obj.depthM * 0.47;
  const rad = toCanvasRotationRad(obj.rotationDeg);
  const ca = Math.cos(rad);
  const sa = Math.sin(rad);
  const corners: Array<[number, number]> = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([lx, ly]) => [
    obj.xMeters + lx * ca - ly * sa,
    obj.yMeters + lx * sa + ly * ca,
  ]);

  const segments: OccluderSeg2D[] = [];
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = corners[i];
    const [x2, y2] = corners[(i + 1) % 4];
    segments.push({ x1, y1, x2, y2, heightM: obj.heightM });
  }
  return segments;
}

function collectOccluders(
  walls: PlacedWall[],
  objects: PlacedSceneObject[],
  targetId: string
): { segments: OccluderSeg2D[]; circles: OccluderCircle2D[] } {
  const segments: OccluderSeg2D[] = [];
  const circles: OccluderCircle2D[] = [];

  for (const wall of walls) {
    if (wall.wallType === "vidrio") continue;
    const resolved = resolveWallShape(wall);
    if (resolved.heightM <= 0.25) continue;

    if (resolved.shapeType === "cyl") {
      circles.push({
        cx: resolved.cx,
        cy: resolved.cy,
        radius: resolved.radius,
        heightM: resolved.heightM,
      });
    } else {
      for (const seg of toWallBoundarySegments(wall)) {
        segments.push({ ...seg, heightM: resolved.heightM });
      }
    }
  }

  for (const other of objects) {
    if (other.id === targetId || other.heightM < 0.35) continue;
    segments.push(...buildObjectOccluderSegments(other));
  }

  return { segments, circles };
}

function buildTargetSamplePoints(target: PlacedSceneObject): SamplePoint3D[] {
  const h = Math.max(0.2, target.heightM);
  const hw = Math.max(0.08, target.widthM * 0.35);
  const hd = Math.max(0.08, target.depthM * 0.35);
  const rad = toCanvasRotationRad(target.rotationDeg);
  const ca = Math.cos(rad);
  const sa = Math.sin(rad);

  const perimeter: Array<[number, number]> = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];

  const points: SamplePoint3D[] = [
    { x: target.xMeters, y: target.yMeters, z: h * 0.72 },
    { x: target.xMeters, y: target.yMeters, z: h * 0.45 },
  ];

  for (const [lx, ly] of perimeter) {
    points.push({
      x: target.xMeters + lx * ca - ly * sa,
      y: target.yMeters + lx * sa + ly * ca,
      z: h * 0.65,
    });
  }

  return points;
}

function resolveCameraFrustum(
  cam: PlacedCamera,
  catalog?: CameraCatalogItem[]
): {
  hfovRad: number;
  vfovRad: number;
  tiltRad: number;
  panRad: number;
  zenithalFisheye: boolean;
  wallFisheye: boolean;
} {
  const focal = Math.max(0.5, cam.focalLengthMm);
  const theoreticalHfovRad = 2 * Math.atan(Math.max(1, cam.sensorWidthMm) / (2 * focal));
  const theoreticalVfovRad = 2 * Math.atan(Math.max(0.75, cam.sensorHeightMm) / (2 * focal));
  const parsedLens = parseLensSpec(cam.lensSpec);
  const isAtNominalFocal =
    parsedLens.kind === "fixed" || Math.abs(focal - parsedLens.minMm) < 0.15;

  const fisheyeMode = getFisheyeCoverageMode(cam, undefined, catalog);
  const zenithalFisheye = fisheyeMode === "circle_360";
  const wallFisheye = fisheyeMode === "semicircle_180";

  const hfovRad = zenithalFisheye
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

  return {
    hfovRad,
    vfovRad,
    tiltRad: (Math.max(-89.5, Math.min(89.5, cam.tiltDeg)) * Math.PI) / 180,
    panRad: (cam.panDeg * Math.PI) / 180,
    zenithalFisheye,
    wallFisheye,
  };
}

/**
 * Determina si un objeto 3D (`target`) es visible desde `cam` considerando frustum 3D
 * y oclusión física contra muros opacos y otros objetos de escena.
 */
export function isTargetVisibleFromCamera(
  cam: PlacedCamera,
  target: PlacedSceneObject,
  walls: PlacedWall[],
  objects: PlacedSceneObject[],
  catalog?: CameraCatalogItem[]
): boolean {
  const maxDist = cam.maxReachM * 1.15;
  const frustum = resolveCameraFrustum(cam, catalog);
  const { segments, circles } = collectOccluders(walls, objects, target.id);
  const samples = buildTargetSamplePoints(target);

  for (const pt of samples) {
    const dx = pt.x - cam.xMeters;
    const dy = pt.y - cam.yMeters;
    const dist2d = Math.hypot(dx, dy);
    if (dist2d <= 0.05 || dist2d > maxDist) continue;

    const ang = Math.atan2(dy, dx);
    const deltaPan = Math.abs(
      Math.atan2(Math.sin(ang - frustum.panRad), Math.cos(ang - frustum.panRad))
    );
    const inHoriz =
      frustum.zenithalFisheye ||
      (frustum.wallFisheye ? deltaPan <= Math.PI / 2 : deltaPan <= frustum.hfovRad * 0.5);
    if (!inHoriz) continue;

    if (!frustum.zenithalFisheye && !frustum.wallFisheye) {
      const depressionRad = Math.atan2(cam.mountHeightM - pt.z, dist2d);
      const minElev = frustum.tiltRad - frustum.vfovRad * 0.5 - 0.06;
      const maxElev = frustum.tiltRad + frustum.vfovRad * 0.5 + 0.06;
      if (depressionRad < minElev || depressionRad > maxElev) continue;
    }

    const ux = dx / dist2d;
    const uy = dy / dist2d;
    const maxHitT = dist2d - 0.08;
    let occluded = false;

    for (const seg of segments) {
      const t = raySegmentHitDist(cam.xMeters, cam.yMeters, ux, uy, seg);
      if (t === null || t >= maxHitT) continue;
      const rayHeightAtT = cam.mountHeightM + (pt.z - cam.mountHeightM) * (t / dist2d);
      if (seg.heightM >= rayHeightAtT) {
        occluded = true;
        break;
      }
    }
    if (occluded) continue;

    for (const circ of circles) {
      const t = rayCircleHitDist(cam.xMeters, cam.yMeters, ux, uy, circ);
      if (t === null || t >= maxHitT) continue;
      const rayHeightAtT = cam.mountHeightM + (pt.z - cam.mountHeightM) * (t / dist2d);
      if (circ.heightM >= rayHeightAtT) {
        occluded = true;
        break;
      }
    }

    if (!occluded) {
      return true;
    }
  }

  return false;
}
