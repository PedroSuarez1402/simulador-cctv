"""
Pruebas Unitarias para DatasheetParserService (Dahua, Hikvision, Variantes de Lente Fijo vs. Varifocal y PDF en Base64).
"""
import base64
from io import BytesIO
from reportlab.pdfgen import canvas

from app.application.datasheet_parser_service import DatasheetParserService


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


def test_dahua_fixed_focal_multi_variant_splitting() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        raw_text=DAHUA_HDBW3649E_SAMPLE_TEXT,
        filename="DH-IPC-HDBW3649E-S-IL_datasheet.pdf",
    )

    assert res.vendor_detected == "Dahua"
    assert res.base_model_detected == "DH-IPC-HDBW3649E-S-IL"
    assert res.variant_mode == "fixed_variants"
    assert len(res.candidates) == 2

    c_28 = res.candidates[0]
    assert c_28.brand == "Dahua"
    assert c_28.model == "DH-IPC-HDBW3649E-S-IL (2.8mm)"
    assert c_28.part_number == "DH-IPC-HDBW3649E-S-IL-0280B"
    assert c_28.category == "dome"
    assert c_28.megapixels == 6.0
    assert c_28.resolution_width_px == 3288
    assert c_28.resolution_height_px == 1850
    assert c_28.sensor_format_label == '1/2.7"'
    assert c_28.sensor_width_mm == 5.37
    assert c_28.sensor_height_mm == 3.02
    assert c_28.lens_type == "fixed"
    assert c_28.lens_spec == "2.8"
    assert c_28.default_focal_mm == 2.8
    assert c_28.official_hfov_deg == 110.0
    assert c_28.official_vfov_deg == 58.0
    assert c_28.ir_range_m == 30.0
    assert c_28.wdr_db == 120
    assert c_28.ip_rating == "IP67"
    assert c_28.ik_rating == "IK10"

    c_36 = res.candidates[1]
    assert c_36.model == "DH-IPC-HDBW3649E-S-IL (3.6mm)"
    assert c_36.part_number == "DH-IPC-HDBW3649E-S-IL-0360B"
    assert c_36.lens_type == "fixed"
    assert c_36.lens_spec == "3.6"
    assert c_36.default_focal_mm == 3.6
    assert c_36.official_hfov_deg == 86.0
    assert c_36.official_vfov_deg == 49.0
    assert c_36.ir_range_m == 40.0


def test_hikvision_varifocal_single_record() -> None:
    parser = DatasheetParserService()
    res = parser.parse_pdf_or_text(
        raw_text=HIKVISION_VARIFOCAL_SAMPLE_TEXT,
        filename="DS-2CD2646G2-IZS.pdf",
    )

    assert res.vendor_detected == "Hikvision"
    assert res.base_model_detected == "DS-2CD2646G2-IZS"
    assert res.variant_mode == "varifocal_single"
    assert len(res.candidates) == 1

    cam = res.candidates[0]
    assert cam.brand == "Hikvision"
    assert cam.model == "DS-2CD2646G2-IZS"
    assert cam.category == "bullet"
    assert cam.megapixels == 4.0
    assert cam.resolution_width_px == 2688
    assert cam.resolution_height_px == 1520
    assert cam.lens_type == "motorized_zoom"
    assert cam.lens_spec == "2.8-12"
    assert cam.min_focal_mm == 2.8
    assert cam.max_focal_mm == 12.0
    assert cam.default_focal_mm == 2.8
    assert cam.official_hfov_deg == 108.0
    assert cam.official_vfov_deg == 56.0
    assert cam.ir_range_m == 60.0
    assert cam.ip_rating == "IP67"
    assert cam.ik_rating == "IK10"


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
    assert len(res.candidates) == 2
    assert res.candidates[0].resolution_width_px == 3288
    assert res.candidates[1].official_hfov_deg == 86.0
