"""
Patrón Strategy (Concreta): Extractor Especializado para Datasheets Hanwha Vision (Wisenet).
Calibrado sobre fichas técnicas reales de Hanwha Vision en español e inglés (ej. ANO-L6012R):
- Modelos de las series A/Q/X/P/T/L (ej. ANO-L6012R, QNO-8080R, XNV-6081Z, PNM-9084QZ).
- Sensor bajo "Dispositivo de imagen Tamaño" / "Imaging Device".
- Lente fijo o varifocal bajo "Longitud focal (mm)" / "Focal Length (Zoom Ratio)".
- FOV bajo "Campo de visión angular" / "Angular Field of View" (Horizontal / Vertical) o Key Features.
- Alcance IR bajo "Longitud visible de luz IR" / "IR viewable length" / "WiseIR".
- WDR bajo "Rango Dinámico Amplio (dB)" / "Wide Dynamic Range" / "WDR (120dB)".
- Tabla DORI oficial (Detectar / Observar / Reconocer / Identificar o Detect / Observe / Recognize / Identify).
"""
import re
from typing import Dict, List, Optional, Tuple

from app.presentation.schemas.datasheet_schemas import (
    CameraCategoryLiteral,
    CameraLensTypeLiteral,
    ParserStrategyLiteral,
)
from .base_parser import (
    DatasheetParserStrategy,
    ExtractedOpticsPayload,
    detect_common_category,
    detect_common_ik_rating,
    detect_common_ip_rating,
    detect_common_power_spec,
    detect_common_resolution,
    detect_common_wdr,
    lookup_sensor_dimensions,
    normalize_sensor_label,
    parse_decimal,
)

HANWHA_SERIES_CATEGORY_MAP: Dict[str, CameraCategoryLiteral] = {
    "O": "bullet",
    "D": "dome",
    "V": "dome",
    "E": "turret",
    "P": "ptz",
    "F": "fisheye",
    "M": "multisensor",
    "B": "box",
}


