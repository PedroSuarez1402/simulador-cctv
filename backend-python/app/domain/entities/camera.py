"""
Capa de Dominio - Entidades de Cámara y Métricas Ópticas:
Define las estructuras inmutables para parámetros de cámara, bandas DORI y resultados de análisis.
"""
from dataclasses import dataclass, field
from typing import List, Optional, Tuple


@dataclass(frozen=True)
class CameraOpticalInput:
    """Parámetros ópticos de entrada calibrados de una cámara en la escena."""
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
    default_focal_mm: Optional[float] = None
    official_hfov_deg: Optional[float] = None
    official_vfov_deg: Optional[float] = None
    ir_range_m: Optional[float] = None


@dataclass
class DoriBand:
    """Banda de resolución espacial y densidad de píxeles según la norma IEC 62676-4."""
    level: str
    ppm_threshold: float
    start_m: float
    end_m: float
    width_at_end_m: float
    color_hex: str


@dataclass
class CameraAnalysisResult:
    """Resultado del cálculo óptico, zonas ciegas, alcance y visibilidad 2D de una cámara."""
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

