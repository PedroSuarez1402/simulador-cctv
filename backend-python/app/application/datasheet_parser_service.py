"""
Capa de Aplicación: Servicio Extractor Inteligente de Datasheets PDF (Dahua / Hikvision / Genérico).
Responsabilidad Única (SRP): Extraer texto estructurado de hojas de datos técnicas en PDF y
transformarlo en candidatos de cámaras CCTV normalizados según IEC 62676-4.

Regla crítica de variantes de lente:
- Si el PDF describe una cámara lente fija con múltiples variantes (ej. 2.8 mm; 3.6 mm con FOV e IR por lente),
  genera un candidato independiente por cada variante (ej. DH-IPC-HDBW3649E-S-IL (2.8mm) y (3.6mm)).
- Si el PDF describe una cámara varifocal/motorizada (ej. 2.7 mm - 13.5 mm), genera un único candidato
  con min_focal_mm y max_focal_mm.
"""
import base64
from io import BytesIO
import math
import re
from typing import Dict, List, Optional, Tuple

import pypdfium2 as pdfium
from pypdf import PdfReader

from app.presentation.schemas.datasheet_schemas import (
    CameraCategoryLiteral,
    CameraLensTypeLiteral,
    DatasheetCameraCandidateSchema,
    ParseDatasheetResponse,
)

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