class HanwhaDatasheetParser(DatasheetParserStrategy):
    strategy_name: ParserStrategyLiteral = "hanwha"
    is_supported_brand: bool = True

    def can_handle(self, text: str, filename: str) -> bool:
        combined = f"{text}\n{filename}"
        return bool(
            re.search(
                r"hanwhavision\.com|Hanwha\s+Vision|Hanwha\s+Techwin|\bWisenet\b|WiseStream|SUNAPI|\b[AQLXPTS][NCDFVBP][ODVBEFPML]-[A-Z0-9]{4,10}\b",
                combined,
                re.I,
            )
        )

    def extract(self, text: str, filename: str) -> ExtractedOpticsPayload:
        base_model = self._detect_model(text, filename)
        category, cat_found = self._detect_category(text, base_model)
        sensor_label, sw_mm, sh_mm, sensor_found = self._detect_sensor(text)
        mp, res_w, res_h, res_found = self._detect_resolution(text)

        is_varifocal, lens_type, vf_min, vf_max, discrete = self._detect_lenses(text, category)
        global_fov = self._detect_fov(text)
        global_ir = self._detect_ir_reach(text)
        dori_summary = self._detect_dori(text)

        dori_by_focal: Dict[float, str] = {}
        if dori_summary and discrete:
            dori_by_focal[round(discrete[0], 2)] = dori_summary

        return ExtractedOpticsPayload(
            brand="Hanwha Vision",
            base_model=base_model,
            category=category,
            category_found=cat_found,
            sensor_label=sensor_label,
            sensor_width_mm=sw_mm,
            sensor_height_mm=sh_mm,
            sensor_found=sensor_found,
            megapixels=mp,
            resolution_width_px=res_w,
            resolution_height_px=res_h,
            resolution_found=res_found,
            is_varifocal=is_varifocal,
            lens_type=lens_type,
            vf_min_mm=vf_min,
            vf_max_mm=vf_max,
            discrete_focals_mm=discrete,
            fov_by_focal={},
            global_fov=global_fov,
            ir_by_focal={},
            global_ir_m=global_ir,
            dori_by_focal=dori_by_focal,
            wdr_db=self._detect_wdr(text),
            ip_rating=detect_common_ip_rating(text),
            ik_rating=detect_common_ik_rating(text),
            power_spec=detect_common_power_spec(text),
        )

    @staticmethod
    def _detect_model(text: str, filename: str) -> str:
        # Priorizar encabezado (primeros 1500 caracteres) para no capturar accesorios SBO/SBV de páginas finales
        pattern = r"\b([AQLXPTS][NCDFVBP][ODVBEFPML]-[A-Z0-9]{4,12}(?:-[A-Z0-9]{1,6})?)\b"
        m = re.search(pattern, text[:1500]) or re.search(pattern, text)
        if m:
            return m.group(1).strip()
        clean_fn = re.sub(r"_datasheet.*$|\.pdf$", "", filename, flags=re.I).strip()
        return clean_fn if len(clean_fn) >= 4 else "MODELO-SIN-DETECTAR"

    @staticmethod
    def _detect_category(
        text: str, model: str
    ) -> Tuple[CameraCategoryLiteral, bool]:
        cat, found = detect_common_category(text, model)
        if found:
            return cat, True
        m_code = re.match(r"^[AQLXPTS][NCDFVBP]([ODVBEFPML])-", model, re.I)
        if m_code:
            mapped = HANWHA_SERIES_CATEGORY_MAP.get(m_code.group(1).upper())
            if mapped:
                return mapped, True
        return "dome", False

    @staticmethod
    def _detect_sensor(text: str) -> Tuple[str, float, float, bool]:
        m = re.search(
            r"(?:Dispositivo\s+de\s+imagen(?:\s+Tama[ñn]o)?|Imaging\s+Device(?:\s+Size)?)\s*[:\s]+(1/[0-9]+(?:[.,][0-9]+)?|2/3)\s*[\"”″']",
            text,
            re.I,
        )
        if not m:
            m = re.search(
                r"(1/[0-9]+(?:[.,][0-9]+)?|2/3)\s*[\"”″']\s*(?:Progressive\s+Scan\s+)?CMOS",
                text,
                re.I,
            )
        if m:
            label = normalize_sensor_label(m.group(1))
            sw, sh = lookup_sensor_dimensions(label)
            return label, sw, sh, True
        return '1/2.8"', 5.37, 3.04, False

    @staticmethod
    def _detect_resolution(text: str) -> Tuple[float, int, int, bool]:
        m_sec = re.search(
            r"(?:Resoluci[oó]n|Resolution)\s*[:\s]+([^\n]*[1-9][0-9]{2,3}\s*[×xX]\s*[1-9][0-9]{2,3}[^\n]*)",
            text,
            re.I,
        )
        scope = m_sec.group(1) if m_sec else text
        return detect_common_resolution(text, search_scope=scope)

    @staticmethod
    def _detect_lenses(
        text: str, category: CameraCategoryLiteral
    ) -> Tuple[bool, CameraLensTypeLiteral, Optional[float], Optional[float], List[float]]:
        m_sec = re.search(
            r"(?:Objetivo|Lens)\n([\s\S]{0,600}?)(?:Desplazamiento|Pan\s*/\s*Tilt|Operativo|Operational)",
            text,
            re.I,
        )
        block = m_sec.group(1) if m_sec else text[:3000]

        if category == "fisheye":
            m_fe = re.search(
                r"(?:Longitud\s+focal\s*\(mm\)|Focal\s+Length(?:\s*\([^)]+\))?)\s*[:\s]+([0-9]+(?:[.,][0-9]+)?)",
                block,
                re.I,
            )
            val = parse_decimal(m_fe.group(1)) if m_fe else 1.6
            return False, "fisheye", val, val, [val]

        # 1. Rango varifocal Hanwha (ej. "Longitud focal (mm) 2.8~12" o "3.2~10mm(3.1x) motorized varifocal")
        m_vari = re.search(
            r"(?:Longitud\s+focal\s*(?:\(mm\))?|Focal\s+Length\s*(?:\([^)]+\))?)\s*[:\s]+([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*(?:mm)?\s*(?:[~–-]|to)\s*([0-9]{1,3}(?:[.,][0-9]{1,2})?)\s*(?:mm)?",
            block,
            re.I,
        )
        if m_vari:
            f1, f2 = parse_decimal(m_vari.group(1)), parse_decimal(m_vari.group(2))
            lo, hi = min(f1, f2), max(f1, f2)
            if hi > lo:
                is_manual = bool(re.search(r"manual\s+vari-?focal|enfoque\s+manual", block, re.I))
                return True, ("varifocal_manual" if is_manual else "motorized_zoom"), lo, hi, []

        discrete: List[float] = []

        # 2. Lente fijo en tabla Hanwha: "Longitud focal (mm) 2.8" o "Focal Length (Zoom Ratio) 2.8mm fixed focal"
        m_focal = re.search(
            r"(?:Longitud\s+focal\s*(?:\(mm\))?|Focal\s+Length\s*(?:\([^)]+\))?)\s*[:\s]+([^\n]+)",
            block,
            re.I,
        )
        if m_focal:
            line = m_focal.group(1)
            for nm in re.finditer(r"\b([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*(?:mm)?\b", line, re.I):
                val = parse_decimal(nm.group(1))
                if 0.8 <= val <= 200.0 and val not in discrete:
                    discrete.append(val)

        # 3. Respaldo en Key Features de página 1 (ej. "2.8mm lens w/ 113.7° HFoV")
        if not discrete:
            m_kf = re.search(r"\b([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*mm\s+lens\b", text[:1800], re.I)
            if m_kf:
                val = parse_decimal(m_kf.group(1))
                if 0.8 <= val <= 200.0:
                    discrete.append(val)

        return False, "fixed", None, None, discrete

    @staticmethod
    def _detect_fov(text: str) -> Optional[Tuple[float, Optional[float]]]:
        # 1. Tabla oficial Hanwha (español o inglés): "Campo de visión angular Horizontal 114°\nVertical 62°"
        m_sec = re.search(
            r"(?:Campo\s+de\s+visi[oó]n\s+angular|Angular\s+Field\s+of\s+View)([\s\S]{0,260})",
            text,
            re.I,
        )
        if m_sec:
            chunk = m_sec.group(1)
            m_h = re.search(
                r"(?:Horizontal|\bH)\s*[:\s]*(?:(?:Wide|Gran\s+angular)\s*[:\s]*)?([0-9]{1,3}(?:[.,][0-9])?)\s*°",
                chunk,
                re.I,
            )
            m_v = re.search(
                r"(?:Vertical|\bV)\s*[:\s]*(?:(?:Wide|Gran\s+angular)\s*[:\s]*)?([0-9]{1,3}(?:[.,][0-9])?)\s*°",
                chunk,
                re.I,
            )
            if m_h:
                hfov = parse_decimal(m_h.group(1))
                vfov = parse_decimal(m_v.group(1)) if m_v else None
                if 5.0 <= hfov <= 185.0:
                    return (hfov, vfov)

        # 2. Respaldo en Key Features ("2.8mm lens w/ 113.7° HFoV")
        m_kf = re.search(r"([0-9]{1,3}(?:[.,][0-9])?)\s*°\s*HFoV\b", text[:1800], re.I)
        if m_kf:
            hfov = parse_decimal(m_kf.group(1))
            if 5.0 <= hfov <= 185.0:
                return (hfov, None)

        return None

    @staticmethod
    def _detect_ir_reach(text: str) -> Optional[float]:
        for pat in [
            r"Longitud\s+visible\s+de\s+luz\s+IR\s*[:\s]*([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
            r"IR\s+viewable\s+length\s*[:\s]*(?:Up\s+to\s+)?([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
            r"WiseIR\s*[:\s]*(?:Up\s+to\s+)?([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
        ]:
            m = re.search(pat, text, re.I)
            if m:
                dist = parse_decimal(m.group(1))
                if 5.0 <= dist <= 500.0:
                    return dist
        return None

    @staticmethod
    def _detect_wdr(text: str) -> Optional[int]:
        for pat in [
            r"Rango\s+Din[aá]mico\s+Amplio\s*\(dB\)\s*[:\s]+([0-9]{2,3})\b",
            r"Wide\s+Dynamic\s+Range\s*(?:\(dB\))?\s*[:\s]+([0-9]{2,3})\s*(?:dB)?\b",
            r"WDR\s*\(\s*([0-9]{2,3})\s*dB\s*\)",
        ]:
            m = re.search(pat, text, re.I)
            if m:
                val = int(m.group(1))
                if 60 <= val <= 160:
                    return val
        return detect_common_wdr(text)

    @staticmethod
    def _detect_dori(text: str) -> Optional[str]:
        m_d = re.search(r"(?:Detectar|Detect)\s*\([^)]+\)[\s\S]{0,60}?([0-9]+(?:[.,][0-9]+)?)\s*m", text, re.I)
        m_o = re.search(r"(?:Observar|Observe)\s*\([^)]+\)[\s\S]{0,60}?([0-9]+(?:[.,][0-9]+)?)\s*m", text, re.I)
        m_r = re.search(r"(?:Reconocer|Recognize)\s*\([^)]+\)[\s\S]{0,60}?([0-9]+(?:[.,][0-9]+)?)\s*m", text, re.I)
        m_i = re.search(r"(?:Identificar|Identify)\s*\([^)]+\)[\s\S]{0,60}?([0-9]+(?:[.,][0-9]+)?)\s*m", text, re.I)
        if m_d and m_o and m_r and m_i:
            return (
                f"DORI Hanwha: D:{m_d.group(1)}m · O:{m_o.group(1)}m · "
                f"R:{m_r.group(1)}m · I:{m_i.group(1)}m"
            )
        return None
