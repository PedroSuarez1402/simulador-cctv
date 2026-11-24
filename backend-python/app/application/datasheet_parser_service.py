"""
Capa de Aplicación: Orquestador del Extractor Inteligente de Datasheets PDF.
Responsabilidad Única (SRP): Extraer el texto crudo de un PDF, seleccionar la estrategia
Strategy correspondiente al fabricante detectado (Dahua, Hikvision, Axis o respaldo Genérico)
y delegar el parseo devolviendo candidatos normalizados junto con metadatos `is_supported_brand`
y `parser_strategy`.
"""
from typing import List, Optional, Tuple

from app.application.datasheet_parsers import (
    AxisDatasheetParser,
    DahuaDatasheetParser,
    DatasheetParserStrategy,
    GenericDatasheetParser,
    HanwhaDatasheetParser,
    HikvisionDatasheetParser,
    extract_text_from_pdf_base64,
    normalize_text,
)
from app.presentation.schemas.datasheet_schemas import ParseDatasheetResponse


class DatasheetParserService:
    """Orquestador ligero que despacha el análisis al Strategy del fabricante CCTV."""

    def __init__(self, strategies: Optional[List[DatasheetParserStrategy]] = None) -> None:
        self._strategies: List[DatasheetParserStrategy] = strategies or [
            DahuaDatasheetParser(),
            HikvisionDatasheetParser(),
            AxisDatasheetParser(),
            HanwhaDatasheetParser(),
        ]
        self._fallback_strategy: DatasheetParserStrategy = GenericDatasheetParser()

    @staticmethod
    def extract_text_from_pdf_base64(pdf_base64: str) -> Tuple[str, int]:
        return extract_text_from_pdf_base64(pdf_base64)

    def select_strategy(self, text: str, filename: str) -> DatasheetParserStrategy:
        for strategy in self._strategies:
            if strategy.can_handle(text, filename):
                return strategy
        return self._fallback_strategy

    def parse_pdf_or_text(
        self,
        pdf_base64: Optional[str] = None,
        raw_text: Optional[str] = None,
        filename: Optional[str] = None,
    ) -> ParseDatasheetResponse:
        page_count = 1
        extracted_text = (raw_text or "").strip()

        if not extracted_text and pdf_base64:
            extracted_text, page_count = self.extract_text_from_pdf_base64(pdf_base64)

        if not extracted_text:
            raise ValueError(
                "No se pudo extraer texto del documento PDF proporcionado."
            )

        return self.parse_datasheet_text(
            text=extracted_text,
            page_count=page_count,
            filename=filename or "datasheet.pdf",
        )

    def parse_datasheet_text(
        self, text: str, page_count: int = 1, filename: str = "datasheet.pdf"
    ) -> ParseDatasheetResponse:
        norm_text = normalize_text(text)
        strategy = self.select_strategy(norm_text, filename)
        return strategy.parse(text=norm_text, page_count=page_count, filename=filename)
