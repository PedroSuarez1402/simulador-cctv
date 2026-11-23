"""
Patrón Strategy (Concreta): Extractor Especializado para Datasheets Hikvision.
Calibrado sobre fichas técnicas reales de Hikvision (AcuSense / DarkFighter / ColorVu):
- Lentes fijos en texto narrativo (ej. "Fixed focal lens, 2.8 and 4 mm optional").
- FOV por lente formato "2.8 mm, horizontal FOV 94.5°, vertical FOV 69.9°, diagonal FOV 123.2°".
- Rango varifocal motorizado (ej. "Focal Length: 2.8 to 12 mm").
- Tabla DORI oficial formato "2.8 mm: D: 117 m, O: 46 m, R: 23 m, I:11 m".
- Alcance de iluminador bajo "Supplement Light Range".
"""
import re
from typing import Dict, List, Optional, Tuple

from app.presentation.schemas.datasheet_schemas import (
    CameraLensTypeLiteral,
    ParserStrategyLiteral,
)
from .base_parser import (
    DatasheetParserStrategy,
    ExtractedOpticsPayload,
    compute_nominal_mp,
    detect_common_category,
    detect_common_ik_rating,
    detect_common_ip_rating,
    detect_common_power_spec,
    detect_common_resolution,
    detect_common_wdr,
    lookup_sensor_dimensions,
    normalize_sensor_label,
)


