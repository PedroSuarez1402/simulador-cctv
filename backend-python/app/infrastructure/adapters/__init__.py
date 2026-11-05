"""
Capa de Infraestructura: Adaptadores Externos.
Agrupa los adaptadores encargados de la interacción con librerías y formatos binarios externos (imágenes, PDFs, etc.).
"""
from app.infrastructure.adapters.image_adapter import ImageDocumentAdapter

__all__ = ["ImageDocumentAdapter"]

