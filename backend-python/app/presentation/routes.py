"""
Presentation Layer: FastAPI REST Router for Optical Analysis, PDF Floorplan Rasterization, and Report Generation.
"""
import re
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.application.report_service import ReportApplicationService
from app.application.simulation_service import OpticalSimulationService
from app.domain.builders.report_builder import ProjectReportPayload, ReportCameraEntry
from app.domain.models import CameraOpticalInput, ObstacleBox, WallSegment
from app.presentation.schemas import (
    CameraAnalysisSchema,
    DoriBandSchema,
    PdfToPngRequest,
    PdfToPngResponse,
    ReportExportRequest,
    SceneAnalyzeRequest,
    SceneAnalyzeResponse,
)

router = APIRouter(prefix="/api/v1", tags=["cctv-engine"])

_sim_service = OpticalSimulationService()
_report_service = ReportApplicationService()


@router.get("/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": "simulador-cctv-python-engine",
        "capabilities": ["iec62676-dori", "2d-raycast-occlusion", "pdf-raster", "pdf-export", "docx-export"],
    }


@router.post("/optics/analyze", response_model=SceneAnalyzeResponse)
def analyze_optics_and_visibility(req: SceneAnalyzeRequest) -> SceneAnalyzeResponse:
    domain_cameras = [
        CameraOpticalInput(
            id=c.id,
            name=c.name,
            x_m=c.x_m,
            y_m=c.y_m,
            mount_height_m=c.mount_height_m,
            tilt_deg=c.tilt_deg,
            pan_deg=c.pan_deg,
            focal_length_mm=c.focal_length_mm,
            sensor_width_mm=c.sensor_width_mm,
            sensor_height_mm=c.sensor_height_mm,
            resolution_mp=c.resolution_mp,
            horizontal_pixels=c.horizontal_pixels,
            vertical_pixels=c.vertical_pixels,
            max_reach_m=c.max_reach_m,
            target_height_m=c.target_height_m,
        )
        for c in req.cameras
    ]
    domain_walls = [
        WallSegment(
            id=w.id,
            x1_m=w.x1_m,
            y1_m=w.y1_m,
            x2_m=w.x2_m,
            y2_m=w.y2_m,
            height_m=w.height_m,
            wall_type=w.wall_type,
        )
        for w in req.walls
    ]
    domain_obstacles = [
        ObstacleBox(
            id=o.id,
            x_m=o.x_m,
            y_m=o.y_m,
            width_m=o.width_m,
            depth_m=o.depth_m,
            height_m=o.height_m,
            rotation_deg=o.rotation_deg,
            blocks_vision=o.blocks_vision,
        )
        for o in req.obstacles
    ]

    analyzed = _sim_service.analyze_scene(domain_cameras, domain_walls, domain_obstacles)
    return SceneAnalyzeResponse(
        results=[
            CameraAnalysisSchema(
                camera_id=res.camera_id,
                hfov_deg=res.hfov_deg,
                vfov_deg=res.vfov_deg,
                dead_zone_m=res.dead_zone_m,
                dead_zone_width_m=res.dead_zone_width_m,
                effective_reach_m=res.effective_reach_m,
                fov_width_at_reach_m=res.fov_width_at_reach_m,
                dori_bands=[
                    DoriBandSchema(
                        level=b.level,
                        ppm_threshold=b.ppm_threshold,
                        start_m=b.start_m,
                        end_m=b.end_m,
                        width_at_end_m=b.width_at_end_m,
                        color_hex=b.color_hex,
                    )
                    for b in res.dori_bands
                ],
                visibility_polygon_m=[[pt[0], pt[1]] for pt in res.visibility_polygon_m],
                unoccluded_cone_m=[[pt[0], pt[1]] for pt in res.unoccluded_cone_m],
                occluded_area_ratio=res.occluded_area_ratio,
            )
            for res in analyzed
        ]
    )


@router.post("/floorplan/pdf-to-png", response_model=PdfToPngResponse)
def convert_pdf_floorplan(req: PdfToPngRequest) -> PdfToPngResponse:
    try:
        data_url, w, h, pages = _report_service.convert_pdf_base64_to_png(
            pdf_base64=req.pdf_base64, page_index=req.page_index, scale=req.scale
        )
        return PdfToPngResponse(data_url=data_url, width=w, height=h, page_count=pages)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Error procesando plano PDF: {exc}") from exc


@router.post("/reports/export")
def export_engineering_report(req: ReportExportRequest) -> Response:
    payload = ProjectReportPayload(
        project_name=req.project_name,
        author=req.author,
        organization=req.organization,
        notes=req.notes,
        scale_px_per_meter=req.scale_px_per_meter,
        total_walls=req.total_walls,
        total_obstacles=req.total_obstacles,
        plan_2d_data_url=req.plan_2d_data_url,
        cameras=[
            ReportCameraEntry(
                id=c.id,
                name=c.name,
                brand=c.brand,
                model=c.model,
                x_m=c.x_m,
                y_m=c.y_m,
                mount_height_m=c.mount_height_m,
                tilt_deg=c.tilt_deg,
                pan_deg=c.pan_deg,
                focal_length_mm=c.focal_length_mm,
                sensor_width_mm=c.sensor_width_mm,
                sensor_height_mm=c.sensor_height_mm,
                megapixels=c.megapixels,
                hfov_deg=c.hfov_deg,
                vfov_deg=c.vfov_deg,
                dead_zone_m=c.dead_zone_m,
                identification_m=c.identification_m,
                recognition_m=c.recognition_m,
                observation_m=c.observation_m,
                detection_m=c.detection_m,
                occluded_pct=c.occluded_pct,
                pov_snapshot_data_url=c.pov_snapshot_data_url,
            )
            for c in req.cameras
        ],
    )
    try:
        file_bytes, mime_type, ext = _report_service.generate_report(req.format, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", req.project_name.strip()) or "reporte_cctv"
    filename = f"{safe_slug}.{ext}"
    return Response(
        content=file_bytes,
        media_type=mime_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
