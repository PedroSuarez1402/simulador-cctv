"""
Capa Transversal (Core) - Configuración Segura del Sistema:
Centraliza la carga y tipado de variables de entorno mediante Pydantic Settings.
"""
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración centralizada de variables de entorno para FastAPI."""

    APP_NAME: str = "Simulador CCTV — Optical & Report Engine"
    APP_VERSION: str = "1.0.0"
    APP_DESCRIPTION: str = (
        "Motor de cálculo óptico DORI (IEC 62676-4), oclusión 2D y generación de informes PDF/DOCX."
    )
    HOST: str = "127.0.0.1"
    PORT: int = 8001
    DEBUG: bool = False
    CORS_ORIGINS: List[str] = ["*"]
    DEFAULT_SCALE_PX_PER_METER: float = 20.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )


settings = Settings()

