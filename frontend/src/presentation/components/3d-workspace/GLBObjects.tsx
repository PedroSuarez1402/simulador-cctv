/**
 * Capa de Presentación - Espacio 3D: GLBObjects
 * Responsabilidad Única (SRP): Sincronizar de forma incremental las carcasas low-poly
 * de cámaras y las instancias de modelos 3D (.glb) desde GlbFlyweightCache evitando
 * reconstruir o clonar mallas sin cambios en escenas densas.
 */
import * as THREE from "three";
import {
  CameraCatalogItem,
  PlacedCamera,
  PlacedSceneObject,
  ProjectSceneState,
} from "@/domain/types";
import { toThreeRotationYRad } from "@/domain/geometry/SceneTransform3D";
import { resolveCameraCategory } from "@/domain/optics/CameraMetadataResolver";
import { glbFlyweightCache } from "@/infrastructure/three/GlbFlyweightCache";
import { disposeObject3D } from "@/infrastructure/three/ThreeDisposeHelper";
import type { SyncedGlbEntry } from "@/presentation/hooks/useThreeScene";
import { CameraManager3D } from "./CameraManager3D";

export const HIGH_DENSITY_SHADOW_THRESHOLD = 80;

export interface SyncCamerasOptions {
  cameras: PlacedCamera[];
  catalog?: CameraCatalogItem[];
  camerasGroup: THREE.Group;
  cameraMeshesMap: Map<string, THREE.Object3D>;
}

export interface SyncSceneObjectsOptions {
  objects: PlacedSceneObject[];
  objectsGroup: THREE.Group;
  objectMeshesMap: Map<string, SyncedGlbEntry>;
  cancelledCheck: () => boolean;
}

export interface InstantiateGlbOptions {
  scene: ProjectSceneState;
  catalog?: CameraCatalogItem[];
  worldGroup: THREE.Group;
  cameraMeshesMap: Map<string, THREE.Object3D>;
  cancelledCheck: () => boolean;
}

function setContainerCastShadow(container: THREE.Object3D, castShadow: boolean): void {
  container.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      (child as THREE.Mesh).castShadow = castShadow;
    }
  });
}

function buildGeometryKey(obj: PlacedSceneObject): string {
  return `${obj.glbUrl}|${obj.widthM}|${obj.heightM}|${obj.depthM}`;
}

export class GLBObjectsManager {
  public static syncCameras(opts: SyncCamerasOptions): void {
    const { cameras, catalog, camerasGroup, cameraMeshesMap } = opts;
    const activeIds = new Set(cameras.map((c) => c.id));

    for (const [cid, rig] of cameraMeshesMap.entries()) {
      if (!activeIds.has(cid)) {
        camerasGroup.remove(rig);
        disposeObject3D(rig);
        cameraMeshesMap.delete(cid);
      }
    }

    for (const cam of cameras) {
      const category = resolveCameraCategory(cam, catalog);
      const rigKey = `${category}|${cam.mountHeightM}|${cam.panDeg}|${cam.tiltDeg}`;
      const existingRig = cameraMeshesMap.get(cam.id);

      if (existingRig && existingRig.userData.cameraRigKey === rigKey) {
        existingRig.position.set(cam.xMeters, 0, cam.yMeters);
        continue;
      }

      if (existingRig) {
        camerasGroup.remove(existingRig);
        disposeObject3D(existingRig);
      }

      const camRig = CameraManager3D.createCategoryCameraRig(cam, catalog);
      camRig.userData.cameraRigKey = rigKey;
      camerasGroup.add(camRig);
      cameraMeshesMap.set(cam.id, camRig);
    }
  }

  public static async syncSceneObjects(opts: SyncSceneObjectsOptions): Promise<void> {
    const { objects, objectsGroup, objectMeshesMap, cancelledCheck } = opts;
    const shouldCastShadow = objects.length <= HIGH_DENSITY_SHADOW_THRESHOLD;
    const activeIds = new Set(objects.map((o) => o.id));

    // 1. Retirar objetos eliminados sin destruir geometrías compartidas del Flyweight
    for (const [id, entry] of objectMeshesMap.entries()) {
      if (!activeIds.has(id)) {
        objectsGroup.remove(entry.container);
        objectMeshesMap.delete(id);
      }
    }

    // 2. Actualizar en O(1) los existentes o encolar instanciación paralela de nuevos/redimensionados
    const pendingTasks: Array<Promise<void>> = [];

    for (const obj of objects) {
      const geometryKey = buildGeometryKey(obj);
      const existing = objectMeshesMap.get(obj.id);

      if (existing && existing.geometryKey === geometryKey) {
        existing.container.position.set(obj.xMeters, 0, obj.yMeters);
        existing.container.rotation.y = toThreeRotationYRad(obj.rotationDeg);
        if (existing.castShadow !== shouldCastShadow) {
          setContainerCastShadow(existing.container, shouldCastShadow);
          existing.castShadow = shouldCastShadow;
        }
        continue;
      }

      const task = glbFlyweightCache
        .instantiateScaled(obj.glbUrl, obj.widthM, obj.heightM, obj.depthM, {
          castShadow: shouldCastShadow,
        })
        .then((container) => {
          if (cancelledCheck()) return;

          const stale = objectMeshesMap.get(obj.id);
          if (stale) {
            objectsGroup.remove(stale.container);
          }

          container.position.set(obj.xMeters, 0, obj.yMeters);
          container.rotation.y = toThreeRotationYRad(obj.rotationDeg);
          objectsGroup.add(container);
          objectMeshesMap.set(obj.id, {
            container,
            geometryKey,
            castShadow: shouldCastShadow,
          });
        });

      pendingTasks.push(task);
    }

    if (pendingTasks.length > 0) {
      await Promise.all(pendingTasks);
    }
  }

  public static async instantiateAll(opts: InstantiateGlbOptions): Promise<void> {
    const { scene, catalog, worldGroup, cameraMeshesMap, cancelledCheck } = opts;
    const objectMeshesMap = new Map<string, SyncedGlbEntry>();
    GLBObjectsManager.syncCameras({
      cameras: scene.cameras,
      catalog,
      camerasGroup: worldGroup,
      cameraMeshesMap,
    });
    await GLBObjectsManager.syncSceneObjects({
      objects: scene.objects,
      objectsGroup: worldGroup,
      objectMeshesMap,
      cancelledCheck,
    });
  }
}

export const GLBObjects = {
  syncCameras: GLBObjectsManager.syncCameras,
  syncSceneObjects: GLBObjectsManager.syncSceneObjects,
  instantiateAll: GLBObjectsManager.instantiateAll,
};
