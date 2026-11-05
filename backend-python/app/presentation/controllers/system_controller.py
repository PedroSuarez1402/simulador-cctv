"""
Capa de Presentación: Controlador del Sistema y Diagnóstico de Salud.
Gestiona el estado operativo y las capacidades soportadas por el motor de simulación.
"""
from typing import Dict, Any


class SystemController:
    """Controlador para comprobación de estado y diagnóstico del motor."""

    def health_check(self) -> Dict[str, Any]:
        """Retorna el estado de disponibilidad y las capacidades del motor de CCTV."""
        return {
            "status": "ok",
            "service": "simulador-cctv-python-engine",
            "capabilities": [
                "iec62676-dori",
                "2d-raycast-occlusion",
                "pdf-raster",
                "pdf-export",
                "docx-export",
            ],
        }

