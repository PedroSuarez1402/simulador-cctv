"""
Utilidades compartidas SRP para los extractores de Datasheets PDF:
extracción de texto desde PDF Base64 (pypdfium2 + respaldo pypdf), normalización numérica
y de sensores CMOS a mm, cálculo nominal de megapíxeles y detectores comunes (WDR/IP/IK/PoE).
"""
import base64
from io import BytesIO
import math
import re
from typing import Dict, List, Optional, Tuple

import pypdfium2 as pdfium
from pypdf import PdfReader

from app.presentation.schemas.datasheet_schemas import CameraCategoryLiteral

SENSOR_DIMENSIONS_TABLE: Dict[str, Tuple[float, float]] = {
    '1/3"': (4.80, 3.60),
    '1/2.9"': (5.14, 2.89),
    '1/2.8"': (5.37, 3.04),
    '1/2.7"': (5.37, 3.02),
    '1/2.5"': (5.76, 3.24),
    '1/2"': (6.40, 4.80),
    '1/1.8"': (7.18, 4.04),
    '1/1.2"': (10.67, 6.00),
    '2/3"': (8.80, 6.60),
}


def extract_text_from_pdf_base64(pdf_base64: str) -> Tuple[str, int]:
    """Decodifica un PDF Base64/DataURL y extrae su texto completo con pypdfium2 (respaldo pypdf)."""
    cleaned = pdf_base64.strip()
    if "," in cleaned and cleaned.startswith("data:"):
        cleaned = cleaned.split(",", 1)[1]
    pdf_bytes = base64.b64decode(cleaned)

    pages_text: List[str] = []
    page_count = 0

    try:
        doc = pdfium.PdfDocument(pdf_bytes)
        try:
            page_count = len(doc)
            for idx in range(page_count):
                page = doc[idx]
                textpage = page.get_textpage()
                pages_text.append(textpage.get_text_range())
                textpage.close()
                page.close()
        finally:
            doc.close()
    except Exception:
        pages_text = []

    combined = "\n".join(pages_text).strip()
    if not combined:
        reader = PdfReader(BytesIO(pdf_bytes))
        page_count = len(reader.pages)
        pages_text = [p.extract_text() or "" for p in reader.pages]
        combined = "\n".join(pages_text).strip()

    return combined, max(1, page_count)


def normalize_text(text: str) -> str:
    return text.replace("\r\n", "\n").replace("\r", "\n").replace("\u00a0", " ")


def parse_decimal(raw: str) -> float:
    return float(raw.strip().replace(",", "."))


def format_focal(val: float) -> str:
    if float(val).is_integer():
        return str(int(val))
    return f"{val:.2f}".rstrip("0").rstrip(".")


def normalize_sensor_label(raw_fraction: str) -> str:
    return f'{raw_fraction.strip().replace(",", ".")}"'


def lookup_sensor_dimensions(label: str) -> Tuple[float, float]:
    return SENSOR_DIMENSIONS_TABLE.get(label, (5.37, 3.04))


def compute_nominal_mp(
    width_px: int, height_px: int, explicit_mp: Optional[float] = None
) -> float:
    if explicit_mp is not None and 0.3 <= explicit_mp <= 128.0:
        return explicit_mp
    calc_mp = round((width_px * height_px) / 1_000_000.0, 1)
    for nominal in [1, 2, 3, 4, 5, 6, 8, 12, 16, 20, 32]:
        if abs(calc_mp - nominal) <= 0.35:
            return float(nominal)
    return calc_mp


def detect_common_wdr(text: str) -> Optional[int]:
    m = re.search(
        r"(?:Wide\s+Dynamic\s+Range\s*\(WDR\)|Forensic\s+WDR|True\s+WDR|WDR)\s*[:\n\s]+(?:(?:True\s+WDR|Hasta|Up\s+to)\s+)?([0-9]{2,3})\s*dB",
        text,
        re.I,
    )
    if not m:
        m = re.search(r"\b(1[2345]0)\s*dB\b", text)
    return int(m.group(1)) if m else None


