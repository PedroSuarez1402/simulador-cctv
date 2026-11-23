"""
Capa de Presentación: Controlador de Simulación Óptica y Visibilidad DORI.
Transforma las solicitudes HTTP en entidades de dominio y coordina el cálculo óptico y de oclusión.
"""
from typing import Optional
from app.application.datasheet_parser_service import DatasheetParserService
from app.application.simulation_service import OpticalSimulationService
from app.domain.entities.camera import CameraOpticalInput
from app.domain.entities.geometry import ObstacleBox, WallSegment
from app.presentation.schemas.datasheet_schemas import (
    ParseDatasheetRequest,
    ParseDatasheetResponse,
)
from app.presentation.schemas.simulation_schemas import (
    CameraAnalysisSchema,
    DoriBandSchema,
    SceneAnalyzeRequest,
    SceneAnalyzeResponse,
)


class SimulationController:
    """Controlador que expone endpoints para cálculo óptico IEC 62676-4, visibilidad 2D y extracción de Datasheets PDF."""

    def __init__(
        self,
        sim_service: Optional[OpticalSimulationService] = None,
        datasheet_parser: Optional[DatasheetParserService] = None,
    ) -> None:
        self._sim_service = sim_service or OpticalSimulationService()
        self._datasheet_parser = datasheet_parser or DatasheetParserService()

    def parse_datasheet(self, req: ParseDatasheetRequest) -> ParseDatasheetResponse:
        """Extrae parámetros ópticos y candidatos de cámaras desde un Datasheet PDF en Base64 o texto."""
        return self._datasheet_parser.parse_pdf_or_text(
            pdf_base64=req.pdf_base64,
            raw_text=req.raw_text,
            filename=req.filename,
        )

    def analyze_optics(self, req: SceneAnalyzeRequest) -> SceneAnalyzeResponse:
        """Convierte los esquemas de entrada en entidades de dominio y calcula cobertura DORI y polígonos de oclusión."""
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
                default_focal_mm=c.default_focal_mm,
                official_hfov_deg=c.official_hfov_deg,
                official_vfov_deg=c.official_vfov_deg,
                ir_range_m=c.ir_range_m,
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
                thickness_m=w.thickness_m,
                shape_type=w.shape_type,
                geometry=w.geometry.model_dump(exclude_none=True) if w.geometry is not None else None,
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

        analyzed = self._sim_service.analyze_scene(domain_cameras, domain_walls, domain_obstacles)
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

