/**
 * Capa de Presentación - Espacio 3D: EnvironmentMesh
 * Genera la malla del entorno 3D: plano del suelo calibrado con textura o rejilla,
 * y extrusión geométrica de muros opacos y vidrios físicos transparentes.
 */
import * as THREE from "three";
import { ProjectSceneState, WallType } from "@/domain/types";
import { resolveWallShape } from "@/domain/geometry/WallShapeGeometry";
import {
  computeFloorplanCenter3D,
  computeWorldGroupOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import { disposeObject3D } from "@/infrastructure/three/ThreeDisposeHelper";
import { resolveFloorplanAssetUrl } from "@/infrastructure/floorplan/FloorplanAssetUtils";

export interface BuildEnvironmentOptions {
  scene: ProjectSceneState;
  worldGroup: THREE.Group;
  targetGroup?: THREE.Group;
  cancelledCheck: () => boolean;
}

function createWallMaterial(wallType: WallType): THREE.Material {
  if (wallType === "vidrio") {
    return new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      roughness: 0.12,
      metalness: 0.1,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.78,
    metalness: 0.08,
  });
}

function createWallGeometryMesh(
  wall: ProjectSceneState["walls"][number]
): THREE.Mesh | null {
  const resolved = resolveWallShape(wall);
  const h = Math.max(0.1, resolved.heightM);
  const mat = createWallMaterial(wall.wallType);

  if (resolved.shapeType === "rect") {
    const geo = new THREE.BoxGeometry(resolved.width, h, resolved.depth);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(resolved.cx, h / 2, resolved.cy);
    return mesh;
  }

  if (resolved.shapeType === "cyl") {
    const geo = new THREE.CylinderGeometry(
      resolved.radius,
      resolved.radius,
      h,
      32
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(resolved.cx, h / 2, resolved.cy);
    return mesh;
  }

  if (resolved.shapeType === "poly") {
    if (resolved.points.length < 3) return null;
    const shape = new THREE.Shape();
    const [p0x, p0y] = resolved.points[0];
    shape.moveTo(p0x - resolved.cx, -(p0y - resolved.cy));
    for (let i = 1; i < resolved.points.length; i++) {
      const [px, py] = resolved.points[i];
      shape.lineTo(px - resolved.cx, -(py - resolved.cy));
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: false,
    });
    // Rota plano XY de ExtrudeGeometry al plano XZ del piso extruyendo +Y hacia arriba
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(resolved.cx, 0, resolved.cy);
    return mesh;
  }

  const dx = resolved.x2 - resolved.x1;
  const dz = resolved.y2 - resolved.y1;
  const length = Math.hypot(dx, dz);
  if (length < 0.05) return null;

  const geo = new THREE.BoxGeometry(length, h, resolved.thicknessM || 0.18);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(resolved.cx, h / 2, resolved.cy);
  mesh.rotation.y = -Math.atan2(dz, dx);
  return mesh;
}

export class EnvironmentMeshBuilder {
  public static build(opts: BuildEnvironmentOptions): void {
    const { scene, worldGroup, targetGroup, cancelledCheck } = opts;
    const destGroup = targetGroup ?? worldGroup;
    disposeObject3D(destGroup);
    destGroup.clear();

    const { planWidthM: planW, planDepthM: planD } = computeFloorplanCenter3D(
      scene.floorPlan
    );
    const worldOffset = computeWorldGroupOffset3D(
      scene.floorPlan,
      scene.globalOffset3D
    );

    // Auto-centrar el grupo raíz en el origen (0,0,0) + desfase manual
    worldGroup.position.set(worldOffset.x, worldOffset.y, worldOffset.z);

    // 1. Plano de suelo calibrado (posición local; worldGroup centra el conjunto en 0,0,0)
    const groundGeo = new THREE.PlaneGeometry(planW, planD);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.9,
      metalness: 0.05,
    });
    const resolvedFloorplanUrl = resolveFloorplanAssetUrl(scene.floorPlan.dataUrl);
    if (resolvedFloorplanUrl) {
      const texLoader = new THREE.TextureLoader();
      if (!resolvedFloorplanUrl.startsWith("data:")) {
        texLoader.setCrossOrigin("anonymous");
      }
      texLoader.load(resolvedFloorplanUrl, (tex) => {
        if (cancelledCheck()) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        groundMat.map = tex;
        groundMat.color.setHex(0xffffff);
        groundMat.needsUpdate = true;
      });
    }
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(planW / 2, 0, planD / 2);
    groundMesh.receiveShadow = true;
    destGroup.add(groundMesh);

    // 2. Muros y volúmenes arquitectónicos ('muro' concreto vs 'vidrio' translúcido)
    for (const w of scene.walls) {
      const wallMesh = createWallGeometryMesh(w);
      if (!wallMesh) continue;
      wallMesh.castShadow = w.wallType !== "vidrio";
      wallMesh.receiveShadow = true;
      destGroup.add(wallMesh);
    }
  }
}

export const EnvironmentMesh = {
  build: EnvironmentMeshBuilder.build,
};

