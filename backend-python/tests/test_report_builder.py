"""Pruebas unitarias para formateo y generación de informes PDF/DOCX de ingeniería CCTV."""
from app.domain.builders.report_builder import (
    PdfReportBuilder,
    ProjectReportPayload,
    ReportCameraEntry,
    ReportDirector,
)
from app.domain.builders.report_formatting import (
    clamp_physical_vfov_deg,
    format_camera_display_name,
    format_focal_length_mm,
    should_show_project_notes,
)


def test_format_camera_display_name_deduplicates_brand_case_insensitive():
    assert format_camera_display_name("Axis", "AXIS M3057-PLR Mk II") == "AXIS M3057-PLR Mk II"
    assert (
        format_camera_display_name("Dahua", "DH-IPC-HDBW3649E-S-IL (2.8mm)")
        == "Dahua DH-IPC-HDBW3649E-S-IL (2.8mm)"
    )
    assert format_camera_display_name("Genérica", "IPC-200") == "IPC-200"


def test_format_focal_length_preserves_two_decimals_without_trailing_zeros():
    assert format_focal_length_mm(1.56) == "1.56 mm"
    assert format_focal_length_mm(2.8) == "2.8 mm"
    assert format_focal_length_mm(4.0) == "4 mm"


def test_clamp_physical_vfov_caps_fisheye_at_180():
    assert clamp_physical_vfov_deg(183.0) == 180.0
    assert clamp_physical_vfov_deg(104.64) == 104.6


def test_should_show_project_notes_hides_default_template():
    assert should_show_project_notes("") is False
    assert should_show_project_notes("Lienzo limpio sin muros ni cámaras predefinidas.") is False
    assert should_show_project_notes("Revisión de cobertura en acceso norte.") is True


def test_pdf_report_builder_generates_valid_pdf_with_long_models_and_fisheye():
    payload = ProjectReportPayload(
        project_name="Primer piso",
        author="Ingeniero Prueba",
        organization="Grupo ANS",
        notes="Lienzo limpio sin muros ni cámaras predefinidas.",
        cameras=[
            ReportCameraEntry(
                id="cam-1",
                name="CAM-01",
                brand="Dahua",
                model="DH-IPC-HDBW3649E-S-IL (2.8mm)",
                x_m=1.2,
                y_m=2.4,
                mount_height_m=3.0,
                tilt_deg=25.0,
                pan_deg=90.0,
                focal_length_mm=2.8,
                sensor_width_mm=5.37,
                sensor_height_mm=3.04,
                megapixels=6.0,
                hfov_deg=106.0,
                vfov_deg=56.0,
                dead_zone_m=1.45,
                identification_m=4.2,
                recognition_m=8.4,
                observation_m=16.8,
                detection_m=25.0,
                occluded_pct=12.5,
            ),
            ReportCameraEntry(
                id="cam-3",
                name="CAM-03",
                brand="Axis",
                model="AXIS M3057-PLR Mk II",
                x_m=6.0,
                y_m=4.0,
                mount_height_m=3.0,
                tilt_deg=89.0,
                pan_deg=0.0,
                focal_length_mm=1.56,
                sensor_width_mm=7.18,
                sensor_height_mm=4.04,
                megapixels=6.0,
                hfov_deg=360.0,
                vfov_deg=183.0,
                dead_zone_m=0.0,
                identification_m=3.3,
                recognition_m=6.5,
                observation_m=13.1,
                detection_m=20.0,
                occluded_pct=18.2,
            ),
        ],
    )
    director = ReportDirector(PdfReportBuilder())
    pdf_bytes, mime, ext = director.construct_full_engineering_report(payload)
    assert mime == "application/pdf"
    assert ext == "pdf"
    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 2000
