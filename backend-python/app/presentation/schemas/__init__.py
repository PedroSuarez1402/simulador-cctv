"""
Capa de Presentación: Paquete de Esquemas Pydantic.
Re-exporta todos los contratos de validación de simulación y reportes para facilitar su importación.
"""
from app.presentation.schemas.simulation_schemas import (
    CameraAnalysisSchema,
    CameraInputSchema,
    DoriBandSchema,
    ObstacleInputSchema,
    SceneAnalyzeRequest,
    SceneAnalyzeResponse,
    WallInputSchema,
)
from app.presentation.schemas.report_schemas import (
    PdfToPngRequest,
    PdfToPngResponse,
    ReportCameraSchema,
    ReportExportRequest,
)

__all__ = [
    "CameraAnalysisSchema",
    "CameraInputSchema",
    "DoriBandSchema",
    "ObstacleInputSchema",
    "SceneAnalyzeRequest",
    "SceneAnalyzeResponse",
    "WallInputSchema",
    "PdfToPngRequest",
    "PdfToPngResponse",
    "ReportCameraSchema",
    "ReportExportRequest",
]

