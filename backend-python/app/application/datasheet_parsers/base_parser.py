"""
Patrón de Comportamiento: Strategy (refactoring.guru/design-patterns/strategy)
Interfaz abstracta `DatasheetParserStrategy`, contrato intermedio `ExtractedOpticsPayload`
y ensamblaje normalizado de candidatos `ParseDatasheetResponse`.
Re-exporta las utilidades compartidas desde `parser_utils.py` para compatibilidad interna.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from app.presentation.schemas.datasheet_schemas import (
    CameraCategoryLiteral,
    CameraLensTypeLiteral,
    DatasheetCameraCandidateSchema,
    ParseDatasheetResponse,
    ParserStrategyLiteral,
)
from .parser_utils import (
    SENSOR_DIMENSIONS_TABLE,
    compute_nominal_mp,
    detect_common_category,
    detect_common_ik_rating,
    detect_common_ip_rating,
    detect_common_power_spec,
    detect_common_resolution,
    detect_common_wdr,
    extract_text_from_pdf_base64,
    format_focal,
    lookup_sensor_dimensions,
    normalize_sensor_label,
    normalize_text,
    parse_decimal,
)

__all__ = [
    "SENSOR_DIMENSIONS_TABLE",
    "ExtractedOpticsPayload",
    "DatasheetParserStrategy",
    "extract_text_from_pdf_base64",
    "normalize_text",
    "parse_decimal",
    "format_focal",
    "normalize_sensor_label",
    "lookup_sensor_dimensions",
    "compute_nominal_mp",
    "detect_common_wdr",
    "detect_common_ip_rating",
    "detect_common_ik_rating",
    "detect_common_power_spec",
    "detect_common_resolution",
    "detect_common_category",
]


@dataclass
class ExtractedOpticsPayload:
    """Estructura intermedia limpia producida por cada estrategia de fabricante."""

    brand: str
    base_model: str
    category: CameraCategoryLiteral
    category_found: bool
    sensor_label: str
    sensor_width_mm: float
    sensor_height_mm: float
    sensor_found: bool
    megapixels: float
    resolution_width_px: int
    resolution_height_px: int
    resolution_found: bool
    is_varifocal: bool
    lens_type: CameraLensTypeLiteral
    vf_min_mm: Optional[float] = None
    vf_max_mm: Optional[float] = None
    discrete_focals_mm: List[float] = field(default_factory=list)
    fov_by_focal: Dict[float, Tuple[float, Optional[float]]] = field(default_factory=dict)
    global_fov: Optional[Tuple[float, Optional[float]]] = None
    ir_by_focal: Dict[float, float] = field(default_factory=dict)
    global_ir_m: Optional[float] = None
    dori_by_focal: Dict[float, str] = field(default_factory=dict)
    wdr_db: Optional[int] = None
    ip_rating: Optional[str] = None
    ik_rating: Optional[str] = None
    power_spec: Optional[str] = None
    warnings: List[str] = field(default_factory=list)


class DatasheetParserStrategy(ABC):
    """Contrato abstracto Strategy para extractores especializados por fabricante CCTV."""

    strategy_name: ParserStrategyLiteral = "generic"
    is_supported_brand: bool = False

    @abstractmethod
    def can_handle(self, text: str, filename: str) -> bool:
        """Indica si esta estrategia reconoce el fabricante del datasheet."""

    @abstractmethod
    def extract(self, text: str, filename: str) -> ExtractedOpticsPayload:
        """Extrae los datos ópticos y físicos propios de la gramática del fabricante."""

    def build_variant_sku(self, base_model: str, focal_mm: float) -> str:
        return f"{base_model} ({format_focal(focal_mm)}mm)"

    def parse(
        self, text: str, page_count: int = 1, filename: str = "datasheet.pdf"
    ) -> ParseDatasheetResponse:
        """Método plantilla que ejecuta la estrategia concreta y ensambla los candidatos."""
        payload = self.extract(text, filename)
        warnings = list(payload.warnings)
        base_detected, base_attention = self._evaluate_base_fields(payload, warnings)

        if payload.is_varifocal and payload.vf_min_mm is not None and payload.vf_max_mm is not None:
            variant_mode = "varifocal_single"
            candidates = [self._build_varifocal_candidate(payload, base_detected, base_attention)]
        else:
            focals = payload.discrete_focals_mm if payload.discrete_focals_mm else [2.8]
            multiple = len(focals) > 1
            variant_mode = "fixed_variants" if multiple else "single_fixed"
            candidates = [
                self._build_fixed_candidate(payload, f_mm, multiple, base_detected, base_attention)
                for f_mm in focals
            ]

        return ParseDatasheetResponse(
            vendor_detected=payload.brand,
            base_model_detected=payload.base_model,
            page_count=page_count,
            variant_mode=variant_mode,
            is_supported_brand=self.is_supported_brand,
            parser_strategy=self.strategy_name,
            candidates=candidates,
            warnings=warnings,
        )

    @staticmethod
    def _evaluate_base_fields(
        payload: ExtractedOpticsPayload, warnings: List[str]
    ) -> Tuple[List[str], List[str]]:
        detected: List[str] = []
        attention: List[str] = []

        (detected if payload.brand != "Genérica" else attention).append("brand")
        if payload.base_model != "MODELO-SIN-DETECTAR":
            detected.append("model")
        else:
            attention.append("model")
            warnings.append("No se detectó automáticamente el código de modelo/SKU.")

        (detected if payload.category_found else attention).append("category")

        sensor_fields = ["sensor_format_label", "sensor_width_mm", "sensor_height_mm"]
        if payload.sensor_found:
            detected.extend(sensor_fields)
        else:
            attention.extend(sensor_fields)
            warnings.append('Formato de sensor no localizado; se asignó 1/2.8" por defecto.')

        res_fields = ["megapixels", "resolution_width_px", "resolution_height_px"]
        if payload.resolution_found:
            detected.extend(res_fields)
        else:
            attention.extend(res_fields)
            warnings.append("Resolución nativa no detectada con certeza; verifica píxeles Ancho × Alto.")

        for flag, field_name in [
            (payload.wdr_db is not None, "wdr_db"),
            (bool(payload.ip_rating), "ip_rating"),
            (bool(payload.ik_rating), "ik_rating"),
            (bool(payload.power_spec), "power_spec"),
        ]:
            if flag:
                detected.append(field_name)

        return detected, attention

    @staticmethod
    def _build_varifocal_candidate(
        payload: ExtractedOpticsPayload,
        base_detected: List[str],
        base_attention: List[str],
    ) -> DatasheetCameraCandidateSchema:
        assert payload.vf_min_mm is not None and payload.vf_max_mm is not None
        det = list(base_detected) + [
            "lens_type", "lens_spec", "min_focal_mm", "max_focal_mm", "default_focal_mm"
        ]
        att = list(base_attention)
        hfov = payload.global_fov[0] if payload.global_fov else None
        vfov = payload.global_fov[1] if payload.global_fov else None
        (det if hfov is not None else att).append("official_hfov_deg")
        if vfov is not None:
            det.append("official_vfov_deg")

        ir_val = payload.global_ir_m if payload.global_ir_m is not None else 40.0
        (det if payload.global_ir_m is not None else att).append("ir_range_m")
        lens_spec_str = f"{format_focal(payload.vf_min_mm)}-{format_focal(payload.vf_max_mm)}"

        return DatasheetCameraCandidateSchema(
            brand=payload.brand,
            model=payload.base_model,
            part_number=payload.base_model,
            category=payload.category,
            megapixels=payload.megapixels,
            resolution_width_px=payload.resolution_width_px,
            resolution_height_px=payload.resolution_height_px,
            sensor_format_label=payload.sensor_label,
            sensor_width_mm=payload.sensor_width_mm,
            sensor_height_mm=payload.sensor_height_mm,
            lens_type=payload.lens_type,
            lens_spec=lens_spec_str,
            min_focal_mm=payload.vf_min_mm,
            max_focal_mm=payload.vf_max_mm,
            default_focal_mm=payload.vf_min_mm,
            official_hfov_deg=hfov,
            official_vfov_deg=vfov,
            ir_range_m=ir_val,
            default_reach_m=ir_val,
            wdr_db=payload.wdr_db,
            ip_rating=payload.ip_rating,
            ik_rating=payload.ik_rating,
            power_spec=payload.power_spec,
            detected_fields=sorted(set(det)),
            attention_fields=sorted(set(att)),
            notes=[f"Lente varifocal detectado ({lens_spec_str} mm). Registro único continuo."],
        )

    def _build_fixed_candidate(
        self,
        payload: ExtractedOpticsPayload,
        f_mm: float,
        multiple: bool,
        base_detected: List[str],
        base_attention: List[str],
    ) -> DatasheetCameraCandidateSchema:
        f_str = format_focal(f_mm)
        f_key, f_key_1 = round(f_mm, 2), round(f_mm, 1)
        det, att = list(base_detected), list(base_attention)

        if payload.discrete_focals_mm:
            det.extend(["lens_type", "lens_spec", "min_focal_mm", "max_focal_mm", "default_focal_mm"])
        else:
            att.extend(["lens_spec", "default_focal_mm"])

        fov_tuple = (
            payload.fov_by_focal.get(f_key)
            or payload.fov_by_focal.get(f_key_1)
            or (payload.global_fov if not multiple else None)
        )
        hfov = fov_tuple[0] if fov_tuple else None
        vfov = fov_tuple[1] if fov_tuple else None
        (det if hfov is not None else att).append("official_hfov_deg")
        if vfov is not None:
            det.append("official_vfov_deg")

        ir_specific = payload.ir_by_focal.get(f_key) or payload.ir_by_focal.get(f_key_1)
        ir_val = (
            ir_specific
            if ir_specific is not None
            else (payload.global_ir_m if payload.global_ir_m is not None else 30.0)
        )
        (det if (ir_specific is not None or payload.global_ir_m is not None) else att).append("ir_range_m")

        variant_model = f"{payload.base_model} ({f_str}mm)" if multiple else payload.base_model
        variant_sku = self.build_variant_sku(payload.base_model, f_mm) if multiple else payload.base_model

        notes = [
            f"Variante lente {f_str} mm"
            + (f" · FOV H:{hfov}° V:{vfov}°" if hfov is not None else "")
            + f" · Alcance {ir_val}m"
        ]
        dori_note = payload.dori_by_focal.get(f_key) or payload.dori_by_focal.get(f_key_1)
        if dori_note:
            notes.append(dori_note)

        return DatasheetCameraCandidateSchema(
            brand=payload.brand,
            model=variant_model,
            part_number=variant_sku,
            category=payload.category,
            megapixels=payload.megapixels,
            resolution_width_px=payload.resolution_width_px,
            resolution_height_px=payload.resolution_height_px,
            sensor_format_label=payload.sensor_label,
            sensor_width_mm=payload.sensor_width_mm,
            sensor_height_mm=payload.sensor_height_mm,
            lens_type=payload.lens_type,
            lens_spec=f_str,
            min_focal_mm=f_mm,
            max_focal_mm=f_mm,
            default_focal_mm=f_mm,
            official_hfov_deg=hfov,
            official_vfov_deg=vfov,
            ir_range_m=ir_val,
            default_reach_m=ir_val,
            wdr_db=payload.wdr_db,
            ip_rating=payload.ip_rating,
            ik_rating=payload.ik_rating,
            power_spec=payload.power_spec,
            detected_fields=sorted(set(det)),
            attention_fields=sorted(set(att)),
            notes=notes,
        )
