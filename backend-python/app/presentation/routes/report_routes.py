"""
Capa de Presentación: Rutas de Rasterización de Planos y Exportación de Informes.
"""
from fastapi import APIRouter
from fastapi.responses import Response

from app.presentation.controllers.report_controller import ReportController
from app.presentation.schemas.report_schemas import (
    PdfToPngRequest,
    PdfToPngResponse,
    ReportExportRequest,
)

router = APIRouter()
_report_controller = ReportController()


@router.post("/floorplan/pdf-to-png", response_model=PdfToPngResponse)
def convert_pdf_floorplan(req: PdfToPngRequest) -> PdfToPngResponse:
    """Convierte una página de un archivo PDF a imagen PNG para uso como plano en el simulador."""
    return _report_controller.convert_pdf_floorplan(req)


@router.post("/reports/export")
def export_engineering_report(req: ReportExportRequest) -> Response:
    """Genera y descarga el informe técnico del proyecto en PDF o Word (.docx)."""
    return _report_controller.export_report(req)

