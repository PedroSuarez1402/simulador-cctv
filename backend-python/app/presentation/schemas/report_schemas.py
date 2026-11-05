"""
Capa de Presentación: Esquemas Pydantic para Rasterización de Planos y Exportación de Informes.
Define contratos de entrada y salida para conversión PDF a imagen y reportes de ingeniería.
"""
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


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

