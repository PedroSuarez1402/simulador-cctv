"""
Patrón de Comportamiento: Strategy (refactoring.guru/design-patterns/strategy)
Encapsula algoritmos intercambiables de cálculo óptico y DORI (estándar IEC 62676-4 frente a personalizados/Johnson).
"""
from abc import ABC, abstractmethod
import math
from typing import List, Tuple
from app.core.exceptions import CalculoFovError
from app.domain.entities.camera import CameraOpticalInput, DoriBand


class DoriCalculationStrategy(ABC):
    @abstractmethod
    def compute_optics_and_dori(
        self, cam: CameraOpticalInput
    ) -> Tuple[float, float, float, float, float, float, List[DoriBand]]:
        """
        Retorna:
          (hfov_deg, vfov_deg, dead_zone_m, dead_zone_width_m,
           effective_reach_m, fov_width_at_reach_m, dori_bands)
        """
        raise NotImplementedError


class Iec62676DoriStrategy(DoriCalculationStrategy):
    """
    Modelo pinhole rectilíneo estándar IEC/EN 62676-4 con proyección 3D de tronco piramidal inclinado:
      HFOV = 2 * atan(w_sensor / (2 * f))
      VFOV = 2 * atan(h_sensor / (2 * f))
      Umbrales DORI: Identificación (250 PPM), Reconocimiento (125 PPM),
                     Observación (62 PPM), Detección (25 PPM).
    """

    THRESHOLDS = [
        ("identification", 250.0, "#ef4444"),
        ("recognition", 125.0, "#f59e0b"),
        ("observation", 62.0, "#10b981"),
        ("detection", 25.0, "#3b82f6"),
    ]

    def compute_optics_and_dori(
        self, cam: CameraOpticalInput
    ) -> Tuple[float, float, float, float, float, float, List[DoriBand]]:
        if cam.focal_length_mm <= 0:
            raise CalculoFovError(
                f"Distancia focal inválida ({cam.focal_length_mm} mm) en cámara '{cam.name}'. Debe ser mayor a 0.",
                camera_id=cam.id,
                details={"focal_length_mm": cam.focal_length_mm},
            )
        if cam.sensor_width_mm <= 0 or cam.sensor_height_mm <= 0:
            raise CalculoFovError(
                f"Dimensiones de sensor inválidas ({cam.sensor_width_mm}x{cam.sensor_height_mm} mm) en cámara '{cam.name}'.",
                camera_id=cam.id,
                details={"sensor_width_mm": cam.sensor_width_mm, "sensor_height_mm": cam.sensor_height_mm},
            )

        focal = max(0.5, cam.focal_length_mm)
        sw = max(1.0, cam.sensor_width_mm)
        sh = max(0.75, cam.sensor_height_mm)

        hfov_rad = 2.0 * math.atan(sw / (2.0 * focal))
        vfov_rad = 2.0 * math.atan(sh / (2.0 * focal))

        is_at_nominal_focal = (
            cam.default_focal_mm is None
            or abs(focal - cam.default_focal_mm) < 0.15
        )
        if (
            is_at_nominal_focal
            and cam.official_hfov_deg is not None
            and 5.0 <= cam.official_hfov_deg <= 180.0
        ):
            hfov_rad = math.radians(cam.official_hfov_deg)
        if (
            is_at_nominal_focal
            and cam.official_vfov_deg is not None
            and 5.0 <= cam.official_vfov_deg <= 195.0
        ):
            vfov_rad = math.radians(min(180.0, cam.official_vfov_deg))

        hfov_deg = math.degrees(hfov_rad)
        vfov_deg = min(180.0, math.degrees(vfov_rad))

        tilt_rad = math.radians(max(0.0, min(89.5, cam.tilt_deg)))
        tan_h2 = math.tan(hfov_rad / 2.0)

        # Ground dead-zone intersection of lower frustum ray: alpha_low = tilt + VFOV/2
        alpha_low = tilt_rad + (vfov_rad / 2.0)
        if alpha_low >= math.radians(89.5):
            dead_zone_m = 0.0
        elif alpha_low <= 1e-3:
            dead_zone_m = cam.max_reach_m
        else:
            dead_zone_m = max(0.0, cam.mount_height_m / math.tan(alpha_low))

        dead_zone_m = round(min(dead_zone_m, cam.max_reach_m), 2)

        # Optical depth at dead zone on ground (y = 0)
        z_dz = dead_zone_m * math.cos(tilt_rad) + cam.mount_height_m * math.sin(tilt_rad)
        dead_zone_width_m = round(2.0 * z_dz * tan_h2, 2)

        # Upper ray intersection with ground (if tilted downward enough), capped by max_reach_m
        alpha_high = tilt_rad - (vfov_rad / 2.0)
        effective_reach = cam.max_reach_m
        if alpha_high > math.radians(2.0):
            ground_far = cam.mount_height_m / math.tan(alpha_high)
            # Keep user reach cap while informing optical ground projection
            effective_reach = max(dead_zone_m, min(cam.max_reach_m, max(cam.max_reach_m, ground_far)))
            effective_reach = cam.max_reach_m

        z_reach = effective_reach * math.cos(tilt_rad) + max(0.0, cam.mount_height_m - cam.target_height_m) * math.sin(tilt_rad)
        fov_width_at_reach_m = round(2.0 * z_reach * tan_h2, 2)

        h_px = max(320, cam.horizontal_pixels)
        cos_t = max(0.1, math.cos(tilt_rad))
        dy_sin = max(0.0, cam.mount_height_m - 0.8) * math.sin(tilt_rad)

        bands: List[DoriBand] = []
        prev_end = dead_zone_m

        for level, ppm_req, color_hex in self.THRESHOLDS:
            # Solve 2 * (x * cos_t + dy_sin) * tan(HFOV/2) = h_px / ppm_req
            max_scene_width = h_px / ppm_req
            z_max = max_scene_width / max(1e-5, 2.0 * tan_h2)
            raw_x = (z_max - dy_sin) / cos_t
            clamped_end = round(max(dead_zone_m, min(effective_reach, raw_x)), 2)
            band_start = round(min(prev_end, clamped_end), 2)
            z_end = clamped_end * math.cos(tilt_rad) + dy_sin
            w_end = round(2.0 * z_end * tan_h2, 2)
            bands.append(
                DoriBand(
                    level=level,
                    ppm_threshold=ppm_req,
                    start_m=band_start,
                    end_m=clamped_end,
                    width_at_end_m=w_end,
                    color_hex=color_hex,
                )
            )
            prev_end = max(prev_end, clamped_end)

        return (
            round(hfov_deg, 2),
            round(vfov_deg, 2),
            dead_zone_m,
            dead_zone_width_m,
            round(effective_reach, 2),
            fov_width_at_reach_m,
            bands,
        )
