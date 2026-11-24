/**
 * Capa de Presentación - Espacio 3D: CameraManager3D
 * Responsabilidad Única (SRP): Controlar la cámara activa POV de Three.js (posición,
 * orientación Pan/Tilt segura incluso en montaje cenital 90° y encuadre óptico según
 * categoría `fisheye | multisensor | rectilínea`) y ensamblar los rigs 3D por categoría
 * para el Entorno 3D Global.
 */
import * as THREE from "three";
import {
  CameraCatalogItem,
  CameraCategoryType,
  GlobalOffset3D,
  PlacedCamera,
} from "@/domain/types";
import { resolveCameraCategory } from "@/domain/optics/CameraMetadataResolver";
import {
  CameraMeshFactory3D,
  buildPtzPendantMesh,
} from "./CameraMeshFactory3D";

export interface SyncCameraOptions {
  povCam: THREE.PerspectiveCamera;
  camera: PlacedCamera;
  vfovDeg: number;
  digitalZoomFactor: number;
  worldOffset?: GlobalOffset3D;
  category?: CameraCategoryType;
}

export class CameraManager3D {
  public static syncPovCameraTransform(opts: SyncCameraOptions): void {
    const { povCam, camera, vfovDeg, digitalZoomFactor, worldOffset } = opts;
    const category = opts.category ?? resolveCameraCategory(camera);
    const zoom = Math.max(1, digitalZoomFactor);

    let effectiveVfov = vfovDeg / zoom;
    if (category === "fisheye") {
      // Encuadre gran angular hemisférico para lente ojo de pez
      const baseFisheyeFov = Math.min(144, Math.max(118, vfovDeg * 0.78));
      effectiveVfov = Math.max(25, Math.min(146, baseFisheyeFov / zoom));
    } else if (category === "multisensor") {
      // Frustum panorámico multi-sensor (relación 32:9 ultra-ancha)
      const basePanoVfov = Math.min(82, Math.max(42, vfovDeg * 0.78));
      effectiveVfov = Math.max(12, Math.min(95, basePanoVfov / zoom));
    } else {
      effectiveVfov = Math.max(4, Math.min(132, vfovDeg / zoom));
    }

    povCam.fov = effectiveVfov;
    povCam.updateProjectionMatrix();

    const ox = worldOffset?.x ?? 0;
    const oy = worldOffset?.y ?? 0;
    const oz = worldOffset?.z ?? 0;

    const camX = camera.xMeters + ox;
    const camY = camera.mountHeightM + oy;
    const camZ = camera.yMeters + oz;

    const panRad = (camera.panDeg * Math.PI) / 180;
    const clampedTiltDeg = Math.max(-89.5, Math.min(89.5, camera.tiltDeg));
    const tiltRad = (clampedTiltDeg * Math.PI) / 180;

    // Evita singularidad de gimbal cuando la cámara mira casi verticalmente hacia abajo (ej. Fisheye cenital >= 85°)
    if (Math.abs(clampedTiltDeg) > 84) {
      povCam.up.set(-Math.cos(panRad), 0, -Math.sin(panRad)).normalize();
    } else {
      povCam.up.set(0, 1, 0);
    }

    povCam.position.set(camX, camY, camZ);
    const lookDist = 12;
    povCam.lookAt(
      camX + lookDist * Math.cos(tiltRad) * Math.cos(panRad),
      camY - lookDist * Math.sin(tiltRad),
      camZ + lookDist * Math.cos(tiltRad) * Math.sin(panRad)
    );
  }

  /**
   * Construye el conjunto completo (pedestal/poste + carcasa 3D diferenciada por categoría)
   * orientado según `panDeg`, `tiltDeg` y `mountHeightM` para el Entorno 3D Global.
   */
  public static createCategoryCameraRig(
    cam: PlacedCamera,
    catalog?: CameraCatalogItem[]
  ): THREE.Group {
    const category = resolveCameraCategory(cam, catalog);
    const camRig = new THREE.Group();

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.5,
      roughness: 0.4,
    });
    const poleHeight = Math.max(0.2, cam.mountHeightM);
    const poleGeo = new THREE.CylinderGeometry(0.03, 0.042, poleHeight, 10);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(0, poleHeight / 2, 0);
    camRig.add(pole);

    const panRad = (cam.panDeg * Math.PI) / 180;
    const clampedTiltDeg = Math.max(-89.5, Math.min(89.5, cam.tiltDeg));
    const tiltRad = (clampedTiltDeg * Math.PI) / 180;

    if (category === "ptz") {
      const ptzHousing = buildPtzPendantMesh(panRad, tiltRad);
      ptzHousing.position.set(0, cam.mountHeightM, 0);
      camRig.add(ptzHousing);
    } else {
      const housing = CameraMeshFactory3D.createDirectionalHousing(category);
      housing.position.set(0, cam.mountHeightM, 0);

      const localEye = new THREE.Vector3(0, cam.mountHeightM, 0);
      const localTarget = new THREE.Vector3(
        Math.cos(tiltRad) * Math.cos(panRad) * 5,
        cam.mountHeightM - Math.sin(tiltRad) * 5,
        Math.cos(tiltRad) * Math.sin(panRad) * 5
      );
      const upVec =
        Math.abs(clampedTiltDeg) > 84
          ? new THREE.Vector3(-Math.cos(panRad), 0, -Math.sin(panRad)).normalize()
          : new THREE.Vector3(0, 1, 0);

      const lookMat = new THREE.Matrix4().lookAt(localTarget, localEye, upVec);
      housing.quaternion.setFromRotationMatrix(lookMat);
      camRig.add(housing);
    }

    camRig.position.set(cam.xMeters, 0, cam.yMeters);
    return camRig;
  }
}
