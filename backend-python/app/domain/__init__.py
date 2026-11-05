"""
Capa de Dominio del Motor Python de Simulación CCTV.
Agrupa entidades, patrones de construcción (builders) y estrategias de cálculo (strategies).
"""
from app.domain.entities import (
    CameraAnalysisResult,
    CameraOpticalInput,
    DoriBand,
    ObstacleBox,
    WallSegment,
)

__all__ = [
    "CameraAnalysisResult",
    "CameraOpticalInput",
    "DoriBand",
    "ObstacleBox",
    "WallSegment",
]