class DatasheetParserService:
    """Extrae especificaciones ópticas y físicas desde datasheets PDF de fabricantes CCTV."""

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

    @staticmethod
    def extract_text_from_pdf_base64(pdf_base64: str) -> Tuple[str, int]:
        cleaned = pdf_base64.strip()
        if "," in cleaned and cleaned.startswith("data:"):
            cleaned = cleaned.split(",", 1)[1]
        pdf_bytes = base64.b64decode(cleaned)

        pages_text: List[str] = []
        page_count = 0

        # Intento primario con pypdfium2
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

        # Respaldo con pypdf si pypdfium2 devolvió texto vacío
        combined = "\n".join(pages_text).strip()
        if not combined:
            reader = PdfReader(BytesIO(pdf_bytes))
            page_count = len(reader.pages)
            pages_text = [p.extract_text() or "" for p in reader.pages]
            combined = "\n".join(pages_text).strip()

        return combined, max(1, page_count)

    def parse_datasheet_text(
        self, text: str, page_count: int = 1, filename: str = "datasheet.pdf"
    ) -> ParseDatasheetResponse:
        norm_text = text.replace("\r\n", "\n").replace("\r", "\n")
        warnings: List[str] = []
        base_detected_fields: List[str] = []
        base_attention_fields: List[str] = []

        # 1. Detectar Marca (Dahua / Hikvision / Axis / Genérica)
        brand = self._detect_brand(norm_text, filename)
        if brand != "Genérica":
            base_detected_fields.append("brand")
        else:
            base_attention_fields.append("brand")
            warnings.append("No se identificó una marca comercial estándar; revisa el campo Marca.")

        # 2. Detectar Modelo Base
        base_model = self._detect_model(norm_text, filename)
        if base_model != "MODELO-SIN-DETECTAR":
            base_detected_fields.append("model")
        else:
            base_attention_fields.append("model")
            warnings.append("No se detectó automáticamente el código de modelo/SKU.")

        # 3. Detectar Categoría / Formato (Domo, Bullet, Turret, PTZ, Fisheye, Multisensor, Box)
        category, cat_found = self._detect_category(norm_text, base_model)
        if cat_found:
            base_detected_fields.append("category")
        else:
            base_attention_fields.append("category")

        # 4. Detectar Sensor CMOS y dimensiones físicas (mm)
        sensor_label, sw_mm, sh_mm, sensor_found = self._detect_sensor(norm_text)
        if sensor_found:
            base_detected_fields.extend(["sensor_format_label", "sensor_width_mm", "sensor_height_mm"])
        else:
            base_attention_fields.extend(["sensor_format_label", "sensor_width_mm", "sensor_height_mm"])
            warnings.append('Formato de sensor no localizado; se asignó 1/2.8" por defecto.')

        # 5. Detectar Resolución Máxima (W x H) y Megapíxeles
        mp, res_w, res_h, res_found = self._detect_resolution(norm_text)
        if res_found:
            base_detected_fields.extend(["megapixels", "resolution_width_px", "resolution_height_px"])
        else:
            base_attention_fields.extend(["megapixels", "resolution_width_px", "resolution_height_px"])
            warnings.append("Resolución nativa no detectada con certeza; verifica píxeles Ancho × Alto.")

        # 6. Detectar WDR, IP, IK y Alimentación
        wdr_db = self._detect_wdr(norm_text)
        if wdr_db is not None:
            base_detected_fields.append("wdr_db")

        ip_rating = self._detect_ip_rating(norm_text)
        if ip_rating:
            base_detected_fields.append("ip_rating")

        ik_rating = self._detect_ik_rating(norm_text)
        if ik_rating:
            base_detected_fields.append("ik_rating")

        power_spec = self._detect_power_spec(norm_text)
        if power_spec:
            base_detected_fields.append("power_spec")

        # 7. Analizar Óptica: ¿Varifocal/Motorizada o Lente Fija (con 1 o múltiples variantes)?
        is_varifocal, lens_type, vf_min, vf_max, discrete_focals = self._detect_lens_structure(
            norm_text, category
        )

        fov_by_focal, global_fov = self._detect_fov_map(norm_text)
        ir_by_focal, global_ir = self._detect_ir_map(norm_text)

        candidates: List[DatasheetCameraCandidateSchema] = []

        if is_varifocal and vf_min is not None and vf_max is not None:
            variant_mode = "varifocal_single"
            det_fields = list(base_detected_fields) + [
                "lens_type",
                "lens_spec",
                "min_focal_mm",
                "max_focal_mm",
                "default_focal_mm",
            ]
            att_fields = list(base_attention_fields)

            hfov = global_fov[0] if global_fov else None
            vfov = global_fov[1] if global_fov else None
            if hfov is not None:
                det_fields.append("official_hfov_deg")
            else:
                att_fields.append("official_hfov_deg")
            if vfov is not None:
                det_fields.append("official_vfov_deg")

            ir_val = global_ir or 40.0
            if global_ir is not None:
                det_fields.append("ir_range_m")
            else:
                att_fields.append("ir_range_m")

            lens_spec_str = f"{self._fmt_num(vf_min)}-{self._fmt_num(vf_max)}"
            candidates.append(
                DatasheetCameraCandidateSchema(
                    brand=brand,
                    model=base_model,
                    part_number=base_model,
                    category=category,
                    megapixels=mp,
                    resolution_width_px=res_w,
                    resolution_height_px=res_h,
                    sensor_format_label=sensor_label,
                    sensor_width_mm=sw_mm,
                    sensor_height_mm=sh_mm,
                    lens_type=lens_type,
                    lens_spec=lens_spec_str,
                    min_focal_mm=vf_min,
                    max_focal_mm=vf_max,
                    default_focal_mm=vf_min,
                    official_hfov_deg=hfov,
                    official_vfov_deg=vfov,
                    ir_range_m=ir_val,
                    default_reach_m=ir_val,
                    wdr_db=wdr_db,
                    ip_rating=ip_rating,
                    ik_rating=ik_rating,
                    power_spec=power_spec,
                    detected_fields=sorted(set(det_fields)),
                    attention_fields=sorted(set(att_fields)),
                    notes=[
                        f"Lente varifocal detectado ({lens_spec_str} mm). Configurado como registro único con rango continuo."
                    ],
                )
            )
        else:
            focals = discrete_focals if discrete_focals else [2.8]
            multiple = len(focals) > 1
            variant_mode = "fixed_variants" if multiple else "single_fixed"

            for f_mm in focals:
                f_str = self._fmt_num(f_mm)
                f_key = round(f_mm, 1)
                det_fields = list(base_detected_fields)
                att_fields = list(base_attention_fields)

                if discrete_focals:
                    det_fields.extend(
                        ["lens_type", "lens_spec", "min_focal_mm", "max_focal_mm", "default_focal_mm"]
                    )
                else:
                    att_fields.extend(["lens_spec", "default_focal_mm"])

                # Buscar FOV específico de esta variante focal o FOV general si es lente único
                fov_tuple = fov_by_focal.get(f_key) or (global_fov if not multiple else None)
                hfov = fov_tuple[0] if fov_tuple else None
                vfov = fov_tuple[1] if fov_tuple else None
                if hfov is not None:
                    det_fields.append("official_hfov_deg")
                else:
                    att_fields.append("official_hfov_deg")
                if vfov is not None:
                    det_fields.append("official_vfov_deg")

                # Buscar alcance IR específico de esta variante focal o IR general
                ir_val = ir_by_focal.get(f_key) or global_ir or 30.0
                if f_key in ir_by_focal or global_ir is not None:
                    det_fields.append("ir_range_m")
                else:
                    att_fields.append("ir_range_m")

                variant_model_name = (
                    f"{base_model} ({f_str}mm)" if multiple else base_model
                )
                variant_part_number = (
                    self._build_variant_sku(brand, base_model, f_mm)
                    if multiple
                    else base_model
                )

                candidates.append(
                    DatasheetCameraCandidateSchema(
                        brand=brand,
                        model=variant_model_name,
                        part_number=variant_part_number,
                        category=category,
                        megapixels=mp,
                        resolution_width_px=res_w,
                        resolution_height_px=res_h,
                        sensor_format_label=sensor_label,
                        sensor_width_mm=sw_mm,
                        sensor_height_mm=sh_mm,
                        lens_type=lens_type,
                        lens_spec=f_str,
                        min_focal_mm=f_mm,
                        max_focal_mm=f_mm,
                        default_focal_mm=f_mm,
                        official_hfov_deg=hfov,
                        official_vfov_deg=vfov,
                        ir_range_m=ir_val,
                        default_reach_m=ir_val,
                        wdr_db=wdr_db,
                        ip_rating=ip_rating,
                        ik_rating=ik_rating,
                        power_spec=power_spec,
                        detected_fields=sorted(set(det_fields)),
                        attention_fields=sorted(set(att_fields)),
                        notes=[
                            f"Variante de lente fijo {f_str} mm"
                            + (f" · FOV Oficial H:{hfov}° V:{vfov}°" if hfov else "")
                            + f" · IR {ir_val}m"
                        ],
                    )
                )

        return ParseDatasheetResponse(
            vendor_detected=brand,
            base_model_detected=base_model,
            page_count=page_count,
            variant_mode=variant_mode,
            candidates=candidates,
            warnings=warnings,
        )

    @staticmethod
    def _fmt_num(val: float) -> str:
        return str(int(val)) if float(val).is_integer() else f"{val:.1f}".rstrip("0").rstrip(".")

    @staticmethod
    def _build_variant_sku(brand: str, base_model: str, focal_mm: float) -> str:
        if brand == "Dahua":
            code = f"{int(round(focal_mm * 100)):04d}B"
            return f"{base_model}-{code}"
        f_clean = DatasheetParserService._fmt_num(focal_mm)
        return f"{base_model} ({f_clean}mm)"

    @staticmethod
    def _detect_brand(text: str, filename: str) -> str:
        combined = f"{text}\n{filename}"
        if re.search(r"dahuasecurity\.com|Dahua\s+Technology|WizSense|WizMind|\bDH-IPC-|\bIPC-HDB?W|\bIPC-HFW", combined, re.I):
            return "Dahua"
        if re.search(r"hikvision\.com|Hikvision|AcuSense|ColorVu|DarkFighter|\bi?DS-2(?:CD|DE|SE|CE)", combined, re.I):
            return "Hikvision"
        if re.search(r"axis\.com|Axis\s+Communications|\bAXIS\s+[PQMV][0-9]{3,4}", combined, re.I):
            return "Axis"
        if re.search(r"hanwhavision|Hanwha|Wisenet", combined, re.I):
            return "Hanwha"
        if re.search(r"uniview|UNV|\bIPC[0-9]{3}", combined, re.I):
            return "Uniview"
        return "Genérica"

    @staticmethod
    def _detect_model(text: str, filename: str) -> str:
        # 1. Modelos Dahua (ej. DH-IPC-HDBW3649E-S-IL, IPC-HFW3849T1-AS-PV)
        m_dahua = re.search(
            r"\b((?:DH-)?(?:IPC|SD)-[A-Z0-9]{4,14}(?:-[A-Z0-9]{1,8})*)\b",
            text,
        )
        if m_dahua:
            return m_dahua.group(1).strip()

        # 2. Modelos Hikvision (ej. DS-2CD2143G2-I, iDS-2CD7A46G0/P-IZHSY)
        m_hik = re.search(
            r"\b((?:i?DS-2[A-Z0-9]{4,14})(?:-[A-Z0-9/]{1,10})*)\b",
            text,
        )
        if m_hik:
            return m_hik.group(1).strip()

        # 3. Modelos Axis (ej. AXIS P3265-LVE)
        m_axis = re.search(r"\b(AXIS\s+[A-Z][0-9]{3,4}(?:-[A-Z0-9]+)?)\b", text)
        if m_axis:
            return m_axis.group(1).strip()

        # 4. Intentar desde el nombre de archivo
        clean_fn = re.sub(r"\.pdf$", "", filename, flags=re.I)
        clean_fn = re.sub(r"_datasheet.*$", "", clean_fn, flags=re.I).strip()
        if len(clean_fn) >= 4 and clean_fn.lower() != "datasheet":
            return clean_fn

        return "MODELO-SIN-DETECTAR"

    @staticmethod
    def _detect_category(
        text: str, model: str
    ) -> Tuple[CameraCategoryLiteral, bool]:
        head = text[:1800]
        if re.search(r"\bfisheye\b|360°\s*panoramic", head, re.I):
            return "fisheye", True
        if re.search(r"multi-?sensor|panoramic\s+multi", head, re.I):
            return "multisensor", True
        if re.search(r"\bPTZ\b|Speed\s+Dome|\bDS-2DE|\bDH-SD", f"{head} {model}", re.I):
            return "ptz", True
        if re.search(r"\bTurret\b|\bEyeball\b|\bIPC-HDW", f"{head} {model}", re.I):
            return "turret", True
        if re.search(r"\bBullet\b|\bIPC-HFW|\bDS-2CD2[06T]", f"{head} {model}", re.I):
            return "bullet", True
        if re.search(r"\bDome\b|\bIPC-HDBW|\bDS-2CD2[17]", f"{head} {model}", re.I):
            return "dome", True
        if re.search(r"\bBox\s+Camera\b", head, re.I):
            return "box", True
        return "dome", False

    @staticmethod
    def _detect_sensor(text: str) -> Tuple[str, float, float, bool]:
        m = re.search(
            r"(1/[0-9]+(?:\.[0-9]+)?|2/3)\s*[\"”″']\s*(?:Progressive\s+Scan\s+)?CMOS",
            text,
            re.I,
        )
        if not m:
            m = re.search(r"Image\s+Sensor\s*[:\n\s]+(1/[0-9]+(?:\.[0-9]+)?|2/3)\s*[\"”″']", text, re.I)
        if m:
            label = f'{m.group(1)}"'
            dims = SENSOR_DIMENSIONS_TABLE.get(label, (5.37, 3.04))
            return label, dims[0], dims[1], True
        return '1/2.8"', 5.37, 3.04, False

    @staticmethod
    def _detect_resolution(text: str) -> Tuple[float, int, int, bool]:
        # Buscar primero "Max. Resolution 3288 (H) × 1850 (V)" o pares W x H
        max_w, max_h = 0, 0
        for m in re.finditer(
            r"\b([1-9][0-9]{2,3})\s*(?:\([Hh]\))?\s*[×xX*]\s*([1-9][0-9]{2,3})\s*(?:\([Vv]\))?",
            text,
        ):
            w = int(m.group(1))
            h = int(m.group(2))
            # Filtrar dimensiones físicas en mm como 89 x 111
            if 640 <= w <= 16384 and 480 <= h <= 16384 and w >= h:
                if w * h > max_w * max_h:
                    max_w, max_h = w, h

        # Buscar MP explícito en título/cabecera (ej. "6MP", "Outputs max. 6 MP", "4 MP")
        mp_explicit: Optional[float] = None
        m_mp = re.search(
            r"(?:Outputs\s+max\.?\s*|Max\.?\s+Resolution\s*|\b)([0-9]{1,2}(?:\.[0-9])?)\s*MP\b",
            text[:2500],
            re.I,
        )
        if m_mp:
            cand_mp = float(m_mp.group(1))
            if 0.5 <= cand_mp <= 64:
                mp_explicit = cand_mp

        if max_w > 0 and max_h > 0:
            calc_mp = round((max_w * max_h) / 1_000_000.0, 1)
            # Alinear a MP comercial estándar si está cerca (ej. 3288x1850 = 6.08MP -> 6MP; 2688x1520 = 4.08MP -> 4MP)
            for nominal in [1, 2, 3, 4, 5, 6, 8, 12, 16, 32]:
                if abs(calc_mp - nominal) <= 0.35:
                    calc_mp = float(nominal)
                    break
            final_mp = mp_explicit if mp_explicit is not None else calc_mp
            return final_mp, max_w, max_h, True

        if mp_explicit is not None:
            w = int(round(math.sqrt(mp_explicit * 1_000_000 * (16 / 9))))
            h = int(round(w * (9 / 16)))
            return mp_explicit, w, h, True

        return 4.0, 2688, 1520, False

    @staticmethod
    def _detect_wdr(text: str) -> Optional[int]:
        m = re.search(r"WDR\s*[:\n\s]+(?:True\s+WDR\s*)?([0-9]{2,3})\s*dB", text, re.I)
        if not m:
            m = re.search(r"\b(1[2345]0)\s*dB\b", text)
        return int(m.group(1)) if m else None

    @staticmethod
    def _detect_ip_rating(text: str) -> Optional[str]:
        m = re.search(r"\b(IP6[56789]K?)\b", text, re.I)
        return m.group(1).upper() if m else None

    @staticmethod
    def _detect_ik_rating(text: str) -> Optional[str]:
        m = re.search(r"\b(IK0[89]|IK10)\b", text, re.I)
        return m.group(1).upper() if m else None

    @staticmethod
    def _detect_power_spec(text: str) -> Optional[str]:
        has_12v = bool(re.search(r"12\s*VDC", text, re.I))
        has_24v = bool(re.search(r"24\s*VAC", text, re.I))
        m_poe = re.search(r"PoE\+?\s*(?:\(802\.3[a-z]{2}\))?", text, re.I)
        parts: List[str] = []
        if has_12v:
            parts.append("12 VDC")
        if has_24v:
            parts.append("24 VAC")
        if m_poe:
            parts.append(m_poe.group(0).strip())
        return " / ".join(parts) if parts else None

    @staticmethod
    def _detect_lens_structure(
        text: str, category: CameraCategoryLiteral
    ) -> Tuple[bool, CameraLensTypeLiteral, Optional[float], Optional[float], List[float]]:
        if category == "fisheye":
            m_fe = re.search(r"Focal\s+Length\s*[:\n\s]+([0-9]+(?:\.[0-9]+)?)\s*mm", text, re.I)
            f_val = float(m_fe.group(1)) if m_fe else 1.4
            return False, "fisheye", f_val, f_val, [f_val]

        # 1. ¿Rango varifocal explícito en Focal Length? (ej. "2.7 mm–13.5 mm", "2.8 to 12 mm")
        m_vari = re.search(
            r"Focal\s+Length\s*[:\n\s]+([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*(?:mm)?\s*(?:[-–~]|to)\s*([0-9]{1,3}(?:\.[0-9]{1,2})?)\s*mm",
            text,
            re.I,
        )
        if m_vari:
            f1 = float(m_vari.group(1))
            f2 = float(m_vari.group(2))
            lo, hi = min(f1, f2), max(f1, f2)
            if hi > lo:
                is_manual = bool(re.search(r"Manual\s+Vari-?focal", text, re.I))
                l_type: CameraLensTypeLiteral = (
                    "varifocal_manual" if is_manual else "motorized_zoom"
                )
                return True, l_type, lo, hi, []

        # 2. Lente fijo (1 o varias focales en línea Focal Length: "2.8 mm; 3.6 mm" o "2.8 mm, 4 mm, 6 mm")
        discrete: List[float] = []
        m_focal_line = re.search(
            r"Focal\s+Length\s*[:\t ]+([^\n]+)",
            text,
            re.I,
        )
        if m_focal_line:
            line = m_focal_line.group(1)
            # Evitar capturar si es un rango con guión
            if not re.search(r"[0-9]\s*(?:[-–~]|to)\s*[0-9]", line, re.I):
                for num_m in re.finditer(r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm", line, re.I):
                    val = float(num_m.group(1))
                    if 0.8 <= val <= 200 and val not in discrete:
                        discrete.append(val)

        # 3. También verificar líneas de Field of View etiquetadas por lente ("2.8 mm: H: 110°...")
        for m_fov_lens in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*:\s*(?:H|Horizontal\s+FOV)\s*[:\s]*[0-9]{2,3}",
            text,
            re.I,
        ):
            val = float(m_fov_lens.group(1))
            if 0.8 <= val <= 200 and val not in discrete:
                discrete.append(val)

        return False, "fixed", None, None, discrete

    @staticmethod
    def _detect_fov_map(
        text: str,
    ) -> Tuple[Dict[float, Tuple[float, Optional[float]]], Optional[Tuple[float, Optional[float]]]]:
        fov_by_focal: Dict[float, Tuple[float, Optional[float]]] = {}

        # Patrón Dahua / Hikvision por variante:
        # "2.8 mm: H: 110°; V: 58°; D: 132°" o "2.8 mm, horizontal FOV 107°, vertical FOV 57°"
        for m in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*[:,]?\s*(?:H|Horizontal(?:\s+FOV)?)\s*[:\s]*([0-9]{2,3}(?:\.[0-9])?)\s*°[^;\n]*?[;,]?\s*(?:V|Vertical(?:\s+FOV)?)\s*[:\s]*([0-9]{1,3}(?:\.[0-9])?)\s*°",
            text,
            re.I,
        ):
            f_key = round(float(m.group(1)), 1)
            hfov = float(m.group(2))
            vfov = float(m.group(3))
            if 5.0 <= hfov <= 185.0 and 5.0 <= vfov <= 185.0:
                fov_by_focal[f_key] = (hfov, vfov)

        # Patrón general (sin prefijo de mm o para varifocal en extremo wide):
        # "H: 108°–30°; V: 56°–17°" o "Horizontal FOV: 104°, Vertical FOV: 55°"
        global_fov: Optional[Tuple[float, Optional[float]]] = None
        m_glob = re.search(
            r"(?:Field\s+of\s+View|FOV)[^\n]*?(?:H|Horizontal(?:\s+FOV)?)\s*[:\s]*([0-9]{2,3}(?:\.[0-9])?)\s*°(?:[\s\-–~to]+([0-9]{1,3}(?:\.[0-9])?)\s*°)?[^\n]*?(?:V|Vertical(?:\s+FOV)?)\s*[:\s]*([0-9]{1,3}(?:\.[0-9])?)\s*°",
            text,
            re.I | re.S,
        )
        if m_glob:
            hfov_g = float(m_glob.group(1))
            vfov_g = float(m_glob.group(3))
            if 5.0 <= hfov_g <= 185.0:
                global_fov = (hfov_g, vfov_g)

        return fov_by_focal, global_fov

    @staticmethod
    def _detect_ir_map(
        text: str,
    ) -> Tuple[Dict[float, float], Optional[float]]:
        ir_by_focal: Dict[float, float] = {}

        # Patrón Dahua por variante de lente en Illumination Distance:
        # "2.8 mm: Up to 30 m (98.43 ft) (IR)"
        # "3.6 mm: Up to 40 m (131.23 ft) (IR)"
        for m in re.finditer(
            r"([0-9]{1,2}(?:\.[0-9]{1,2})?)\s*mm\s*:\s*Up\s+to\s+([0-9]{1,3}(?:\.[0-9])?)\s*m\b",
            text,
            re.I,
        ):
            f_key = round(float(m.group(1)), 1)
            dist_m = float(m.group(2))
            if 5.0 <= dist_m <= 500.0:
                ir_by_focal[f_key] = dist_m

        # Patrón general IR: "max. IR illumination distance is 40 m" o "Supplement Light Range: Up to 30 m"
        global_ir: Optional[float] = None
        for pat in [
            r"(?:IR|Illumination|Supplement\s+Light)\s+(?:illumination\s+)?(?:distance|range)[^.\n]*?\b([0-9]{2,3})\s*m\b",
            r"Up\s+to\s+([0-9]{2,3})\s*m\s*\([0-9.]+\s*ft\)\s*\(IR\)",
        ]:
            matches = [float(x) for x in re.findall(pat, text, re.I) if 5.0 <= float(x) <= 500.0]
            if matches:
                global_ir = max(matches)
                break

        return ir_by_focal, global_ir
