"""
Capa Transversal (Core):
Centraliza utilidades globales, configuración de entorno y jerarquía de excepciones del sistema.
"""
from app.core.config import Settings, settings
from app.core.exceptions import (
    CalculoFovError,
    CctvEngineBaseError,
    DoriCalculationError,
    PdfProcessingError,
    ReportGenerationError,
    VisibilityCalculationError,
    register_exception_handlers,
)

__all__ = [
    "Settings",
    "settings",
    "CctvEngineBaseError",
    "CalculoFovError",
    "DoriCalculationError",
    "VisibilityCalculationError",
    "PdfProcessingError",
    "ReportGenerationError",
    "register_exception_handlers",
]

