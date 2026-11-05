from dataclasses import dataclass, field
from typing import List, Tuple, Optional


@dataclass(frozen=True)
class CameraOpticalInput:
    id: str
    name: str
    x_m: float
    y_m: float
    mount_height_m: float
    tilt_deg: float
    pan_deg: float
    focal_length_mm: float
    sensor_width_mm: float
    sensor_height_mm: float
    resolution_mp: float
    horizontal_pixels: int
    vertical_pixels: int
    max_reach_m: float
    target_height_m: float = 1.6


@dataclass(frozen=True)
class WallSegment:
    id: str
    x1_m: float
    y1_m: float
    x2_m: float
    y2_m: float
    height_m: float
    wall_type: str = "muro"  # "muro" (opaque) | "vidrio" (transparent)


@dataclass(frozen=True)
class ObstacleBox:
    id: str
    x_m: float
    y_m: float
    width_m: float
    depth_m: float
    height_m: float
    rotation_deg: float
    blocks_vision: bool = True


@dataclass
class DoriBand:
    level: str
    ppm_threshold: float
    start_m: float
    end_m: float
    width_at_end_m: float
    color_hex: str


@dataclass
class CameraAnalysisResult:
    camera_id: str
    hfov_deg: float
    vfov_deg: float
    dead_zone_m: float
    dead_zone_width_m: float
    effective_reach_m: float
    fov_width_at_reach_m: float
    dori_bands: List[DoriBand] = field(default_factory=list)
    visibility_polygon_m: List[Tuple[float, float]] = field(default_factory=list)
    unoccluded_cone_m: List[Tuple[float, float]] = field(default_factory=list)
    occluded_area_ratio: float = 0.0
