/**
 * Capa de Presentación - Espacio 3D: GLBObjects
 * Responsabilidad Única (SRP): Instanciar y posicionar los modelos 3D (.glb) del escenario
 * mediante GlbFlyweightCache (vehículos, mobiliario, personas) y delegar las carcasas
 * low-poly diferenciadas por categoría a CameraManager3D.
 */
import * as THREE from "three";
import { CameraCatalogItem, ProjectSceneState } from "@/domain/types";
import { toThreeRotationYRad } from "@/domain/geometry/SceneTransform3D";
import { glbFlyweightCache } from "@/infrastructure/three/GlbFlyweightCache";
import { CameraManager3D } from "./CameraManager3D";

export interface InstantiateGlbOptions {
  scene: ProjectSceneState;
  catalog?: CameraCatalogItem[];
  worldGroup: THREE.Group;
  cameraMeshesMap: Map<string, THREE.Object3D>;
  cancelledCheck: () => boolean;
}

export class GLBObjectsManager {
  public static async instantiateAll(opts: InstantiateGlbOptions): Promise<void> {
    const { scene, catalog, worldGroup, cameraMeshesMap, cancelledCheck } = opts;

    // 1. Carcasas low-poly corporativas diferenciadas por categoría (síncronas e inmediatas)
    for (const cam of scene.cameras) {
      if (cancelledCheck()) return;
      const camRig = CameraManager3D.createCategoryCameraRig(cam, catalog);
      worldGroup.add(camRig);
      cameraMeshesMap.set(cam.id, camRig);
    }

    // 2. Objetos de escena (.glb) desde GlbFlyweightCache
    for (const obj of scene.objects) {
      const instance = await glbFlyweightCache.instantiateScaled(
        obj.glbUrl,
        obj.widthM,
        obj.heightM,
        obj.depthM
      );
      if (cancelledCheck()) return;
      instance.position.set(obj.xMeters, 0, obj.yMeters);
      instance.rotation.y = toThreeRotationYRad(obj.rotationDeg);
      worldGroup.add(instance);
    }
  }
}

export const GLBObjects = {
  instantiateAll: GLBObjectsManager.instantiateAll,
};
