"""
Pruebas Unitarias para el Extractor de Datasheets PDF con Patrón Strategy por Fabricante:
- Dahua (PDF real DH-IPC-HFW2249M-S-B-PRO y muestra DH-IPC-HDBW3649E-S-IL)
- Hikvision (PDF real DS-2CD23166G3-IY con 2 lentes fijos y muestra varifocal DS-2CD2646G2-IZS)
- Axis (PDF real AXIS M3057-PLR Mk II en español)
- Respaldo Genérico (marca no soportada oficialmente: Uniview / Bosch)
"""
import base64
from io import BytesIO
from pathlib import Path
from reportlab.pdfgen import canvas

from app.application.datasheet_parser_service import DatasheetParserService

FIXTURES_DIR = Path(__file__).parent / "fixtures"


def _load_fixture_b64(filename: str) -> str:
    pdf_bytes = (FIXTURES_DIR / filename).read_bytes()
    return base64.b64encode(pdf_bytes).decode("ascii")


DAHUA_HDBW3649E_SAMPLE_TEXT = """
WizSense | DH-IPC-HDBW3649E-S-IL
DH-IPC-HDBW3649E-S-IL
6MP Smart Dual Light Fixed-focal Dome WizSense Network Camera
www.dahuasecurity.com

Technical Specification
Camera
Image Sensor 1/2.7" CMOS
Max. Resolution 3288 (H) × 1850 (V)
Illumination Distance
2.8 mm: Up to 30 m (98.43 ft) (IR)
Up to 30 m (98.43 ft) (Warm light)
3.6 mm: Up to 40 m (131.23 ft) (IR)
Up to 40 m (131.23 ft) (Warm light)

Lens
Lens Type Fixed-focal
Focal Length 2.8 mm; 3.6 mm
Field of View
2.8 mm: H: 110°; V: 58°; D: 132°
3.6 mm: H: 86°; V: 49°; D: 100°

Video
WDR 120 dB
Power
Power Supply 12 VDC (±30%); PoE (802.3af)
Environment
Protection IP67; IK10
"""

HIKVISION_VARIFOCAL_SAMPLE_TEXT = """
Hikvision AcuSense
DS-2CD2646G2-IZS
4 MP AcuSense Motorized Varifocal Bullet Network Camera
www.hikvision.com

Specification
Camera
Image Sensor: 1/2.7" Progressive Scan CMOS
Max. Resolution: 2688 × 1520
Lens
Lens Type: Motorized varifocal lens
Focal Length: 2.8 to 12 mm
Field of View: Horizontal FOV 108° to 30°, Vertical FOV 56° to 17°, Diagonal FOV 131° to 35°
Illuminator
Supplement Light Range: Up to 60 m
Image
WDR: 120 dB
General
Power: 12 VDC, PoE (802.3at)
Protection: IP67, IK10
"""

UNIVIEW_UNSUPPORTED_SAMPLE_TEXT = """
Uniview Technologies Co., Ltd.
IPC2124LE-ADF28KM-G
4MP LightHunter IR Fixed Bullet Network Camera
www.uniview.com

Specifications
Camera
Sensor: 1/3", 4.0 megapixel, progressive scan, CMOS
Max. Resolution: 2688 × 1520
Lens: 2.8 mm@F1.6
Angle of View: Horizontal FOV: 101.1°, Vertical FOV: 55.3°
Smart IR: IR distance up to 50 m
WDR: 120 dB
Ingress Protection: IP67
Power: 12 VDC, PoE (802.3af)
"""

HANWHA_VARIFOCAL_EN_SAMPLE_TEXT = """
XNV-6081Z
2MP Network Vandal Dome Camera
HanwhaVision.com
Wisenet X series

Video
Imaging Device 1/2.8" CMOS
Resolution 1920x1080, 1280x960, 1280x720
Lens
Focal Length (Zoom Ratio) 2.8~12mm(4.3x) motorized varifocal
Angular Field of View H: 119.5°(Wide)~27.9°(Tele) / V: 62.8°(Wide)~15.7°(Tele)
Operational
Wide Dynamic Range 150dB
IR Viewable Length 50m(164.04ft)
Environmental & Electrical
Input Voltage PoE(IEEE802.3af), 12VDC
Certification IP67, IK10
"""


