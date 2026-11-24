"""
Paquete Strategy de Extractores de Datasheets PDF por Fabricante CCTV.
Exporta la interfaz abstracta y las estrategias concretas (Dahua, Hikvision, Axis y Genérico).
"""
from .axis_parser import AxisDatasheetParser
from .base_parser import (
    SENSOR_DIMENSIONS_TABLE,
    DatasheetParserStrategy,
    ExtractedOpticsPayload,
    extract_text_from_pdf_base64,
    normalize_text,
)
from .dahua_parser import DahuaDatasheetParser
from .generic_parser import GenericDatasheetParser
from .hanwha_parser import HanwhaDatasheetParser
from .hikvision_parser import HikvisionDatasheetParser

__all__ = [
    "SENSOR_DIMENSIONS_TABLE",
    "DatasheetParserStrategy",
    "ExtractedOpticsPayload",
    "DahuaDatasheetParser",
    "HikvisionDatasheetParser",
    "AxisDatasheetParser",
    "HanwhaDatasheetParser",
    "GenericDatasheetParser",
    "extract_text_from_pdf_base64",
    "normalize_text",
]
