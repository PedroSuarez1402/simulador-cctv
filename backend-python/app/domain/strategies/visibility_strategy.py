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
Circle2D = Tuple[float, float, float, float]  # cx, cy, radius, obstacle_height_m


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


def _ray_circle_intersection(
    ox: float,
    oy: float,
    dx: float,
    dy: float,
    cx: float,
    cy: float,
    radius: float,
) -> Optional[float]:
    """Intersección analítica rayo-círculo para columnas/cilindros."""
    fx = ox - cx
    fy = oy - cy
    a = dx * dx + dy * dy
    b = 2.0 * (fx * dx + fy * dy)
    cc = fx * fx + fy * fy - radius * radius
    disc = b * b - 4.0 * a * cc
    if disc < 0.0:
        return None
    sqrt_d = math.sqrt(disc)
    t1 = (-b - sqrt_d) / (2.0 * a)
    t2 = (-b + sqrt_d) / (2.0 * a)
    if t1 >= 0.02:
        return t1
    if t1 < 0.02 and t2 >= 0.02 and cc < -0.02:
        return 0.02
    return None


def _num_or(val: object, fallback: float) -> float:
    if isinstance(val, (int, float)) and math.isfinite(val):
        return float(val)
    return fallback


def _wall_to_blockers(w: WallSegment) -> Tuple[List[Segment2D], List[Circle2D]]:
    """Convierte cualquier muro o volumen geométrico opaco en primitivos de raycasting 2D."""
    g = w.geometry or {}
    raw_h = g.get("h")
    obs_h = _num_or(raw_h, w.height_m) if _num_or(raw_h, 0.0) > 0 else w.height_m
    if w.wall_type.lower() == "vidrio" or obs_h <= 0.3:
        return [], []

    shape = (w.shape_type or "line").lower()
    segs: List[Segment2D] = []
    circles: List[Circle2D] = []

    if shape == "cyl":
        cx = _num_or(g.get("x"), w.x1_m)
        cy = _num_or(g.get("y"), w.y1_m)
        fallback_r = math.hypot(w.x2_m - w.x1_m, w.y2_m - w.y1_m)
        radius = max(0.05, _num_or(g.get("radius"), fallback_r))
        circles.append((cx, cy, radius, obs_h))
        return segs, circles

    if shape == "rect":
        x = _num_or(g.get("x"), min(w.x1_m, w.x2_m))
        y = _num_or(g.get("y"), min(w.y1_m, w.y2_m))
        width = max(0.05, _num_or(g.get("width"), abs(w.x2_m - w.x1_m)))
        depth_val = g.get("depth") if g.get("depth") is not None else g.get("height")
        depth = max(0.05, _num_or(depth_val, abs(w.y2_m - w.y1_m)))
        corners = [(x, y), (x + width, y), (x + width, y + depth), (x, y + depth)]
        for i in range(4):
            x1, y1 = corners[i]
            x2, y2 = corners[(i + 1) % 4]
            segs.append((x1, y1, x2, y2, obs_h))
        return segs, circles

    if shape == "poly":
        raw_pts = g.get("points")
        pts: List[Tuple[float, float]] = []
        if isinstance(raw_pts, list):
            for pt in raw_pts:
                if isinstance(pt, (list, tuple)) and len(pt) >= 2:
                    px, py = pt[0], pt[1]
                    if isinstance(px, (int, float)) and isinstance(py, (int, float)):
                        pts.append((float(px), float(py)))
        if len(pts) < 3:
            min_x, max_x = min(w.x1_m, w.x2_m), max(w.x1_m, w.x2_m)
            min_y, max_y = min(w.y1_m, w.y2_m), max(w.y1_m, w.y2_m)
            pts = [((min_x + max_x) / 2.0, min_y), (max_x, max_y), (min_x, max_y)]
        n = len(pts)
        for i in range(n):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % n]
            segs.append((x1, y1, x2, y2, obs_h))
        return segs, circles

    x1 = _num_or(g.get("x1"), w.x1_m)
    y1 = _num_or(g.get("y1"), w.y1_m)
    x2 = _num_or(g.get("x2"), w.x2_m)
    y2 = _num_or(g.get("y2"), w.y2_m)
    segs.append((x1, y1, x2, y2, obs_h))
    return segs, circles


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


def _is_circle_in_cone(
    x: float,
    y: float,
    radius: float,
    cx: float,
    cy: float,
    pan_rad: float,
    half_fov: float,
    reach_m: float,
) -> bool:
    dx = x - cx
    dy = y - cy
    dist_sq = dx * dx + dy * dy
    max_r = reach_m + radius
    if dist_sq > max_r * max_r:
        return False
    dist = math.sqrt(dist_sq)
    if dist <= radius + 1e-4:
        return True
    ang = math.atan2(dy, dx)
    delta = abs(math.atan2(math.sin(ang - pan_rad), math.cos(ang - pan_rad)))
    ang_radius = math.asin(min(1.0, radius / dist))
    return delta - ang_radius <= half_fov + 1e-3


