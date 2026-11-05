"""
Capa Transversal (Core) - Definición de Excepciones de Dominio y Manejadores HTTP:
Define errores específicos y registra manejadores para que FastAPI devuelva respuestas estructuradas.
"""
from typing import Any, Dict, Optional
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class CctvEngineBaseError(Exception):
    """Excepción base para todos los errores de dominio y aplicación del motor CCTV."""

    def __init__(
        self,
        message: str,
        status_code: int = 400,
        error_code: str = "ENGINE_ERROR",
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.details = details or {}


class CalculoFovError(CctvEngineBaseError):
    """Error durante el cálculo de campo de visión (FOV), ángulos o parámetros ópticos de la cámara."""

    def __init__(
        self,
        message: str,
        camera_id: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        info = dict(details or {})
        if camera_id:
            info["camera_id"] = camera_id
        super().__init__(
            message=message,
            status_code=422,
            error_code="CALCULO_FOV_ERROR",
            details=info,
        )


class DoriCalculationError(CctvEngineBaseError):
    """Error al evaluar las bandas de resolución espacial o umbrales PPM (IEC 62676-4)."""

    def __init__(
        self,
        message: str,
        camera_id: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        info = dict(details or {})
        if camera_id:
            info["camera_id"] = camera_id
        super().__init__(
            message=message,
            status_code=422,
            error_code="DORI_CALCULATION_ERROR",
            details=info,
        )


class VisibilityCalculationError(CctvEngineBaseError):
    """Error al calcular el polígono de visibilidad 2D o resolver intersecciones de raycast."""

    def __init__(
        self,
        message: str,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(
            message=message,
            status_code=422,
            error_code="VISIBILITY_CALCULATION_ERROR",
            details=details,
        )


class PdfProcessingError(CctvEngineBaseError):
    """Error al decodificar, rasterizar o procesar archivos de planos arquitectónicos en formato PDF."""

    def __init__(
        self,
        message: str,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(
            message=message,
            status_code=400,
            error_code="PDF_PROCESSING_ERROR",
            details=details,
        )


class ReportGenerationError(CctvEngineBaseError):
    """Error durante la compilación y renderizado de informes técnicos (PDF o Word)."""

    def __init__(
        self,
        message: str,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(
            message=message,
            status_code=500,
            error_code="REPORT_GENERATION_ERROR",
            details=details,
        )


def register_exception_handlers(app: FastAPI) -> None:
    """Registra los manejadores de excepciones personalizadas en la instancia de FastAPI."""

    @app.exception_handler(CctvEngineBaseError)
    async def cctv_engine_exception_handler(
        _request: Request, exc: CctvEngineBaseError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "status": "error",
                "error_code": exc.error_code,
                "message": exc.message,
                "details": exc.details,
            },
        )

