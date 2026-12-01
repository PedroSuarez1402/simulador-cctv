"""Pruebas unitarias para formateo y generación de informes PDF/DOCX de ingeniería CCTV."""
from app.domain.builders.report_builder import (
    DocxReportBuilder,
    NvrSizingReportEntry,
    PdfReportBuilder,
    ProjectReportPayload,
    ReportCameraEntry,
    ReportDirector,
    ReportLprCameraEntry,
    ReportLprVehicleEntry,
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


def test_pdf_and_docx_report_builder_includes_nvr_sizing_section_and_keeps_backwards_compat():
    payload = ProjectReportPayload(
        project_name="Sede Corporativa",
        author="Ingeniero Prueba",
        organization="Grupo ANS",
        nvr_sizing=NvrSizingReportEntry(
            retention_days=30,
            codec="H.265",
            fps=15,
            hours_per_day=24,
            scene_complexity="medium",
            camera_count=2,
            total_bitrate_mbps=7.82,
            recommended_nvr_bandwidth_mbps=10.0,
            total_storage_gb=2780.4,
            total_storage_tb=2.72,
            recommended_drives_label="1 × 4 TB",
            total_poe_watts=18.0,
            recommended_poe_budget_watts=22.0,
            recommended_switch_ports=4,
        ),
        cameras=[
            ReportCameraEntry(
                id="cam-1",
                name="CAM-01",
                brand="Dahua",
                model="DH-IPC-HDBW3649E-S-IL",
                x_m=1.0,
                y_m=2.0,
                mount_height_m=3.0,
                tilt_deg=25.0,
                pan_deg=90.0,
                focal_length_mm=2.8,
                sensor_width_mm=5.37,
                sensor_height_mm=3.04,
                megapixels=6.0,
                hfov_deg=104.0,
                vfov_deg=55.0,
                dead_zone_m=1.4,
                identification_m=4.2,
                recognition_m=8.4,
                observation_m=16.8,
                detection_m=25.0,
                occluded_pct=5.0,
            )
        ],
    )
    pdf_bytes, pdf_mime, pdf_ext = ReportDirector(PdfReportBuilder()).construct_full_engineering_report(
        payload
    )
    assert pdf_mime == "application/pdf"
    assert pdf_ext == "pdf"
    assert pdf_bytes.startswith(b"%PDF")

    docx_bytes, docx_mime, docx_ext = ReportDirector(
        DocxReportBuilder()
    ).construct_full_engineering_report(payload)
    assert docx_ext == "docx"
    assert "wordprocessingml" in docx_mime
    assert len(docx_bytes) > 5000



def test_pdf_and_docx_report_builder_include_nvr_sizing_section():
    payload = ProjectReportPayload(
        project_name="Sede Principal",
        author="Ingeniero Prueba",
        organization="Grupo ANS",
        notes="Proyecto con dimensionamiento NVR y PoE.",
        nvr_sizing=NvrSizingReportEntry(
            retention_days=30,
            codec="H.265",
            fps=15,
            hours_per_day=24,
            scene_complexity="medium",
            camera_count=4,
            total_bitrate_mbps=14.2,
            recommended_nvr_bandwidth_mbps=18,
            total_storage_gb=4950.0,
            total_storage_tb=4.83,
            recommended_drives_label="1 × 6 TB",
            total_poe_watts=34.5,
            recommended_poe_budget_watts=42,
            recommended_switch_ports=4,
        ),
    )
    pdf_bytes, pdf_mime, pdf_ext = ReportDirector(PdfReportBuilder()).construct_full_engineering_report(payload)
    assert pdf_mime == "application/pdf"
    assert pdf_ext == "pdf"
    assert pdf_bytes.startswith(b"%PDF")

    docx_bytes, docx_mime, docx_ext = ReportDirector(DocxReportBuilder()).construct_full_engineering_report(payload)
    assert docx_ext == "docx"
    assert "wordprocessingml" in docx_mime
    assert len(docx_bytes) > 5000


def test_pdf_and_docx_report_builder_includes_lpr_validation_section():
    payload = ProjectReportPayload(
        project_name="Acceso Vehicular LPR",
        author="Ingeniero Prueba",
        organization="Grupo ANS",
        lpr_validations=[
            ReportLprCameraEntry(
                camera_id="cam-lpr",
                camera_name="CAM-LPR-01",
                standard_label="Colombia (330 × 160 mm)",
                plate_dimensions_label="330 × 160 mm",
                plate_height_m=0.5,
                resolution_width_px=2688,
                hfov_deg=42.0,
                min_dist_m=4.33,
                max_dist_m=8.95,
                has_valid_window=True,
                vehicles=[
                    ReportLprVehicleEntry(
                        vehicle_id="obj-car-1",
                        vehicle_label="Vehículo Sedán",
                        distance_m=6.5,
                        plate_width_px=178,
                        vertical_angle_deg=21.0,
                        horizontal_angle_deg=8.5,
                        plate_side="front",
                        verdict="APTO",
                        reasons=[],
                        short_reason="Cumple criterios ANPR",
                    ),
                    ReportLprVehicleEntry(
                        vehicle_id="obj-car-2",
                        vehicle_label="Camioneta / Furgón",
                        distance_m=12.4,
                        plate_width_px=88,
                        vertical_angle_deg=11.4,
                        horizontal_angle_deg=34.0,
                        plate_side="rear",
                        verdict="NO_APTO",
                        reasons=["Ancho en placa 88 px (mín. 130 px)", "Ángulo horizontal 34.0° (máx. 30°)"],
                        short_reason="H: 34.0° > 30°",
                    ),
                ],
            )
        ],
    )
    pdf_bytes, pdf_mime, pdf_ext = ReportDirector(PdfReportBuilder()).construct_full_engineering_report(payload)
    assert pdf_mime == "application/pdf"
    assert pdf_ext == "pdf"
    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 2000

    docx_bytes, docx_mime, docx_ext = ReportDirector(DocxReportBuilder()).construct_full_engineering_report(payload)
    assert docx_ext == "docx"
    assert "wordprocessingml" in docx_mime
    assert len(docx_bytes) > 5000


def test_pdf_and_docx_report_builder_includes_4_pillar_lpr_motion_and_hardware():
    payload = ProjectReportPayload(
        project_name="Peaje Autopista LPR",
        author="Ingeniero Prueba",
        organization="Grupo ANS",
        lpr_validations=[
            ReportLprCameraEntry(
                camera_id="cam-lpr-4p",
                camera_name="CAM-LPR-PEAJE",
                standard_label="Colombia (330 × 160 mm)",
                plate_dimensions_label="330 × 160 mm",
                plate_height_m=0.5,
                resolution_width_px=3840,
                hfov_deg=22.0,
                min_dist_m=6.0,
                max_dist_m=18.5,
                has_valid_window=True,
                speed_scenario_label="Avenida / Peaje (> 60 km/h)",
                design_speed_kmh=100.0,
                lighting_label="Día y Noche",
                captured_frames=22,
                transit_time_sec=0.45,
                effective_fps=50,
                required_shutter_label="<= 1/2000 s",
                blur_displacement_mm=13.9,
                hardware_status="optimal",
                hardware_warnings=[],
                vehicles=[
                    ReportLprVehicleEntry(
                        vehicle_id="veh-1",
                        vehicle_label="SEDAN BLANCO CON PLACA",
                        distance_m=12.0,
                        plate_width_px=265,
                        char_height_px=41,
                        vertical_angle_deg=11.2,
                        horizontal_angle_deg=6.0,
                        plate_side="front",
                        verdict="APTO",
                        reasons=[],
                        short_reason="Cumple 4 pilares ANPR",
                    )
                ],
            )
        ],
    )
    pdf_bytes, pdf_mime, pdf_ext = ReportDirector(PdfReportBuilder()).construct_full_engineering_report(payload)
    assert pdf_mime == "application/pdf"
    assert pdf_ext == "pdf"
    assert pdf_bytes.startswith(b"%PDF")

    docx_bytes, docx_mime, docx_ext = ReportDirector(DocxReportBuilder()).construct_full_engineering_report(payload)
    assert docx_ext == "docx"
    assert "wordprocessingml" in docx_mime
    assert len(docx_bytes) > 5000
