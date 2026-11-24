"""
Capa de Dominio - Utilidades de Formateo para Informes Técnicos CCTV.
Responsabilidad Única (SRP): Normalizar nombres de cámaras sin duplicar la marca,
formatear distancias focales con hasta 2 decimales significativos, acotar VFOV físico
a <= 180.0° y filtrar notas plantilla por defecto.
"""
import re
import unicodedata
from xml.sax.saxutils import escape as xml_escape


_DEFAULT_TEMPLATE_NOTES = {
    "lienzo limpio sin muros ni camaras predefinidas",
    "lienzo limpio sin muros ni camaras predefinidas.",
}


def _normalize_text(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", (value or "").strip().lower())
    no_accents = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", no_accents).strip().rstrip(".")


def format_camera_display_name(brand: str, model: str) -> str:
    """
    Combina marca y modelo evitando duplicación de marca sin distinguir mayúsculas/minúsculas.
    Ejemplos:
      ("Axis", "AXIS M3057-PLR Mk II") -> "AXIS M3057-PLR Mk II"
      ("Dahua", "DH-IPC-HDBW3649E-S-IL (2.8mm)") -> "Dahua DH-IPC-HDBW3649E-S-IL (2.8mm)"
    """
    clean_brand = (brand or "").strip()
    clean_model = (model or "").strip()

    if not clean_model:
        return clean_brand or "Cámara Genérica"
    if not clean_brand or clean_brand.lower() in ("genérica", "generica"):
        return clean_model

    brand_lower = clean_brand.lower()
    model_lower = clean_model.lower()
    if model_lower == brand_lower:
        return clean_model
    if model_lower.startswith(brand_lower):
        next_char = model_lower[len(brand_lower) : len(brand_lower) + 1]
        if next_char in ("", " ", "-", "_", "/"):
            return clean_model

    return f"{clean_brand} {clean_model}"


def format_focal_length_mm(focal_mm: float) -> str:
    """
    Formatea la distancia focal preservando hasta 2 decimales significativos sin ceros sobrantes.
    Ejemplos: 1.56 -> "1.56 mm", 2.8 -> "2.8 mm", 4.0 -> "4 mm".
    """
    val = round(float(focal_mm), 2)
    formatted = f"{val:.2f}".rstrip("0").rstrip(".")
    return f"{formatted} mm"


def clamp_physical_vfov_deg(vfov_deg: float) -> float:
    """Acota el VFOV físico mostrado al límite hemisférico máximo de 180.0°."""
    return round(max(1.0, min(180.0, float(vfov_deg))), 1)


def should_show_project_notes(notes: str) -> bool:
    """Retorna True solo cuando el ingeniero redactó notas reales distintas a la plantilla por defecto."""
    raw = (notes or "").strip()
    if not raw:
        return False
    return _normalize_text(raw) not in _DEFAULT_TEMPLATE_NOTES


def safe_paragraph_text(text: str) -> str:
    """Escapa caracteres XML especiales para ReportLab Paragraph."""
    return xml_escape(text or "")
