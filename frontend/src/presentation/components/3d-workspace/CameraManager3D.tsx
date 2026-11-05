/**
 * Capa de Presentación - Espacio 3D: CameraManager3D
 * Controla la cámara activa de Three.js, su posición en el espacio 3D,
 * rotación (pan/tilt) y ajuste de campo de visión (FOV vertical con zoom digital).
 */
import * as THREE from "three";
import { PlacedCamera } from "@/domain/types";

export interface SyncCameraOptions {
  povCam: THREE.PerspectiveCamera;
  camera: PlacedCamera;
  vfovDeg: number;
  digitalZoomFactor: number;
}

export class CameraManager3D {
  public static syncPovCameraTransform(opts: SyncCameraOptions): void {
    const { povCam, camera, vfovDeg, digitalZoomFactor } = opts;
    const zoomedVfov = Math.max(4, Math.min(135, vfovDeg / Math.max(1, digitalZoomFactor)));
    povCam.fov = zoomedVfov;
    povCam.updateProjectionMatrix();

    const panRad = (camera.panDeg * Math.PI) / 180;
    const tiltRad = (camera.tiltDeg * Math.PI) / 180;
    povCam.position.set(camera.xMeters, camera.mountHeightM, camera.yMeters);
    const lookDist = 12;
    povCam.lookAt(
      camera.xMeters + lookDist * Math.cos(tiltRad) * Math.cos(panRad),
      camera.mountHeightM - lookDist * Math.sin(tiltRad),
      camera.yMeters + lookDist * Math.cos(tiltRad) * Math.sin(panRad)
    );
  }
}

