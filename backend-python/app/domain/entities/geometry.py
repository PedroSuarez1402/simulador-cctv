"""
Capa de Dominio - Entidades Geométricas y Elementos de Escena:
Define muros, particiones y obstáculos volumétricos 3D que interactúan con el campo de visión.
"""
from dataclasses import dataclass
from typing import Any, Dict, Optional


@dataclass(frozen=True)
class WallSegment:
    """Elemento arquitectónico lineal o volumétrico (opaco o vidrio transparente)."""
    id: str
    x1_m: float
    y1_m: float
    x2_m: float
    y2_m: float
    height_m: float
    wall_type: str = "muro"  # "muro" (opaco) | "vidrio" (transparente)
    thickness_m: float = 0.2
    shape_type: str = "line"  # "line" | "rect" | "cyl" | "poly"
    geometry: Optional[Dict[str, Any]] = None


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

