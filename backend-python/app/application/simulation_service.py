"""
Capa de Aplicación: Servicio de Simulación Óptica y Visibilidad.
Coordina DoriCalculationStrategy y VisibilityStrategy para todas las cámaras de una escena.
"""
from typing import List
from app.domain.entities.camera import CameraAnalysisResult, CameraOpticalInput
from app.domain.entities.geometry import ObstacleBox, WallSegment
from app.domain.strategies.dori_strategy import DoriCalculationStrategy, Iec62676DoriStrategy
from app.domain.strategies.visibility_strategy import (
    AngularRaycastVisibilityStrategy,
    VisibilityStrategy,
)


class OpticalSimulationService:
    def __init__(
        self,
        dori_strategy: DoriCalculationStrategy | None = None,
        visibility_strategy: VisibilityStrategy | None = None,
    ) -> None:
        self._dori_strategy = dori_strategy or Iec62676DoriStrategy()
        self._visibility_strategy = visibility_strategy or AngularRaycastVisibilityStrategy()

    def analyze_scene(
        self,
        cameras: List[CameraOpticalInput],
        walls: List[WallSegment],
        obstacles: List[ObstacleBox],
    ) -> List[CameraAnalysisResult]:
        results: List[CameraAnalysisResult] = []
        for cam in cameras:
            (
                hfov_deg,
                vfov_deg,
                dead_zone_m,
                dead_zone_width_m,
                effective_reach_m,
                fov_width_at_reach_m,
                dori_bands,
            ) = self._dori_strategy.compute_optics_and_dori(cam)

            vis_poly, cone_poly, occluded_ratio = self._visibility_strategy.compute_visibility(
                cam=cam,
                hfov_deg=hfov_deg,
                reach_m=effective_reach_m,
                walls=walls,
                obstacles=obstacles,
            )

            results.append(
                CameraAnalysisResult(
                    camera_id=cam.id,
                    hfov_deg=hfov_deg,
                    vfov_deg=vfov_deg,
                    dead_zone_m=dead_zone_m,
                    dead_zone_width_m=dead_zone_width_m,
                    effective_reach_m=effective_reach_m,
                    fov_width_at_reach_m=fov_width_at_reach_m,
                    dori_bands=dori_bands,
                    visibility_polygon_m=vis_poly,
                    unoccluded_cone_m=cone_poly,
                    occluded_area_ratio=occluded_ratio,
                )
            )
        return results
