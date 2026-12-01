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


class NvrCameraItemSchema(BaseModel):
    camera_name: str
    display_name: str
    resolution_label: str = ""
    bitrate_mbps: float = 0.0
    storage_gb: float = 0.0
    effective_power_watts: float = 0.0


class NvrSizingReportSchema(BaseModel):
    retention_days: int = 30
    codec: str = "H.265"
    fps: int = 15
    hours_per_day: int = 24
    scene_complexity: str = "medium"
    camera_count: int = 0
    total_bitrate_mbps: float = 0.0
    recommended_nvr_bandwidth_mbps: float = 0.0
    total_storage_gb: float = 0.0
    total_storage_tb: float = 0.0
    recommended_drives_label: str = "-"
    total_poe_watts: float = 0.0
    recommended_poe_budget_watts: float = 0.0
    recommended_switch_ports: int = 0
    cameras: List[NvrCameraItemSchema] = Field(default_factory=list)


class LprVehicleResultSchema(BaseModel):
    vehicle_id: str
    vehicle_label: str
    distance_m: float = 0.0
    plate_width_px: int = 0
    char_height_px: int = 0
    vertical_angle_deg: float = 0.0
    horizontal_angle_deg: float = 0.0
    plate_side: str = "front"
    verdict: str = "NO_APTO"
    reasons: List[str] = Field(default_factory=list)
    short_reason: str = ""


class LprCameraReportSchema(BaseModel):
    camera_id: str
    camera_name: str
    standard_label: str
    plate_dimensions_label: str
    plate_height_m: float = 0.5
    resolution_width_px: int = 1920
    hfov_deg: float = 90.0
    min_dist_m: float = 0.0
    max_dist_m: float = 0.0
    has_valid_window: bool = False
    warning_message: Optional[str] = None
    speed_scenario_label: str = ""
    design_speed_kmh: float = 0.0
    lighting_label: str = ""
    captured_frames: int = 0
    transit_time_sec: float = 0.0
    effective_fps: int = 0
    required_shutter_label: str = ""
    blur_displacement_mm: float = 0.0
    hardware_status: str = "optimal"
    hardware_warnings: List[str] = Field(default_factory=list)
    vehicles: List[LprVehicleResultSchema] = Field(default_factory=list)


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
    nvr_sizing: Optional[NvrSizingReportSchema] = None
    lpr_validations: List[LprCameraReportSchema] = Field(default_factory=list)

