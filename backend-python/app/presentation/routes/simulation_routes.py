"""
Capa de Presentación: Rutas de Simulación Óptica y Oclusión 2D.
"""
from fastapi import APIRouter, HTTPException
from app.presentation.controllers.simulation_controller import SimulationController
from app.presentation.schemas.datasheet_schemas import (
    ParseDatasheetRequest,
    ParseDatasheetResponse,
)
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


@router.post("/optics/parse-datasheet", response_model=ParseDatasheetResponse)
def parse_camera_datasheet(req: ParseDatasheetRequest) -> ParseDatasheetResponse:
    """Extrae especificaciones ópticas y variantes de lente desde un Datasheet PDF (Dahua, Hikvision, etc.)."""
    try:
        return _simulation_controller.parse_datasheet(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