def _is_segment_in_cone(
    seg: Segment2D,
    cx: float,
    cy: float,
    pan_rad: float,
    half_fov: float,
    reach_m: float,
) -> bool:
    mx = (seg[0] + seg[2]) * 0.5
    my = (seg[1] + seg[3]) * 0.5
    half_len = math.hypot(seg[2] - seg[0], seg[3] - seg[1]) * 0.5
    return _is_circle_in_cone(mx, my, half_len, cx, cy, pan_rad, half_fov, reach_m)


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

        # Collect blocking segments & circles with spatial culling (ignore 'vidrio' glass walls!)
        segments: List[Segment2D] = []
        circles: List[Circle2D] = []
        for w in walls:
            w_segs, w_circles = _wall_to_blockers(w)
            for s in w_segs:
                if _is_segment_in_cone(s, cam.x_m, cam.y_m, pan_rad, half_fov, reach_m):
                    segments.append(s)
            for c in w_circles:
                if _is_circle_in_cone(c[0], c[1], c[2], cam.x_m, cam.y_m, pan_rad, half_fov, reach_m):
                    circles.append(c)
        for obs in obstacles:
            if obs.blocks_vision and obs.height_m >= 0.8:
                obs_radius = math.hypot(obs.width_m, obs.depth_m) * 0.5
                if _is_circle_in_cone(obs.x_m, obs.y_m, obs_radius, cam.x_m, cam.y_m, pan_rad, half_fov, reach_m):
                    segments.extend(_box_to_segments(obs))

        def normalize_delta(a: float) -> float:
            return math.atan2(math.sin(a - pan_rad), math.cos(a - pan_rad))

        # Uniform sweep angles + jittered vertex/tangent angles inside cone for crisp corners
        rays: List[Tuple[float, float]] = [
            (normalize_delta(start_ang + (end_ang - start_ang) * (i / max(1, self.base_samples))),
             start_ang + (end_ang - start_ang) * (i / max(1, self.base_samples)))
            for i in range(self.base_samples + 1)
        ]

        def push_if_in_cone(cand: float) -> None:
            delta = normalize_delta(cand)
            if abs(delta) <= half_fov:
                rays.append((delta, cand))

        for x1, y1, x2, y2, _ in segments:
            for vx, vy in ((x1, y1), (x2, y2)):
                ang = math.atan2(vy - cam.y_m, vx - cam.x_m)
                for eps in (-1e-4, 0.0, 1e-4):
                    push_if_in_cone(ang + eps)

        for cx, cy, radius, _ in circles:
            dist_c = math.hypot(cx - cam.x_m, cy - cam.y_m)
            if dist_c > radius + 1e-4:
                center_ang = math.atan2(cy - cam.y_m, cx - cam.x_m)
                tangent_half = math.asin(min(1.0, radius / dist_c))
                for t_ang in (center_ang - tangent_half, center_ang + tangent_half):
                    for eps in (-1e-4, 0.0, 1e-4):
                        push_if_in_cone(t_ang + eps)
                arc_samples = 16
                for k in range(1, arc_samples):
                    push_if_in_cone(
                        center_ang - tangent_half + (2.0 * tangent_half * k) / arc_samples
                    )

        rays.sort(key=lambda r: r[0])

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

        def is_blocker_occluding(obs_h: float, t: float) -> bool:
            ray_h_at_t = cam.mount_height_m - (cam.mount_height_m - target_eval_h) * (t / max(reach_m, 0.1))
            return obs_h >= min(ray_h_at_t, cam.mount_height_m - 0.15) or obs_h >= 1.7

        # Preparar segmentos para sweep-line angular
        always_test_segs: List[Segment2D] = []
        sweep_segs: List[Tuple[float, float, Segment2D]] = []
        angle_eps = 2e-4
        for seg in segments:
            k1 = normalize_delta(math.atan2(seg[1] - cam.y_m, seg[0] - cam.x_m))
            k2 = normalize_delta(math.atan2(seg[3] - cam.y_m, seg[2] - cam.x_m))
            if abs(k2 - k1) > math.pi - 1e-3:
                always_test_segs.append(seg)
            else:
                sweep_segs.append((min(k1, k2) - angle_eps, max(k1, k2) + angle_eps, seg))
        sweep_segs.sort(key=lambda entry: entry[0])

        active_segs: List[Tuple[float, float, Segment2D]] = []
        next_idx = 0
        n_sweep = len(sweep_segs)
        last_key = -1e9

        for key, ang in rays:
            if key - last_key < 1e-5:
                continue
            last_key = key

            while next_idx < n_sweep and sweep_segs[next_idx][0] <= key:
                if sweep_segs[next_idx][1] >= key:
                    active_segs.append(sweep_segs[next_idx])
                next_idx += 1

            if active_segs:
                active_segs = [entry for entry in active_segs if entry[1] >= key]

            dx, dy = math.cos(ang), math.sin(ang)
            min_t = reach_m
            for _, _, (x1, y1, x2, y2, obs_h) in active_segs:
                t = _ray_segment_intersection(cam.x_m, cam.y_m, dx, dy, x1, y1, x2, y2)
                if t is not None and t < min_t and is_blocker_occluding(obs_h, t):
                    min_t = t
            for x1, y1, x2, y2, obs_h in always_test_segs:
                t = _ray_segment_intersection(cam.x_m, cam.y_m, dx, dy, x1, y1, x2, y2)
                if t is not None and t < min_t and is_blocker_occluding(obs_h, t):
                    min_t = t
            for cx, cy, radius, obs_h in circles:
                t = _ray_circle_intersection(cam.x_m, cam.y_m, dx, dy, cx, cy, radius)
                if t is not None and t < min_t and is_blocker_occluding(obs_h, t):
                    min_t = t
            vis_poly.append(
                (round(cam.x_m + min_t * dx, 3), round(cam.y_m + min_t * dy, 3))
            )

        cone_area = _polygon_area(cone_poly)
        vis_area = _polygon_area(vis_poly)
        occluded_ratio = round(max(0.0, min(1.0, 1.0 - (vis_area / cone_area))) if cone_area > 1e-4 else 0.0, 4)

        return vis_poly, cone_poly, occluded_ratio
