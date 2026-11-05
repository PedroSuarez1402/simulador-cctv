"""
Capa de Dominio - Entidades Geométricas y Elementos de Escena:
Define muros, particiones y obstáculos volumétricos 3D que interactúan con el campo de visión.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class WallSegment:
    """Segmento lineal de muro o tabique (opaco o vidrio transparente)."""
    id: str
    x1_m: float
    y1_m: float
    x2_m: float
    y2_m: float
    height_m: float
    wall_type: str = "muro"  # "muro" (opaco) | "vidrio" (transparente)


@dataclass(frozen=True)
class ObstacleBox:
    """Caja delimitadora de obstáculo 3D (racks, columnas, personas, etc.)."""
    id: str
    x_m: float
    y_m: float
    width_m: float
    depth_m: float
    height_m: float
    rotation_deg: float
    blocks_vision: bool = True

