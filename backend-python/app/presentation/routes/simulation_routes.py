"""
Capa de Presentación: Rutas de Simulación Óptica y Oclusión 2D.
"""
from fastapi import APIRouter
from app.presentation.controllers.simulation_controller import SimulationController
from app.presentation.schemas.simulation_schemas import (
    SceneAnalyzeRequest,
    SceneAnalyzeResponse,
)

router = APIRouter()
_simulation_controller = SimulationController()


@router.post("/optics/analyze", response_model=SceneAnalyzeResponse)
def analyze_optics_and_visibility(req: SceneAnalyzeRequest) -> SceneAnalyzeResponse:
    """Calcula la cobertura DORI (IEC 62676-4) y el polígono de visibilidad con oclusión de obstáculos y muros."""
    return _simulation_controller.analyze_optics(req)

