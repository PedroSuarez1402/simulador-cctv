"""
Capa de Aplicación: Servicio de Exportación de Informes y Rasterización de PDF.
"""
import base64
from typing import Tuple
from app.domain.builders.report_builder import (
    ProjectReportPayload,
    ReportBuilderFactory,
    ReportDirector,
)
from app.infrastructure.adapters.image_adapter import ImageDocumentAdapter


class ReportApplicationService:
    def generate_report(
        self, report_format: str, payload: ProjectReportPayload
    ) -> Tuple[bytes, str, str]:
        builder = ReportBuilderFactory.create(report_format)
        director = ReportDirector(builder)
        return director.construct_full_engineering_report(payload)

    def convert_pdf_base64_to_png(
        self, pdf_base64: str, page_index: int = 0, scale: float = 2.0
    ) -> Tuple[str, int, int, int]:
        raw = pdf_base64.strip()
        if "," in raw and raw.startswith("data:"):
            raw = raw.split(",", 1)[1]
        pdf_bytes = base64.b64decode(raw)
        return ImageDocumentAdapter.pdf_bytes_to_png_data_url(
            pdf_bytes=pdf_bytes, page_index=page_index, scale=scale
        )
