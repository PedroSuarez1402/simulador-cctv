"""
Capa de Presentación: Rutas de Diagnóstico y Salud del Sistema.
"""
from fastapi import APIRouter
from app.presentation.controllers.system_controller import SystemController

router = APIRouter()
_system_controller = SystemController()


@router.get("/health")
def health_check() -> dict:
    """Verifica la disponibilidad y capacidades del motor."""
    return _system_controller.health_check()

