"""
Patrón de Comportamiento: Strategy (refactoring.guru/design-patterns/strategy)
Estrategia de Visibilidad 2D y Oclusión de Puntos Ciegos mediante barrido angular de rayos contra muros y obstáculos 3D,
incorporando verificación de línea de visión en elevación 3D y traspaso en vidrios transparentes ('vidrio').
"""
from abc import ABC, abstractmethod
import math
from typing import List, Tuple, Optional
from app.domain.entities.camera import CameraOpticalInput
from app.domain.entities.geometry import ObstacleBox, WallSegment


Segment2D = Tuple[float, float, float, float, float]  # x1, y1, x2, y2, obstacle_height_m


def _ray_segment_intersection(
    ox: float,
    oy: float,
    dx: float,
    dy: float,
    x1: float,
    y1: float,
    x2: float,
    y2: float,
) -> Optional[float]:
    """Retorna la distancia del rayo t >= 0 si el rayo (ox, oy) + t*(dx, dy) interseca el segmento (x1,y1)-(x2,y2)."""
    sx = x2 - x1
    sy = y2 - y1
    denom = dx * sy - dy * sx
    if abs(denom) < 1e-9:
        return None
    qpx = x1 - ox
    qpy = y1 - oy
    t = (qpx * sy - qpy * sx) / denom
    u = (qpx * dy - qpy * dx) / denom
    if t >= 0.02 and -1e-6 <= u <= 1.0 + 1e-6:
        return t
    return None


def _box_to_segments(obs: ObstacleBox) -> List[Segment2D]:
    hw = obs.width_m / 2.0
    hd = obs.depth_m / 2.0
    rad = math.radians(obs.rotation_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    corners_local = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
    corners = [
        (obs.x_m + lx * ca - ly * sa, obs.y_m + lx * sa + ly * ca)
        for lx, ly in corners_local
    ]
    segs: List[Segment2D] = []
    for i in range(4):
        x1, y1 = corners[i]
        x2, y2 = corners[(i + 1) % 4]
        segs.append((x1, y1, x2, y2, obs.height_m))
    return segs


def _polygon_area(pts: List[Tuple[float, float]]) -> float:
    if len(pts) < 3:
        return 0.0
    area = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


class VisibilityStrategy(ABC):
    @abstractmethod
    def compute_visibility(
        self,
        cam: CameraOpticalInput,
        hfov_deg: float,
        reach_m: float,
        walls: List[WallSegment],
        obstacles: List[ObstacleBox],
    ) -> Tuple[List[Tuple[float, float]], List[Tuple[float, float]], float]:
        """Returns (clipped_visibility_polygon, unoccluded_cone_polygon, occluded_ratio)."""
        raise NotImplementedError


class AngularRaycastVisibilityStrategy(VisibilityStrategy):
    """
    Sweeps rays across [pan - HFOV/2, pan + HFOV/2] plus exact obstacle vertex angles
    to compute a sharp 2D visibility polygon and quantify obstacle-induced blind spots.
    """

    def __init__(self, base_samples: int = 96):
        self.base_samples = base_samples

    def compute_visibility(
        self,
        cam: CameraOpticalInput,
        hfov_deg: float,
        reach_m: float,
        walls: List[WallSegment],
        obstacles: List[ObstacleBox],
    ) -> Tuple[List[Tuple[float, float]], List[Tuple[float, float]], float]:
        pan_rad = math.radians(cam.pan_deg)
        half_fov = math.radians(max(1.0, min(179.0, hfov_deg))) / 2.0
        start_ang = pan_rad - half_fov
        end_ang = pan_rad + half_fov

        # Collect blocking segments (ignore 'vidrio' glass walls!)
        segments: List[Segment2D] = []
        for w in walls:
            if w.wall_type.lower() != "vidrio" and w.height_m > 0.3:
                segments.append((w.x1_m, w.y1_m, w.x2_m, w.y2_m, w.height_m))
        for obs in obstacles:
            if obs.blocks_vision and obs.height_m >= 0.8:
                segments.extend(_box_to_segments(obs))

        # Uniform sweep angles + jittered vertex angles inside cone for crisp corners
        angles = [
            start_ang + (end_ang - start_ang) * (i / max(1, self.base_samples))
            for i in range(self.base_samples + 1)
        ]

        def normalize_delta(a: float) -> float:
            return math.atan2(math.sin(a - pan_rad), math.cos(a - pan_rad))

        for x1, y1, x2, y2, _ in segments:
            for vx, vy in ((x1, y1), (x2, y2)):
                ang = math.atan2(vy - cam.y_m, vx - cam.x_m)
                for eps in (-1e-4, 0.0, 1e-4):
                    cand = ang + eps
                    if abs(normalize_delta(cand)) <= half_fov:
                        angles.append(cand)

        angles.sort(key=lambda a: normalize_delta(a))

        vis_poly: List[Tuple[float, float]] = [(round(cam.x_m, 3), round(cam.y_m, 3))]
        cone_poly: List[Tuple[float, float]] = [(round(cam.x_m, 3), round(cam.y_m, 3))]

        # Check 3D height occlusion: obstacle at distance t blocks target height ~1.0m at reach_m
        # if obstacle_height >= line-of-sight height at distance t
        target_eval_h = 1.0
        for i in range(self.base_samples + 1):
            a = start_ang + (end_ang - start_ang) * (i / max(1, self.base_samples))
            cone_poly.append(
                (round(cam.x_m + reach_m * math.cos(a), 3), round(cam.y_m + reach_m * math.sin(a), 3))
            )

        for ang in angles:
            dx, dy = math.cos(ang), math.sin(ang)
            min_t = reach_m
            for x1, y1, x2, y2, obs_h in segments:
                t = _ray_segment_intersection(cam.x_m, cam.y_m, dx, dy, x1, y1, x2, y2)
                if t is not None and t < min_t:
                    # Interpolate ray elevation from camera mount_height_m down to target_eval_h at reach_m
                    ray_h_at_t = cam.mount_height_m - (cam.mount_height_m - target_eval_h) * (t / max(reach_m, 0.1))
                    if obs_h >= min(ray_h_at_t, cam.mount_height_m - 0.15) or obs_h >= 1.7:
                        min_t = t
            vis_poly.append(
                (round(cam.x_m + min_t * dx, 3), round(cam.y_m + min_t * dy, 3))
            )

        cone_area = _polygon_area(cone_poly)
        vis_area = _polygon_area(vis_poly)
        occluded_ratio = round(max(0.0, min(1.0, 1.0 - (vis_area / cone_area))) if cone_area > 1e-4 else 0.0, 4)

        return vis_poly, cone_poly, occluded_ratio