def test_dahua_real_pdf_fixture_extracts_all_variants() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        pdf_base64=_load_fixture_b64("dahua_DH-IPC-HFW2249M-S-B-PRO.pdf"),
        filename="dahua_DH-IPC-HFW2249M-S-B-PRO.pdf",
    )

    assert res.vendor_detected == "Dahua"
    assert res.parser_strategy == "dahua"
    assert res.is_supported_brand is True
    assert res.base_model_detected == "DH-IPC-HFW2249M-S-B-PRO"
    assert res.variant_mode == "fixed_variants"
    assert len(res.candidates) == 2

    c_36, c_60 = res.candidates[0], res.candidates[1]
    assert c_36.model == "DH-IPC-HFW2249M-S-B-PRO (3.6mm)"
    assert c_36.category == "bullet"
    assert c_36.megapixels == 2.0
    assert c_36.resolution_width_px == 1920
    assert c_36.resolution_height_px == 1080
    assert c_36.sensor_format_label == '1/2.9"'
    assert c_36.default_focal_mm == 3.6
    assert c_36.official_hfov_deg == 81.0
    assert c_36.official_vfov_deg == 44.0
    assert c_36.ir_range_m == 50.0
    assert c_36.wdr_db == 120
    assert c_36.ip_rating == "IP67"
    assert any("55.7m" in n for n in c_36.notes)

    assert c_60.model == "DH-IPC-HFW2249M-S-B-PRO (6mm)"
    assert c_60.default_focal_mm == 6.0
    assert c_60.official_hfov_deg == 53.0
    assert c_60.official_vfov_deg == 29.0
    assert c_60.ir_range_m == 50.0
    assert any("85.7m" in n for n in c_60.notes)


def test_dahua_dual_light_per_lens_ir_splitting() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        raw_text=DAHUA_HDBW3649E_SAMPLE_TEXT,
        filename="DH-IPC-HDBW3649E-S-IL_datasheet.pdf",
    )

    assert res.parser_strategy == "dahua"
    assert res.is_supported_brand is True
    assert res.variant_mode == "fixed_variants"
    assert len(res.candidates) == 2

    c_28, c_36 = res.candidates[0], res.candidates[1]
    assert c_28.part_number == "DH-IPC-HDBW3649E-S-IL-0280B"
    assert c_28.official_hfov_deg == 110.0
    assert c_28.official_vfov_deg == 58.0
    assert c_28.ir_range_m == 30.0

    assert c_36.part_number == "DH-IPC-HDBW3649E-S-IL-0360B"
    assert c_36.official_hfov_deg == 86.0
    assert c_36.official_vfov_deg == 49.0
    assert c_36.ir_range_m == 40.0


def test_hikvision_real_pdf_fixture_extracts_two_fixed_variants() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        pdf_base64=_load_fixture_b64("hikvision_DS-2CD23166G3-IY.pdf"),
        filename="hikvision_DS-2CD23166G3-IY.pdf",
    )

    assert res.vendor_detected == "Hikvision"
    assert res.parser_strategy == "hikvision"
    assert res.is_supported_brand is True
    assert res.base_model_detected == "DS-2CD23166G3-IY"
    assert res.variant_mode == "fixed_variants"
    assert len(res.candidates) == 2

    c_28, c_40 = res.candidates[0], res.candidates[1]
    assert c_28.model == "DS-2CD23166G3-IY (2.8mm)"
    assert c_28.category == "turret"
    assert c_28.megapixels == 16.0
    assert c_28.resolution_width_px == 4608
    assert c_28.resolution_height_px == 3456
    assert c_28.sensor_format_label == '1/1.8"'
    assert c_28.sensor_width_mm == 7.18
    assert c_28.sensor_height_mm == 4.04
    assert c_28.default_focal_mm == 2.8
    assert c_28.official_hfov_deg == 94.5
    assert c_28.official_vfov_deg == 69.9
    assert c_28.ir_range_m == 30.0
    assert c_28.wdr_db == 130
    assert c_28.ip_rating == "IP67"
    assert any("117m" in n for n in c_28.notes)

    assert c_40.model == "DS-2CD23166G3-IY (4mm)"
    assert c_40.default_focal_mm == 4.0
    assert c_40.official_hfov_deg == 73.3
    assert c_40.official_vfov_deg == 54.7
    assert c_40.ir_range_m == 30.0
    assert any("148m" in n for n in c_40.notes)


def test_hikvision_varifocal_single_record() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        raw_text=HIKVISION_VARIFOCAL_SAMPLE_TEXT,
        filename="DS-2CD2646G2-IZS.pdf",
    )

    assert res.vendor_detected == "Hikvision"
    assert res.parser_strategy == "hikvision"
    assert res.is_supported_brand is True
    assert res.variant_mode == "varifocal_single"
    assert len(res.candidates) == 1

    cam = res.candidates[0]
    assert cam.lens_type == "motorized_zoom"
    assert cam.lens_spec == "2.8-12"
    assert cam.min_focal_mm == 2.8
    assert cam.max_focal_mm == 12.0
    assert cam.official_hfov_deg == 108.0
    assert cam.official_vfov_deg == 56.0
    assert cam.ir_range_m == 60.0


def test_axis_real_pdf_fixture_extracts_panoramic_specs() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        pdf_base64=_load_fixture_b64("axis_M3057-PLR-MkII.pdf"),
        filename="axis_M3057-PLR-MkII.pdf",
    )

    assert res.vendor_detected == "Axis"
    assert res.parser_strategy == "axis"
    assert res.is_supported_brand is True
    assert res.base_model_detected == "AXIS M3057-PLR Mk II"
    assert res.variant_mode == "single_fixed"
    assert len(res.candidates) == 1

    cam = res.candidates[0]
    assert cam.category == "fisheye"
    assert cam.lens_type == "fisheye"
    assert cam.megapixels == 6.0
    assert cam.resolution_width_px == 2560
    assert cam.resolution_height_px == 1920
    assert cam.sensor_format_label == '1/1.8"'
    assert cam.default_focal_mm == 1.56
    assert cam.lens_spec == "1.56"
    assert cam.official_hfov_deg == 183.0
    assert cam.official_vfov_deg == 183.0
    assert cam.ir_range_m == 20.0
    assert cam.wdr_db == 120
    assert cam.ip_rating == "IP67"
    assert cam.ik_rating == "IK10"


