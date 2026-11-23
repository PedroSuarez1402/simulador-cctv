"""
Capa de Presentación: Esquemas Pydantic para Simulación Óptica y Visibilidad DORI.
Define contratos de entrada y salida para cálculo de lentes, cobertura y oclusión.
"""
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


WallShapeType = Literal["line", "rect", "cyl", "poly"]


class WallGeometrySchema(BaseModel):
    model_config = ConfigDict(extra="allow")

    x: Optional[float] = None
    y: Optional[float] = None
    width: Optional[float] = None
    height: Optional[float] = None
    depth: Optional[float] = None
    radius: Optional[float] = None
    points: Optional[List[List[float]]] = None
    x1: Optional[float] = None
    y1: Optional[float] = None
    x2: Optional[float] = None
    y2: Optional[float] = None
    h: Optional[float] = None


class CameraInputSchema(BaseModel):
    id: str
    name: str
    x_m: float
    y_m: float
    mount_height_m: float = Field(default=3.0, ge=0.3, le=50.0)
    tilt_deg: float = Field(default=15.0, ge=0.0, le=89.5)
    pan_deg: float = Field(default=0.0)
    focal_length_mm: float = Field(default=2.8, gt=0.4, le=300.0)
    sensor_width_mm: float = Field(default=5.37, gt=0.5, le=50.0)
    sensor_height_mm: float = Field(default=3.04, gt=0.5, le=40.0)
    resolution_mp: float = Field(default=4.0, gt=0.1, le=128.0)
    horizontal_pixels: int = Field(default=2560, ge=320, le=16384)
    vertical_pixels: int = Field(default=1440, ge=240, le=16384)
    default_focal_mm: Optional[float] = None
    official_hfov_deg: Optional[float] = None
    official_vfov_deg: Optional[float] = None
    ir_range_m: Optional[float] = None
    max_reach_m: float = Field(default=25.0, ge=1.0, le=500.0)
    target_height_m: float = Field(default=1.6, ge=0.0, le=5.0)


class WallInputSchema(BaseModel):
    id: str
    x1_m: float
    y1_m: float
    x2_m: float
    y2_m: float
    height_m: float = Field(default=2.8, ge=0.1, le=30.0)
    thickness_m: float = Field(default=0.2, ge=0.01, le=10.0)
    wall_type: Literal["muro", "vidrio"] = "muro"
    shape_type: WallShapeType = "line"
    geometry: Optional[WallGeometrySchema] = None


class ObstacleInputSchema(BaseModel):
    id: str
    x_m: float
    y_m: float
    width_m: float = Field(default=1.0, gt=0.05)
    depth_m: float = Field(default=1.0, gt=0.05)
    height_m: float = Field(default=1.8, gt=0.05)
    rotation_deg: float = 0.0
    blocks_vision: bool = True


class SceneAnalyzeRequest(BaseModel):
    cameras: List[CameraInputSchema] = Field(default_factory=list)
    walls: List[WallInputSchema] = Field(default_factory=list)
    obstacles: List[ObstacleInputSchema] = Field(default_factory=list)


class DoriBandSchema(BaseModel):
    level: str
    ppm_threshold: float
    start_m: float
    end_m: float
    width_at_end_m: float
    color_hex: str


class CameraAnalysisSchema(BaseModel):
    camera_id: str
    hfov_deg: float
    vfov_deg: float
    dead_zone_m: float
    dead_zone_width_m: float
    effective_reach_m: float
    fov_width_at_reach_m: float
    dori_bands: List[DoriBandSchema]
    visibility_polygon_m: List[List[float]]
    unoccluded_cone_m: List[List[float]]
    occluded_area_ratio: float


class SceneAnalyzeResponse(BaseModel):
    results: List[CameraAnalysisSchema]

