"""
Patrón Strategy (Concreta): Extractor Especializado para Datasheets Axis Communications.
Calibrado sobre fichas técnicas reales de Axis en español e inglés (ej. AXIS M3057-PLR Mk II):
- Decimales con coma o punto ("1/1,8”", "1,56 mm", "2,8–8,5 mm").
- Secciones "Sensor de imagen / Image sensor", "Objetivo / Lens", "Resolución / Resolution".
- "Campo de visión horizontal / vertical" y "Horizontal / Vertical field of view".
- Alcance IR bajo "OptimizedIR" ("Rango de alcance de 20 m" / "Range of reach 20 m").
- "Forensic WDR: Hasta 120 dB" y clasificaciones "IP66/67", "IK10".
"""
import re
from typing import List, Optional, Tuple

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


class AxisDatasheetParser(DatasheetParserStrategy):
    strategy_name: ParserStrategyLiteral = "axis"
    is_supported_brand: bool = True

    def can_handle(self, text: str, filename: str) -> bool:
        combined = f"{text}\n{filename}"
        return bool(
            re.search(
                r"axis\.com|Axis\s+Communications|ARTPEC-|VAPIX|Forensic\s+WDR|OptimizedIR|\bAXIS\s+[PQMVFCWD][0-9]{3,4}",
                combined,
                re.I,
            )
        )

    def extract(self, text: str, filename: str) -> ExtractedOpticsPayload:
        base_model = self._detect_model(text, filename)
        sensor_label, sw_mm, sh_mm, sensor_found = self._detect_sensor(text)
        mp, res_w, res_h, res_found = self._detect_resolution(text)
        global_fov = self._detect_fov(text)
        category, cat_found = self._detect_category(text, base_model, global_fov)
        is_varifocal, lens_type, vf_min, vf_max, discrete = self._detect_lenses(text, category)
        global_ir = self._detect_ir_reach(text)

        return ExtractedOpticsPayload(
            brand="Axis",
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
            wdr_db=detect_common_wdr(text),
            ip_rating=detect_common_ip_rating(text),
            ik_rating=detect_common_ik_rating(text),
            power_spec=detect_common_power_spec(text),
        )

    @staticmethod
    def _detect_model(text: str, filename: str) -> str:
        m = re.search(
            r"\b(AXIS\s+[A-Z][0-9]{3,4}(?:-[A-Z0-9]+)*(?:\s+Mk\s+[IVX]+)?)\b",
            text,
        )
        if m:
            return m.group(1).strip()
        clean_fn = re.sub(r"_datasheet.*$|\.pdf$", "", filename, flags=re.I).strip()
        return clean_fn if len(clean_fn) >= 4 else "MODELO-SIN-DETECTAR"

    @staticmethod
    def _detect_category(
        text: str,
        model: str,
        global_fov: Optional[Tuple[float, Optional[float]]],
    ) -> Tuple[CameraCategoryLiteral, bool]:
        if global_fov and global_fov[0] >= 170.0:
            return "fisheye", True
        return detect_common_category(text, model)

    @staticmethod
    def _detect_sensor(text: str) -> Tuple[str, float, float, bool]:
        m = re.search(
            r"(?:Sensor\s+de\s+imagen|Image\s+sensor)[\s\S]{0,120}?(1/[0-9]+(?:[.,][0-9]+)?|2/3)\s*[\"”″']",
            text,
            re.I,
        )
        if not m:
            m = re.search(
                r"(1/[0-9]+(?:[.,][0-9]+)?|2/3)\s*[\"”″']\s*(?:progressive\s+scan\s+)?(?:RGB\s+)?CMOS",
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
            r"(?:Resoluci[oó]n|Resolution)\n([\s\S]{0,900}?)(?:Velocidad\s+de\s+fotogramas|Frame\s+rate|Transmisi[oó]n|Video\s+streaming)",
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
            r"(?:Objetivo|Lens)\n([\s\S]{0,450}?)(?:D[ií]a\s+y\s+noche|Day\s+and\s+night|Iluminaci[oó]n\s+m[ií]nima|Minimum\s+illumination)",
            text,
            re.I,
        )
        block = m_sec.group(1) if m_sec else text[:3500]

        if category == "fisheye":
            m_fe = re.search(r"([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*mm", block, re.I)
            val = parse_decimal(m_fe.group(1)) if m_fe else 1.56
            return False, "fisheye", val, val, [val]

        m_vari = re.search(
            r"([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*(?:mm)?\s*[-–~]\s*([0-9]{1,3}(?:[.,][0-9]{1,2})?)\s*mm",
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
        for nm in re.finditer(r"([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*mm", block, re.I):
            val = parse_decimal(nm.group(1))
            if 0.8 <= val <= 200.0 and val not in discrete:
                discrete.append(val)

        return False, "fixed", None, None, discrete

    @staticmethod
    def _detect_fov(text: str) -> Optional[Tuple[float, Optional[float]]]:
        m_h = re.search(
            r"(?:Campo\s+de\s+visi[oó]n\s+horizontal|Horizontal\s+field\s+of\s+view)\s*[:\s]*([0-9]{1,3}(?:[.,][0-9])?)\s*°",
            text,
            re.I,
        )
        m_v = re.search(
            r"(?:Campo\s+de\s+visi[oó]n\s+vertical|Vertical\s+field\s+of\s+view)\s*[:\s]*([0-9]{1,3}(?:[.,][0-9])?)\s*°",
            text,
            re.I,
        )
        if m_h:
            hfov = parse_decimal(m_h.group(1))
            vfov = parse_decimal(m_v.group(1)) if m_v else None
            if 5.0 <= hfov <= 185.0:
                return (hfov, vfov)
        return None

    @staticmethod
    def _detect_ir_reach(text: str) -> Optional[float]:
        for pat in [
            r"Rango\s+de\s+alcance\s+de\s+([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
            r"Range\s+of\s+reach\s+([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
            r"OptimizedIR[\s\S]{0,180}?\b([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
            r"Iluminaci[oó]n\s+con\s+infrarrojos[\s\S]{0,200}?\b([0-9]{1,3})\s*m\b",
        ]:
            m = re.search(pat, text, re.I)
            if m:
                dist = parse_decimal(m.group(1))
                if 5.0 <= dist <= 500.0:
                    return dist
        return None