def test_hanwha_real_pdf_fixture_extracts_ano_l6012r_specs() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        pdf_base64=_load_fixture_b64("hanwha_ANO-L6012R.pdf"),
        filename="hanwha_ANO-L6012R.pdf",
    )

    assert res.vendor_detected == "Hanwha Vision"
    assert res.parser_strategy == "hanwha"
    assert res.is_supported_brand is True
    assert res.base_model_detected == "ANO-L6012R"
    assert res.variant_mode == "single_fixed"
    assert len(res.candidates) == 1

    cam = res.candidates[0]
    assert cam.brand == "Hanwha Vision"
    assert cam.model == "ANO-L6012R"
    assert cam.category == "bullet"
    assert cam.megapixels == 2.0
    assert cam.resolution_width_px == 1920
    assert cam.resolution_height_px == 1080
    assert cam.sensor_format_label == '1/2.8"'
    assert cam.sensor_width_mm == 5.37
    assert cam.sensor_height_mm == 3.04
    assert cam.lens_type == "fixed"
    assert cam.lens_spec == "2.8"
    assert cam.default_focal_mm == 2.8
    assert cam.official_hfov_deg == 114.0
    assert cam.official_vfov_deg == 62.0
    assert cam.ir_range_m == 30.0
    assert cam.wdr_db == 120
    assert cam.ip_rating == "IP66"
    assert cam.power_spec == "PoE (802.3af)"
    assert cam.attention_fields == []
    assert any("24.9m" in n and "2.5m" in n for n in cam.notes)


def test_hanwha_varifocal_english_extracts_single_continuous_record() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        raw_text=HANWHA_VARIFOCAL_EN_SAMPLE_TEXT,
        filename="XNV-6081Z_datasheet.pdf",
    )

    assert res.vendor_detected == "Hanwha Vision"
    assert res.parser_strategy == "hanwha"
    assert res.is_supported_brand is True
    assert res.variant_mode == "varifocal_single"
    assert len(res.candidates) == 1

    cam = res.candidates[0]
    assert cam.model == "XNV-6081Z"
    assert cam.category == "dome"
    assert cam.lens_type == "motorized_zoom"
    assert cam.lens_spec == "2.8-12"
    assert cam.min_focal_mm == 2.8
    assert cam.max_focal_mm == 12.0
    assert cam.official_hfov_deg == 119.5
    assert cam.official_vfov_deg == 62.8
    assert cam.ir_range_m == 50.0
    assert cam.wdr_db == 150
    assert cam.ip_rating == "IP67"
    assert cam.ik_rating == "IK10"


def test_unsupported_brand_routes_to_generic_fallback() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        raw_text=UNIVIEW_UNSUPPORTED_SAMPLE_TEXT,
        filename="IPC2124LE-ADF28KM-G_datasheet.pdf",
    )

    assert res.vendor_detected == "Uniview"
    assert res.parser_strategy == "generic"
    assert res.is_supported_brand is False
    assert len(res.candidates) == 1

    cam = res.candidates[0]
    assert cam.brand == "Uniview"
    assert cam.model == "IPC2124LE-ADF28KM-G"
    assert cam.category == "bullet"
    assert cam.megapixels == 4.0
    assert cam.resolution_width_px == 2688
    assert cam.resolution_height_px == 1520
    assert cam.sensor_format_label == '1/3"'
    assert cam.default_focal_mm == 2.8
    assert cam.official_hfov_deg == 101.1
    assert cam.official_vfov_deg == 55.3
    assert cam.ir_range_m == 50.0
    assert cam.ip_rating == "IP67"


def test_pdf_binary_base64_extraction() -> None:
    buf = BytesIO()
    pdf = canvas.Canvas(buf)
    y = 780
    for line in DAHUA_HDBW3649E_SAMPLE_TEXT.strip().splitlines():
        pdf.drawString(40, y, line)
        y -= 18
    pdf.showPage()
    pdf.save()

    b64_str = base64.b64encode(buf.getvalue()).decode("ascii")
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        pdf_base64=f"data:application/pdf;base64,{b64_str}",
        filename="DH-IPC-HDBW3649E-S-IL.pdf",
    )

    assert res.vendor_detected == "Dahua"
    assert res.parser_strategy == "dahua"
    assert res.is_supported_brand is True
    assert len(res.candidates) == 2
    assert res.candidates[0].resolution_width_px == 3288
    assert res.candidates[1].official_hfov_deg == 86.0
