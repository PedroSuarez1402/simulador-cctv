"""
Capa de Presentación: Esquemas Pydantic para el Extractor Inteligente de Datasheets PDF.
Define la solicitud (PDF en Base64 o texto crudo) y los registros candidatos devueltos para revisión.
"""
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

CameraCategoryLiteral = Literal[
    "bullet", "dome", "turret", "ptz", "fisheye", "multisensor", "box"
]
CameraLensTypeLiteral = Literal[
    "fixed", "varifocal_manual", "motorized_zoom", "fisheye"
]
ParserStrategyLiteral = Literal["dahua", "hikvision", "axis", "hanwha", "generic"]


class ParseDatasheetRequest(BaseModel):
    pdf_base64: Optional[str] = Field(
        default=None,
        description="Contenido del PDF codificado en Base64 o DataURL data:application/pdf;base64,...",
    )
    raw_text: Optional[str] = Field(
        default=None,
        description="Texto crudo extraído del datasheet (opcional, útil para pruebas unitarias).",
    )
    filename: Optional[str] = Field(default="datasheet.pdf")


class DatasheetCameraCandidateSchema(BaseModel):
    brand: str
    model: str
    part_number: Optional[str] = None
    category: CameraCategoryLiteral = "dome"
    megapixels: float
    resolution_width_px: int
    resolution_height_px: int
    sensor_format_label: str = '1/2.8"'
    sensor_width_mm: float = 5.37
    sensor_height_mm: float = 3.04
    lens_type: CameraLensTypeLiteral = "fixed"
    lens_spec: str
    min_focal_mm: float
    max_focal_mm: float
    default_focal_mm: float
    official_hfov_deg: Optional[float] = None
    official_vfov_deg: Optional[float] = None
    ir_range_m: float = 30.0
    default_reach_m: float = 30.0
    wdr_db: Optional[int] = None
    ip_rating: Optional[str] = None
    ik_rating: Optional[str] = None
    power_spec: Optional[str] = None
    detected_fields: List[str] = Field(default_factory=list)
    attention_fields: List[str] = Field(default_factory=list)
    notes: List[str] = Field(default_factory=list)


class ParseDatasheetResponse(BaseModel):
    vendor_detected: str
    base_model_detected: str
    page_count: int
    variant_mode: Literal["fixed_variants", "varifocal_single", "single_fixed"]
    is_supported_brand: bool = False
    parser_strategy: ParserStrategyLiteral = "generic"
    candidates: List[DatasheetCameraCandidateSchema]
    warnings: List[str] = Field(default_factory=list)
