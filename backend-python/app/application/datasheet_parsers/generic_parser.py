"""
Patrón Strategy (Fallback Concreta): Extractor Genérico para Fabricantes No Soportados Oficialmente.
Se activa cuando el datasheet no corresponde a Dahua, Hikvision ni Axis (ej. Uniview, Bosch,
Hanwha/Wisenet, Avigilon, Honeywell, Pelco, etc.). Rescata el máximo de campos posibles con
reglas generales y marca `is_supported_brand = False` para advertencia no bloqueante en UI.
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


class GenericDatasheetParser(DatasheetParserStrategy):
    strategy_name: ParserStrategyLiteral = "generic"
    is_supported_brand: bool = False

    def can_handle(self, text: str, filename: str) -> bool:
        return True

    def extract(self, text: str, filename: str) -> ExtractedOpticsPayload:
        brand = self._detect_brand(text, filename)
        base_model = self._detect_model(text, filename)
        category, cat_found = detect_common_category(text, base_model)
        sensor_label, sw_mm, sh_mm, sensor_found = self._detect_sensor(text)
        mp, res_w, res_h, res_found = detect_common_resolution(text)
        is_varifocal, lens_type, vf_min, vf_max, discrete = self._detect_lenses(text, category)
        fov_by_focal, global_fov = self._detect_fov(text)
        global_ir = self._detect_ir(text)

        return ExtractedOpticsPayload(
            brand=brand,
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
            fov_by_focal=fov_by_focal,
            global_fov=global_fov,
            global_ir_m=global_ir,
            wdr_db=detect_common_wdr(text),
            ip_rating=detect_common_ip_rating(text),
            ik_rating=detect_common_ik_rating(text),
            power_spec=detect_common_power_spec(text),
        )

    @staticmethod
    def _detect_brand(text: str, filename: str) -> str:
        combined = f"{text}\n{filename}"
        known_other = [
            (r"uniview|UNV\b", "Uniview"),
            (r"boschsecurity|\bBosch\b|FLEXIDOME|DINION|AUTODOME", "Bosch"),
            (r"hanwhavision|Hanwha|Wisenet", "Hanwha"),
            (r"avigilon", "Avigilon"),
            (r"honeywell", "Honeywell"),
            (r"pelco", "Pelco"),
            (r"vivotek", "Vivotek"),
            (r"mobotix", "Mobotix"),
        ]
        for pat, name in known_other:
            if re.search(pat, combined, re.I):
                return name
        return "Genérica"

    @staticmethod
    def _detect_model(text: str, filename: str) -> str:
        # Buscar patrón SKU alfanumérico típico en las primeras líneas (ej. IPC2124LE-ADF28KM-G, NDE-8502-R)
        head = text[:800]
        m = re.search(r"\b([A-Z]{2,6}[0-9]{2,5}[A-Z0-9]*(?:-[A-Z0-9]{1,10})+)\b", head)
        if m:
            return m.group(1).strip()
        clean_fn = re.sub(r"_datasheet.*$|\.pdf$", "", filename, flags=re.I).strip()
        if len(clean_fn) >= 4 and clean_fn.lower() != "datasheet":
            return clean_fn
        return "MODELO-SIN-DETECTAR"

    @staticmethod
    def _detect_sensor(text: str) -> Tuple[str, float, float, bool]:
        m = re.search(r"(1/[0-9]+(?:[.,][0-9]+)?|2/3)\s*[\"”″']", text, re.I)
        if m:
            label = normalize_sensor_label(m.group(1))
            sw, sh = lookup_sensor_dimensions(label)
            return label, sw, sh, True
        return '1/2.8"', 5.37, 3.04, False

    @staticmethod
    def _detect_lenses(
        text: str, category: CameraCategoryLiteral
    ) -> Tuple[bool, CameraLensTypeLiteral, Optional[float], Optional[float], List[float]]:
        if category == "fisheye":
            m_fe = re.search(r"([0-9]+(?:[.,][0-9]+)?)\s*mm", text, re.I)
            val = parse_decimal(m_fe.group(1)) if m_fe else 1.4
            return False, "fisheye", val, val, [val]

        m_vari = re.search(
            r"(?:Focal\s+Length|Lens|Objetivo)\s*[:\s]+[^\n]{0,40}?([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*(?:mm)?\s*(?:[-–~]|to|a)\s*([0-9]{1,3}(?:[.,][0-9]{1,2})?)\s*mm",
            text,
            re.I,
        )
        if m_vari:
            f1, f2 = parse_decimal(m_vari.group(1)), parse_decimal(m_vari.group(2))
            lo, hi = min(f1, f2), max(f1, f2)
            if hi > lo:
                is_manual = bool(re.search(r"manual\s+vari-?focal", text, re.I))
                return True, ("varifocal_manual" if is_manual else "motorized_zoom"), lo, hi, []

        discrete: List[float] = []
        m_line = re.search(r"(?:Focal\s+Length|Lens|Objetivo)\s*[:\t ]+([^\n]+)", text, re.I)
        if m_line:
            for nm in re.finditer(r"([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*mm", m_line.group(1), re.I):
                val = parse_decimal(nm.group(1))
                if 0.8 <= val <= 200.0 and val not in discrete:
                    discrete.append(val)

        return False, "fixed", None, None, discrete

    @staticmethod
    def _detect_fov(
        text: str,
    ) -> Tuple[Dict[float, Tuple[float, Optional[float]]], Optional[Tuple[float, Optional[float]]]]:
        fov_by_focal: Dict[float, Tuple[float, Optional[float]]] = {}
        for m in re.finditer(
            r"([0-9]{1,2}(?:[.,][0-9]{1,2})?)\s*mm\s*[:,]?\s*(?:H|Horizontal(?:\s+FOV)?)\s*[:\s]*([0-9]{1,3}(?:[.,][0-9])?)\s*°[^;\n]*?[;,]?\s*(?:V|Vertical(?:\s+FOV)?)\s*[:\s]*([0-9]{1,3}(?:[.,][0-9])?)\s*°",
            text,
            re.I,
        ):
            f_key = round(parse_decimal(m.group(1)), 2)
            hfov, vfov = parse_decimal(m.group(2)), parse_decimal(m.group(3))
            if 5.0 <= hfov <= 185.0 and 5.0 <= vfov <= 185.0:
                fov_by_focal[f_key] = (hfov, vfov)

        global_fov: Optional[Tuple[float, Optional[float]]] = None
        m_glob = re.search(
            r"(?:Horizontal(?:\s+(?:FOV|field\s+of\s+view))?|Campo\s+de\s+visi[oó]n\s+horizontal)\s*[:\s]*([0-9]{1,3}(?:[.,][0-9])?)\s*°[\s\S]{0,80}?(?:Vertical(?:\s+(?:FOV|field\s+of\s+view))?|Campo\s+de\s+visi[oó]n\s+vertical)\s*[:\s]*([0-9]{1,3}(?:[.,][0-9])?)\s*°",
            text,
            re.I,
        )
        if m_glob:
            hfov_g, vfov_g = parse_decimal(m_glob.group(1)), parse_decimal(m_glob.group(2))
            if 5.0 <= hfov_g <= 185.0:
                global_fov = (hfov_g, vfov_g)

        return fov_by_focal, global_fov

    @staticmethod
    def _detect_ir(text: str) -> Optional[float]:
        for pat in [
            r"(?:IR|Illumination|Supplement\s+Light|Smart\s+IR)\s+(?:illumination\s+)?(?:distance|range)[^.\n]*?\b([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
            r"(?:Rango|Alcance)\s+(?:de\s+)?(?:IR|infrarrojo|alcance)[^.\n]*?\b([0-9]{1,3}(?:[.,][0-9])?)\s*m\b",
        ]:
            vals = [parse_decimal(x) for x in re.findall(pat, text, re.I)]
            valid = [v for v in vals if 5.0 <= v <= 500.0]
            if valid:
                return max(valid)
        return None