class HikvisionDatasheetParser(DatasheetParserStrategy):
    strategy_name: ParserStrategyLiteral = "hikvision"
    is_supported_brand: bool = True

    def can_handle(self, text: str, filename: str) -> bool:
        combined = f"{text}\n{filename}"
        return bool(
            re.search(
                r"hikvision\.com|Hikvision|AcuSense|ColorVu|DarkFighter|\bi?DS-2(?:CD|DE|SE|CE)",
                combined,
                re.I,
            )
        )

    def extract(self, text: str, filename: str) -> ExtractedOpticsPayload:
        base_model = self._detect_model(text, filename)
        category, cat_found = detect_common_category(text, base_model)
        sensor_label, sw_mm, sh_mm, sensor_found = self._detect_sensor(text)
        mp, res_w, res_h, res_found = self._detect_resolution(text)

        is_varifocal, lens_type, vf_min, vf_max, discrete = self._detect_lenses(text, category)
        fov_by_focal, global_fov = self._detect_fov(text)
        ir_by_focal, global_ir = self._detect_supplement_light(text)
        dori_by_focal = self._detect_dori(text)

        return ExtractedOpticsPayload(
            brand="Hikvision",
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
            ir_by_focal=ir_by_focal,
            global_ir_m=global_ir,
            dori_by_focal=dori_by_focal,
            wdr_db=detect_common_wdr(text),
            ip_rating=detect_common_ip_rating(text),
            ik_rating=detect_common_ik_rating(text),
            power_spec=detect_common_power_spec(text),
        )

    @staticmethod
    def _detect_model(text: str, filename: str) -> str:
        m = re.search(
            r"\b((?:i?DS-2[A-Z0-9]{4,14})(?:-[A-Z0-9/]{1,10})*)\b",
            text,
        )
        if m:
            return m.group(1).strip()
        clean_fn = re.sub(r"_datasheet.*$|\.pdf$", "", filename, flags=re.I).strip()
        return clean_fn if len(clean_fn) >= 4 else "MODELO-SIN-DETECTAR"

    @staticmethod
    def _detect_sensor(text: str) -> Tuple[str, float, float, bool]:
        m = re.search(
            r"Image\s+Sensor\s*[:\s]+(1/[0-9]+(?:\.[0-9]+)?|2/3)\s*[\"”″']",
            text,
            re.I,
        )
        if not m:
            m = re.search(
                r"(1/[0-9]+(?:\.[0-9]+)?|2/3)\s*[\"”″']\s*Progressive\s+Scan\s+CMOS",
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
        m_max = re.search(
            r"Max\.\s+Resolution\s*[:\s]+([1-9][0-9]{2,3})\s*[×xX]\s*([1-9][0-9]{2,3})",
            text,
            re.I,
        )
        if m_max:
            w, h = int(m_max.group(1)), int(m_max.group(2))
            m_mp = re.search(r"\b([0-9]{1,2}(?:\.[0-9])?)\s*MP\b", text[:1500], re.I)
            explicit_mp = float(m_mp.group(1)) if m_mp else None
            return compute_nominal_mp(w, h, explicit_mp), w, h, True
        return detect_common_resolution(text)

    @staticmethod
    def _detect_lenses(
        text: str, category: str
    ) -> Tuple[bool, CameraLensTypeLiteral, Optional[float], Optional[float], List[float]]:
        if category == "fisheye":
            m_fe = re.search(r"Focal\s+Length[^\n]*?([0-9]+(?:\.[0-9]+)?)\s*mm", text, re.I)
            val = float(m_fe.group(1)) if m_fe else 1.16
            return False, "fisheye", val, val, [val]

        # 1. Rango varifocal Hikvision (ej. "Focal Length: 2.8 to 12 mm" o "2.8 mm to 12 mm")
        m_vari = re.search(
            r"(?:Focal\s+Length(?:\s*&\s*FOV)?|Varifocal\s+lens)\s*[:\s]+([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*(?:mm)?\s*(?:to|[-–~])\s*([0-9]{1,3}(?:\.[0-9]{1,2})?)\s*mm",
            text,
            re.I,
        )
        if m_vari:
            f1, f2 = float(m_vari.group(1)), float(m_vari.group(2))
            lo, hi = min(f1, f2), max(f1, f2)
            if hi > lo:
                is_manual = bool(re.search(r"Manual\s+vari-?focal", text, re.I))
                return True, ("varifocal_manual" if is_manual else "motorized_zoom"), lo, hi, []

        discrete: List[float] = []

        def _append_focal(val: float) -> None:
            if 0.8 <= val <= 200.0 and val not in discrete:
                discrete.append(val)

        # 2. Formato Hikvision Lens Type: "Fixed focal lens, 2.8 and 4 mm optional" o "2.8, 4, and 6 mm"
        m_lens_type = re.search(
            r"Lens\s+Type\s*[:\s]+[^\n]*?Fixed\s+focal\s+lens[,:\s]+([^\n]*?)\bmm\b",
            text,
            re.I,
        )
        if m_lens_type:
            for nm in re.finditer(r"\b([0-9]{1,2}(?:\.[0-9]{1,2})?)\b", m_lens_type.group(1)):
                _append_focal(float(nm.group(1)))

        # 3. Líneas de Focal Length & FOV ("2.8 mm, horizontal FOV 94.5°..." y "4 mm, horizontal FOV 73.3°...")
        for fm in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*[,:]\s*horizontal\s+FOV\s*:?\s*[0-9]{1,3}",
            text,
            re.I,
        ):
            _append_focal(float(fm.group(1)))

        # 4. Líneas DORI ("2.8 mm: D: 117 m...", "4 mm: D: 148 m...")
        for dm in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*:\s*D\s*:\s*[0-9.]+\s*m",
            text,
            re.I,
        ):
            _append_focal(float(dm.group(1)))

        return False, "fixed", None, None, discrete

    @staticmethod
    def _detect_fov(
        text: str,
    ) -> Tuple[Dict[float, Tuple[float, Optional[float]]], Optional[Tuple[float, Optional[float]]]]:
        fov_by_focal: Dict[float, Tuple[float, Optional[float]]] = {}
        for m in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*[,:]\s*horizontal\s+FOV\s*:?\s*([0-9]{1,3}(?:\.[0-9])?)\s*°\s*[,;]?\s*vertical\s+FOV\s*:?\s*([0-9]{1,3}(?:\.[0-9])?)\s*°",
            text,
            re.I,
        ):
            f_key = round(float(m.group(1)), 2)
            hfov, vfov = float(m.group(2)), float(m.group(3))
            if 5.0 <= hfov <= 185.0 and 5.0 <= vfov <= 185.0:
                fov_by_focal[f_key] = (hfov, vfov)

        global_fov: Optional[Tuple[float, Optional[float]]] = None
        m_glob = re.search(
            r"Horizontal\s+FOV\s*:?\s*([0-9]{1,3}(?:\.[0-9])?)\s*°(?:\s*(?:to|[-–~])\s*[0-9.]+\s*°)?\s*[,;]?\s*Vertical\s+FOV\s*:?\s*([0-9]{1,3}(?:\.[0-9])?)\s*°",
            text,
            re.I,
        )
        if m_glob:
            hfov_g, vfov_g = float(m_glob.group(1)), float(m_glob.group(2))
            if 5.0 <= hfov_g <= 185.0:
                global_fov = (hfov_g, vfov_g)

        return fov_by_focal, global_fov

    @staticmethod
    def _detect_supplement_light(text: str) -> Tuple[Dict[float, float], Optional[float]]:
        ir_by_focal: Dict[float, float] = {}
        for m in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*:\s*Up\s+to\s+([0-9]{1,3}(?:\.[0-9])?)\s*m\b",
            text,
            re.I,
        ):
            f_key = round(float(m.group(1)), 2)
            dist = float(m.group(2))
            if 5.0 <= dist <= 500.0:
                ir_by_focal[f_key] = dist

        global_ir: Optional[float] = None
        for pat in [
            r"Supplement\s+Light\s+Range\s*[:\s]+(?:Up\s+to\s+)?([0-9]{1,3}(?:\.[0-9])?)\s*m\b",
            r"IR\s+(?:Range|Distance)\s*[:\s]+(?:Up\s+to\s+)?([0-9]{1,3}(?:\.[0-9])?)\s*m\b",
        ]:
            vals = [float(x) for x in re.findall(pat, text, re.I) if 5.0 <= float(x) <= 500.0]
            if vals:
                global_ir = max(vals)
                break

        return ir_by_focal, global_ir

    @staticmethod
    def _detect_dori(text: str) -> Dict[float, str]:
        dori_by_focal: Dict[float, str] = {}
        for m in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*:\s*D\s*:\s*([0-9.]+)\s*m\s*,\s*O\s*:\s*([0-9.]+)\s*m\s*,\s*R\s*:\s*([0-9.]+)\s*m\s*,\s*I\s*:\s*([0-9.]+)\s*m",
            text,
            re.I,
        ):
            f_key = round(float(m.group(1)), 2)
            dori_by_focal[f_key] = (
                f"DORI Hikvision: D:{m.group(2)}m · O:{m.group(3)}m · R:{m.group(4)}m · I:{m.group(5)}m"
            )
        return dori_by_focal
