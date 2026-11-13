/**
 * Capa de Presentación - Espacio 3D: GLBObjects
 * Instancia y posiciona los modelos 3D (.glb) optimizados en la escena mediante GlbFlyweightCache,
 * incluyendo vehículos, mobiliario, personas y carcasas de cámaras con postes de montaje.
 */
import * as THREE from "three";
import { ProjectSceneState } from "@/domain/types";
import { glbFlyweightCache } from "@/infrastructure/three/GlbFlyweightCache";

export interface InstantiateGlbOptions {
  scene: ProjectSceneState;
  worldGroup: THREE.Group;
  cameraMeshesMap: Map<string, THREE.Object3D>;
  cancelledCheck: () => boolean;
}

export class GLBObjectsManager {
  public static async instantiateAll(opts: InstantiateGlbOptions): Promise<void> {
    const { scene, worldGroup, cameraMeshesMap, cancelledCheck } = opts;

    // 1. Objetos de escena (.glb)
    for (const obj of scene.objects) {
      const instance = await glbFlyweightCache.instantiateScaled(
        obj.glbUrl,
        obj.widthM,
        obj.heightM,
        obj.depthM
      );
      if (cancelledCheck()) return;
      instance.position.set(obj.xMeters, 0, obj.yMeters);
      instance.rotation.y = -(obj.rotationDeg * Math.PI) / 180;
      worldGroup.add(instance);
    }

    // 2. Carcasas y postes de montaje de cámaras (.glb)
    for (const cam of scene.cameras) {
      const camRig = new THREE.Group();
      const poleGeo = new THREE.CylinderGeometry(0.035, 0.045, cam.mountHeightM, 10);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(0, cam.mountHeightM / 2, 0);
      camRig.add(pole);

      const housing = await glbFlyweightCache.instantiateScaled(
        "/models/camera_unit.glb",
        0.22,
        0.18,
        0.32
      );
      if (cancelledCheck()) return;
      housing.position.set(0, cam.mountHeightM, 0);
      const panRad = (cam.panDeg * Math.PI) / 180;
      const tiltRad = (cam.tiltDeg * Math.PI) / 180;
      // Orientación local invariante ante traslaciones del worldGroup raíz
      const localEye = new THREE.Vector3(0, cam.mountHeightM, 0);
      const localTarget = new THREE.Vector3(
        Math.cos(tiltRad) * Math.cos(panRad) * 5,
        cam.mountHeightM - Math.sin(tiltRad) * 5,
        Math.cos(tiltRad) * Math.sin(panRad) * 5
      );
      const lookMat = new THREE.Matrix4().lookAt(
        localTarget,
        localEye,
        new THREE.Vector3(0, 1, 0)
      );
      housing.quaternion.setFromRotationMatrix(lookMat);
      camRig.position.set(cam.xMeters, 0, cam.yMeters);
      camRig.add(housing);
      worldGroup.add(camRig);
      cameraMeshesMap.set(cam.id, camRig);
    }
  }
}

export const GLBObjects = {
  instantiateAll: GLBObjectsManager.instantiateAll,
};

