"""
Capa de Presentación: Controlador de Informes y Rasterización de Planos.
Gestiona la conversión de planos arquitectónicos PDF a PNG y la exportación de reportes técnicos (PDF y Word).
"""
import re
from typing import Optional
from fastapi.responses import Response

from app.application.report_service import ReportApplicationService
from app.core.exceptions import PdfProcessingError, ReportGenerationError
from app.domain.builders.report_builder import (
    NvrSizingReportEntry,
    ProjectReportPayload,
    ReportCameraEntry,
    ReportLprCameraEntry,
    ReportLprVehicleEntry,
    ReportNvrCameraEntry,
)
from app.presentation.schemas.report_schemas import (
    PdfToPngRequest,
    PdfToPngResponse,
    ReportExportRequest,
)


class ReportController:
    """Controlador que expone endpoints para renderizar planos y generar documentos descargables."""

    def __init__(self, report_service: Optional[ReportApplicationService] = None) -> None:
        self._report_service = report_service or ReportApplicationService()

    def convert_pdf_floorplan(self, req: PdfToPngRequest) -> PdfToPngResponse:
        """Convierte una página de un archivo PDF codificado en base64 a imagen PNG data URL."""
        try:
            data_url, w, h, pages = self._report_service.convert_pdf_base64_to_png(
                pdf_base64=req.pdf_base64, page_index=req.page_index, scale=req.scale
            )
            return PdfToPngResponse(data_url=data_url, width=w, height=h, page_count=pages)
        except Exception as exc:
            raise PdfProcessingError(
                f"Error procesando plano PDF: {exc}",
                details={"page_index": req.page_index, "scale": req.scale},
            ) from exc

    def export_report(self, req: ReportExportRequest) -> Response:
        """Genera el informe técnico de ingeniería en formato PDF o Word (.docx) descargable."""
        payload = ProjectReportPayload(
            project_name=req.project_name,
            author=req.author,
            organization=req.organization,
            notes=req.notes,
            scale_px_per_meter=req.scale_px_per_meter,
            total_walls=req.total_walls,
            total_obstacles=req.total_obstacles,
            plan_2d_data_url=req.plan_2d_data_url,
            nvr_sizing=(
                NvrSizingReportEntry(
                    retention_days=req.nvr_sizing.retention_days,
                    codec=req.nvr_sizing.codec,
                    fps=req.nvr_sizing.fps,
                    hours_per_day=req.nvr_sizing.hours_per_day,
                    scene_complexity=req.nvr_sizing.scene_complexity,
                    camera_count=req.nvr_sizing.camera_count,
                    total_bitrate_mbps=req.nvr_sizing.total_bitrate_mbps,
                    recommended_nvr_bandwidth_mbps=req.nvr_sizing.recommended_nvr_bandwidth_mbps,
                    total_storage_gb=req.nvr_sizing.total_storage_gb,
                    total_storage_tb=req.nvr_sizing.total_storage_tb,
                    recommended_drives_label=req.nvr_sizing.recommended_drives_label,
                    total_poe_watts=req.nvr_sizing.total_poe_watts,
                    recommended_poe_budget_watts=req.nvr_sizing.recommended_poe_budget_watts,
                    recommended_switch_ports=req.nvr_sizing.recommended_switch_ports,
                    cameras=[
                        ReportNvrCameraEntry(
                            camera_name=nc.camera_name,
                            display_name=nc.display_name,
                            resolution_label=nc.resolution_label,
                            bitrate_mbps=nc.bitrate_mbps,
                            storage_gb=nc.storage_gb,
                            effective_power_watts=nc.effective_power_watts,
                        )
                        for nc in req.nvr_sizing.cameras
                    ],
                )
                if req.nvr_sizing is not None
                else None
            ),
            lpr_validations=[
                ReportLprCameraEntry(
                    camera_id=lv.camera_id,
                    camera_name=lv.camera_name,
                    standard_label=lv.standard_label,
                    plate_dimensions_label=lv.plate_dimensions_label,
                    plate_height_m=lv.plate_height_m,
                    resolution_width_px=lv.resolution_width_px,
                    hfov_deg=lv.hfov_deg,
                    min_dist_m=lv.min_dist_m,
                    max_dist_m=lv.max_dist_m,
                    has_valid_window=lv.has_valid_window,
                    warning_message=lv.warning_message,
                    speed_scenario_label=lv.speed_scenario_label,
                    design_speed_kmh=lv.design_speed_kmh,
                    lighting_label=lv.lighting_label,
                    captured_frames=lv.captured_frames,
                    transit_time_sec=lv.transit_time_sec,
                    effective_fps=lv.effective_fps,
                    required_shutter_label=lv.required_shutter_label,
                    blur_displacement_mm=lv.blur_displacement_mm,
                    hardware_status=lv.hardware_status,
                    hardware_warnings=list(lv.hardware_warnings),
                    vehicles=[
                        ReportLprVehicleEntry(
                            vehicle_id=vh.vehicle_id,
                            vehicle_label=vh.vehicle_label,
                            distance_m=vh.distance_m,
                            plate_width_px=vh.plate_width_px,
                            char_height_px=vh.char_height_px,
                            vertical_angle_deg=vh.vertical_angle_deg,
                            horizontal_angle_deg=vh.horizontal_angle_deg,
                            plate_side=vh.plate_side,
                            verdict=vh.verdict,
                            reasons=list(vh.reasons),
                            short_reason=vh.short_reason,
                        )
                        for vh in lv.vehicles
                    ],
                )
                for lv in req.lpr_validations
            ],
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
            file_bytes, mime_type, ext = self._report_service.generate_report(req.format, payload)
        except ValueError as exc:
            raise ReportGenerationError(
                str(exc),
                details={"format": req.format, "project_name": req.project_name},
            ) from exc

        safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", req.project_name.strip()) or "reporte_cctv"
        filename = f"{safe_slug}.{ext}"
        return Response(
            content=file_bytes,
            media_type=mime_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

