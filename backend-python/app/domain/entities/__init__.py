"""
Capa de Dominio: Paquete de Entidades de la Simulación CCTV.
Re-exporta las entidades de cámara, parámetros ópticos y geometría de escena.
"""
from app.domain.entities.camera import (
    CameraAnalysisResult,
    CameraOpticalInput,
    DoriBand,
)
from app.domain.entities.geometry import (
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