def detect_common_ip_rating(text: str) -> Optional[str]:
    m_dual = re.search(r"\bIP6([5678])/6([6789]K?)\b", text, re.I)
    if m_dual:
        return f"IP6{m_dual.group(2).upper()}"
    matches = [m.group(1).upper() for m in re.finditer(r"\b(IP6[56789]K?)\b", text, re.I)]
    if not matches:
        return None
    if "IP68" in matches:
        return "IP68"
    if "IP67" in matches:
        return "IP67"
    return matches[0]


def detect_common_ik_rating(text: str) -> Optional[str]:
    m = re.search(r"\b(IK0[89]|IK10)\b", text, re.I)
    return m.group(1).upper() if m else None


def detect_common_power_spec(text: str) -> Optional[str]:
    has_12v = bool(re.search(r"12\s*VDC", text, re.I))
    has_24v = bool(re.search(r"24\s*VAC", text, re.I))
    has_poe = bool(re.search(r"\bPoE\+?\b", text, re.I))
    m_ieee = re.search(
        r"(?:IEEE\s*)?(802\.3(?:af|at|bt)(?:/(?:802\.3)?(?:af|at|bt))?)",
        text,
        re.I,
    )
    parts: List[str] = []
    if has_12v:
        parts.append("12 VDC")
    if has_24v:
        parts.append("24 VAC")
    if has_poe:
        parts.append(f"PoE ({m_ieee.group(1)})" if m_ieee else "PoE")
    return " / ".join(parts) if parts else None


def detect_common_resolution(
    text: str, search_scope: Optional[str] = None
) -> Tuple[float, int, int, bool]:
    scope = search_scope if search_scope else text
    max_w, max_h = 0, 0
    for m in re.finditer(
        r"\b([1-9][0-9]{2,3})\s*(?:\([Hh]\))?\s*[×xX*]\s*([1-9][0-9]{2,3})\s*(?:\([Vv]\))?",
        scope,
    ):
        w, h = int(m.group(1)), int(m.group(2))
        if 640 <= w <= 16384 and 480 <= h <= 16384 and w >= h:
            if w * h > max_w * max_h:
                max_w, max_h = w, h

    mp_explicit: Optional[float] = None
    m_mp = re.search(
        r"(?:Outputs\s+max\.?\s*|Max\.?\s+Resolution\s*|de\s+|\b)([0-9]{1,2}(?:[.,][0-9])?)\s*-?\s*MP\b",
        text[:2500],
        re.I,
    )
    if m_mp:
        cand_mp = parse_decimal(m_mp.group(1))
        if 0.5 <= cand_mp <= 64.0:
            mp_explicit = cand_mp

    if max_w > 0 and max_h > 0:
        return compute_nominal_mp(max_w, max_h, mp_explicit), max_w, max_h, True

    if mp_explicit is not None:
        w = int(round(math.sqrt(mp_explicit * 1_000_000 * (16 / 9))))
        h = int(round(w * (9 / 16)))
        return mp_explicit, w, h, True

    return 4.0, 2688, 1520, False


def detect_common_category(
    text: str, model: str
) -> Tuple[CameraCategoryLiteral, bool]:
    head = text[:2000]
    if re.search(
        r"\bfisheye\b|360°\s*panoramic|lente\s+esf[eé]rica|vista\s+completa\s+de\s+(?:180°\s*o\s*)?360°",
        head,
        re.I,
    ):
        return "fisheye", True
    if re.search(r"multi-?sensor|panoramic\s+multi", head, re.I):
        return "multisensor", True
    if re.search(r"\bPTZ\b|Speed\s+Dome|\bDS-2DE|\bDH-SD", f"{head} {model}", re.I):
        return "ptz", True
    if re.search(r"\bTurret\b|\bEyeball\b|\bIPC-HDW|\bDS-2CD23", f"{head} {model}", re.I):
        return "turret", True
    if re.search(r"\bBullet\b|\bIPC-HFW|\bDS-2CD2[06T]", f"{head} {model}", re.I):
        return "bullet", True
    if re.search(r"\bDome\b|\bDomo\b|\bminidomo\b|\bIPC-HDBW|\bDS-2CD2[17]", f"{head} {model}", re.I):
        return "dome", True
    if re.search(r"\bBox\s+Camera\b", head, re.I):
        return "box", True
    return "dome", False
