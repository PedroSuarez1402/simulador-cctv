"""
Pruebas Unitarias y de Integración para el Motor de Simulación Óptica y Generación de Reportes.
"""
import base64
from app.presentation.routes import (
    analyze_optics_and_visibility,
    convert_pdf_floorplan,
    export_engineering_report,
    health_check,
)
from app.presentation.schemas import (
    PdfToPngRequest,
    ReportExportRequest,
    SceneAnalyzeRequest,
)


def test_health_endpoint():
    res = health_check()
    assert res["status"] == "ok"
    assert "pdf-export" in res["capabilities"]
    assert "docx-export" in res["capabilities"]


def test_optics_dori_and_blind_spot_occlusion():
    req = SceneAnalyzeRequest.model_validate(
        {
            "cameras": [
                {
                    "id": "cam-1",
                    "name": "Cámara Acceso",
                    "x_m": 2.0,
                    "y_m": 5.0,
                    "mount_height_m": 3.0,
                    "tilt_deg": 15.0,
                    "pan_deg": 0.0,
                    "focal_length_mm": 2.8,
                    "sensor_width_mm": 5.37,
                    "sensor_height_mm": 3.04,
                    "resolution_mp": 4.0,
                    "horizontal_pixels": 2560,
                    "vertical_pixels": 1440,
                    "max_reach_m": 25.0,
                }
            ],
            "walls": [
                {
                    "id": "w-opaque",
                    "x1_m": 10.0,
                    "y1_m": 2.0,
                    "x2_m": 10.0,
                    "y2_m": 8.0,
                    "height_m": 2.8,
                    "wall_type": "muro",
                },
                {
                    "id": "w-glass",
                    "x1_m": 5.0,
                    "y1_m": 2.0,
                    "x2_m": 5.0,
                    "y2_m": 8.0,
                    "height_m": 2.8,
                    "wall_type": "vidrio",
                },
            ],
            "obstacles": [
                {
                    "id": "obs-rack",
                    "x_m": 6.0,
                    "y_m": 5.0,
                    "width_m": 0.8,
                    "depth_m": 1.0,
                    "height_m": 2.1,
                    "rotation_deg": 0.0,
                    "blocks_vision": True,
                }
            ],
        }
    )
    res = analyze_optics_and_visibility(req)
    data = res.results[0]
    assert 85.0 <= data.hfov_deg <= 90.0
    assert data.dead_zone_m > 0.5
    assert len(data.dori_bands) == 4
    # Opaque wall at x=10m and rack at x=6m create significant occlusion (>40%), while glass at x=5m passes through
    assert data.occluded_area_ratio > 0.40
    max_vis_x = max(pt[0] for pt in data.visibility_polygon_m)
    assert max_vis_x > 6.5


def test_pdf_and_docx_export_plus_pdf_rasterization():
    base_dict = {
        "format": "pdf",
        "project_name": "Planta Corporativa Norte",
        "author": "Ing. Seguridad",
        "organization": "Simulador CCTV",
        "scale_px_per_meter": 24.5,
        "total_walls": 6,
        "total_obstacles": 4,
        "cameras": [
            {
                "id": "cam-1",
                "name": "CAM-01 Recepción",
                "brand": "OptiSec",
                "model": "ProDome 4K",
                "x_m": 3.2,
                "y_m": 4.1,
                "mount_height_m": 3.0,
                "tilt_deg": 18.0,
                "pan_deg": 35.0,
                "focal_length_mm": 2.8,
                "sensor_width_mm": 5.37,
                "sensor_height_mm": 3.04,
                "megapixels": 8.0,
                "hfov_deg": 87.6,
                "vfov_deg": 56.9,
                "dead_zone_m": 1.82,
                "identification_m": 7.9,
                "recognition_m": 15.8,
                "observation_m": 25.0,
                "detection_m": 25.0,
                "occluded_pct": 14.5,
            }
        ],
    }

    pdf_res = export_engineering_report(ReportExportRequest.model_validate(base_dict))
    assert pdf_res.status_code == 200
    assert pdf_res.body[:4] == b"%PDF"
    assert len(pdf_res.body) > 2500

    # Feed generated PDF into pypdfium2 floorplan converter
    b64_pdf = base64.b64encode(pdf_res.body).decode("ascii")
    raster_res = convert_pdf_floorplan(
        PdfToPngRequest(pdf_base64=b64_pdf, page_index=0, scale=1.5)
    )
    assert raster_res.data_url.startswith("data:image/png;base64,")
    assert raster_res.width > 400 and raster_res.height > 500
    assert raster_res.page_count >= 2

    # Test Word (.docx) export
    base_dict["format"] = "docx"
    docx_res = export_engineering_report(ReportExportRequest.model_validate(base_dict))
    assert docx_res.status_code == 200
    assert docx_res.body[:2] == b"PK"
    assert len(docx_res.body) > 10000


def test_core_settings():
    from app.core import settings
    assert settings.PORT == 8001
    assert "Simulador CCTV" in settings.APP_NAME


def test_calculo_fov_error():
    import pytest
    from app.core.exceptions import CalculoFovError
    from app.domain.entities.camera import CameraOpticalInput
    from app.domain.strategies.dori_strategy import Iec62676DoriStrategy

    strategy = Iec62676DoriStrategy()
    cam = CameraOpticalInput(
        id="bad-cam",
        name="Cam Invalida",
        x_m=0.0,
        y_m=0.0,
        mount_height_m=3.0,
        tilt_deg=10.0,
        pan_deg=0.0,
        focal_length_mm=-1.0,
        sensor_width_mm=5.37,
        sensor_height_mm=3.04,
        resolution_mp=2.0,
        horizontal_pixels=1920,
        vertical_pixels=1080,
        max_reach_m=20.0,
    )
    with pytest.raises(CalculoFovError) as exc_info:
        strategy.compute_optics_and_dori(cam)

    assert exc_info.value.status_code == 422
    assert exc_info.value.error_code == "CALCULO_FOV_ERROR"


def test_dense_scene_300_glb_obstacles_performance_and_occlusion():
    import time

    obstacles = []
    for idx in range(300):
        row = idx // 20
        col = idx % 20
        obstacles.append(
            {
                "id": f"obs-{idx}",
                "x_m": 4.0 + col * 3.5,
                "y_m": 4.0 + row * 3.5,
                "width_m": 1.2,
                "depth_m": 1.0,
                "height_m": 2.0,
                "rotation_deg": (idx * 15) % 180,
                "blocks_vision": True,
            }
        )

    cameras = [
        {
            "id": f"cam-{c}",
            "name": f"CAM-0{c + 1}",
            "x_m": 2.0 + c * 15.0,
            "y_m": 2.0 + c * 10.0,
            "mount_height_m": 3.0,
            "tilt_deg": 15.0,
            "pan_deg": 45.0,
            "focal_length_mm": 2.8,
            "sensor_width_mm": 5.37,
            "sensor_height_mm": 3.04,
            "resolution_mp": 4.0,
            "horizontal_pixels": 2560,
            "vertical_pixels": 1440,
            "max_reach_m": 25.0,
        }
        for c in range(4)
    ]

    req = SceneAnalyzeRequest.model_validate(
        {"cameras": cameras, "walls": [], "obstacles": obstacles}
    )

    started = time.perf_counter()
    res = analyze_optics_and_visibility(req)
    elapsed_s = time.perf_counter() - started

    assert len(res.results) == 4
    assert all(r.occluded_area_ratio > 0.0 for r in res.results)
    assert elapsed_s < 0.5


