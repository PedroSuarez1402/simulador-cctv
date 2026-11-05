"""
Capa de Presentación: Controlador de Informes y Rasterización de Planos.
Gestiona la conversión de planos arquitectónicos PDF a PNG y la exportación de reportes técnicos (PDF y Word).
"""
import re
from typing import Optional
from fastapi.responses import Response

from app.application.report_service import ReportApplicationService
from app.core.exceptions import PdfProcessingError, ReportGenerationError
from app.domain.builders.report_builder import ProjectReportPayload, ReportCameraEntry
from app.presentation.schemas.report_schemas import (
    PdfToPngRequest,
    PdfToPngResponse,
    ReportExportRequest,
)


class ReportController:
    """Controlador que expone endpoints para renderizar planos y generar documentos descargables."""

    def __init__(self, report_service: Optional[ReportApplicationService] = None) -> None:
        self._report_service = report_service or ReportApplicationService()

    def convert_pdf_floorplan(self, req: PdfToPngRequest) -> PdfToPngResponse:
        """Convierte una página de un archivo PDF codificado en base64 a imagen PNG data URL."""
        try:
            data_url, w, h, pages = self._report_service.convert_pdf_base64_to_png(
                pdf_base64=req.pdf_base64, page_index=req.page_index, scale=req.scale
            )
            return PdfToPngResponse(data_url=data_url, width=w, height=h, page_count=pages)
        except Exception as exc:
            raise PdfProcessingError(
                f"Error procesando plano PDF: {exc}",
                details={"page_index": req.page_index, "scale": req.scale},
            ) from exc

    def export_report(self, req: ReportExportRequest) -> Response:
        """Genera el informe técnico de ingeniería en formato PDF o Word (.docx) descargable."""
        payload = ProjectReportPayload(
            project_name=req.project_name,
            author=req.author,
            organization=req.organization,
            notes=req.notes,
            scale_px_per_meter=req.scale_px_per_meter,
            total_walls=req.total_walls,
            total_obstacles=req.total_obstacles,
            plan_2d_data_url=req.plan_2d_data_url,
            cameras=[
                ReportCameraEntry(
                    id=c.id,
                    name=c.name,
                    brand=c.brand,
                    model=c.model,
                    x_m=c.x_m,
                    y_m=c.y_m,
                    mount_height_m=c.mount_height_m,
                    tilt_deg=c.tilt_deg,
                    pan_deg=c.pan_deg,
                    focal_length_mm=c.focal_length_mm,
                    sensor_width_mm=c.sensor_width_mm,
                    sensor_height_mm=c.sensor_height_mm,
                    megapixels=c.megapixels,
                    hfov_deg=c.hfov_deg,
                    vfov_deg=c.vfov_deg,
                    dead_zone_m=c.dead_zone_m,
                    identification_m=c.identification_m,
                    recognition_m=c.recognition_m,
                    observation_m=c.observation_m,
                    detection_m=c.detection_m,
                    occluded_pct=c.occluded_pct,
                    pov_snapshot_data_url=c.pov_snapshot_data_url,
                )
                for c in req.cameras
            ],
        )
        try:
            file_bytes, mime_type, ext = self._report_service.generate_report(req.format, payload)
        except ValueError as exc:
            raise ReportGenerationError(
                str(exc),
                details={"format": req.format, "project_name": req.project_name},
            ) from exc

        safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", req.project_name.strip()) or "reporte_cctv"
        filename = f"{safe_slug}.{ext}"
        return Response(
            content=file_bytes,
            media_type=mime_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

