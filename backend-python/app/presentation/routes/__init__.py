"""
Capa de Presentación: Enrutador Principal del Motor Python (FastAPI).
Agrupa los routers modulares de sistema, simulación y reportes bajo el prefijo /api/v1.
"""
from fastapi import APIRouter

from app.presentation.routes.system_routes import (
    health_check,
    router as system_router,
)
from app.presentation.routes.simulation_routes import (
    analyze_optics_and_visibility,
    router as simulation_router,
)
from app.presentation.routes.report_routes import (
    convert_pdf_floorplan,
    export_engineering_report,
    router as report_router,
)

router = APIRouter(prefix="/api/v1", tags=["cctv-engine"])
router.include_router(system_router)
router.include_router(simulation_router)
router.include_router(report_router)

__all__ = [
    "router",
    "health_check",
    "analyze_optics_and_visibility",
    "convert_pdf_floorplan",
    "export_engineering_report",
]

