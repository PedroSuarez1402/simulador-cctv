/**
 * Capa de Presentación - Espacio 3D: CameraManager3D
 * Controla la cámara activa de Three.js, su posición en el espacio 3D,
 * rotación (pan/tilt) y ajuste de campo de visión (FOV vertical con zoom digital).
 */
import * as THREE from "three";
import { GlobalOffset3D, PlacedCamera } from "@/domain/types";

export interface SyncCameraOptions {
  povCam: THREE.PerspectiveCamera;
  camera: PlacedCamera;
  vfovDeg: number;
  digitalZoomFactor: number;
  worldOffset?: GlobalOffset3D;
}

export class CameraManager3D {
  public static syncPovCameraTransform(opts: SyncCameraOptions): void {
    const { povCam, camera, vfovDeg, digitalZoomFactor, worldOffset } = opts;
    const zoomedVfov = Math.max(4, Math.min(135, vfovDeg / Math.max(1, digitalZoomFactor)));
    povCam.fov = zoomedVfov;
    povCam.updateProjectionMatrix();

    const ox = worldOffset?.x ?? 0;
    const oy = worldOffset?.y ?? 0;
    const oz = worldOffset?.z ?? 0;

    const camX = camera.xMeters + ox;
    const camY = camera.mountHeightM + oy;
    const camZ = camera.yMeters + oz;

    const panRad = (camera.panDeg * Math.PI) / 180;
    const tiltRad = (camera.tiltDeg * Math.PI) / 180;
    povCam.position.set(camX, camY, camZ);
    const lookDist = 12;
    povCam.lookAt(
      camX + lookDist * Math.cos(tiltRad) * Math.cos(panRad),
      camY - lookDist * Math.sin(tiltRad),
      camZ + lookDist * Math.cos(tiltRad) * Math.sin(panRad)
    );
  }
}

