"""
Presentation Layer: Pydantic REST Schemas for validation & OpenAPI documentation.
"""
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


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
    max_reach_m: float = Field(default=25.0, ge=1.0, le=500.0)
    target_height_m: float = Field(default=1.6, ge=0.0, le=5.0)


class WallInputSchema(BaseModel):
    id: str
    x1_m: float
    y1_m: float
    x2_m: float
    y2_m: float
    height_m: float = Field(default=2.8, ge=0.1, le=30.0)
    wall_type: Literal["muro", "vidrio"] = "muro"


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


class PdfToPngRequest(BaseModel):
    pdf_base64: str
    page_index: int = 0
    scale: float = Field(default=2.0, ge=0.5, le=4.0)


class PdfToPngResponse(BaseModel):
    data_url: str
    width: int
    height: int
    page_count: int


class ReportCameraSchema(BaseModel):
    id: str
    name: str
    brand: str = "Genérica"
    model: str = "IP-Cam"
    x_m: float = 0.0
    y_m: float = 0.0
    mount_height_m: float = 3.0
    tilt_deg: float = 15.0
    pan_deg: float = 0.0
    focal_length_mm: float = 2.8
    sensor_width_mm: float = 5.37
    sensor_height_mm: float = 3.04
    megapixels: float = 4.0
    hfov_deg: float = 90.0
    vfov_deg: float = 50.0
    dead_zone_m: float = 1.5
    identification_m: float = 4.0
    recognition_m: float = 8.0
    observation_m: float = 16.0
    detection_m: float = 25.0
    occluded_pct: float = 0.0
    pov_snapshot_data_url: Optional[str] = None


class ReportExportRequest(BaseModel):
    format: Literal["pdf", "docx"] = "pdf"
    project_name: str = "Proyecto Simulador CCTV"
    author: str = "Ingeniería de Seguridad"
    organization: str = "Simulador CCTV"
    notes: str = ""
    scale_px_per_meter: float = 20.0
    total_walls: int = 0
    total_obstacles: int = 0
    plan_2d_data_url: Optional[str] = None
    cameras: List[ReportCameraSchema] = Field(default_factory=list)
