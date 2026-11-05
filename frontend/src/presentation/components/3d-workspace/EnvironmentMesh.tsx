/**
 * Capa de Presentación - Espacio 3D: EnvironmentMesh
 * Genera la malla del entorno 3D: plano del suelo calibrado con textura o rejilla,
 * y extrusión geométrica de muros opacos y vidrios físicos transparentes.
 */
import * as THREE from "three";
import { ProjectSceneState } from "@/domain/types";

export interface BuildEnvironmentOptions {
  scene: ProjectSceneState;
  worldGroup: THREE.Group;
  cancelledCheck: () => boolean;
}

export class EnvironmentMeshBuilder {
  public static build(opts: BuildEnvironmentOptions): void {
    const { scene, worldGroup, cancelledCheck } = opts;
    const scale = scene.floorPlan.scalePxPerMeter || 25;
    const planW = (scene.floorPlan.widthPx || 1200) / scale;
    const planD = (scene.floorPlan.heightPx || 750) / scale;

    // 1. Plano de suelo calibrado
    const groundGeo = new THREE.PlaneGeometry(planW, planD);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.9,
      metalness: 0.05,
    });
    if (scene.floorPlan.dataUrl) {
      const texLoader = new THREE.TextureLoader();
      texLoader.load(scene.floorPlan.dataUrl, (tex) => {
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
    worldGroup.add(groundMesh);

    // Rejilla de referencia
    const grid = new THREE.GridHelper(Math.max(planW, planD) * 1.4, 28, 0x334155, 0x1e293b);
    grid.position.set(planW / 2, -0.01, planD / 2);
    worldGroup.add(grid);

    // 2. Muros arquitectónicos ('muro' concreto vs 'vidrio' translúcido)
    for (const w of scene.walls) {
      const dx = w.x2Meters - w.x1Meters;
      const dz = w.y2Meters - w.y1Meters;
      const length = Math.hypot(dx, dz);
      if (length < 0.05) continue;

      const wallGeo = new THREE.BoxGeometry(length, w.heightM, w.thicknessM || 0.18);
      const wallMat =
        w.wallType === "vidrio"
          ? new THREE.MeshPhysicalMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.34,
              roughness: 0.12,
              metalness: 0.1,
            })
          : new THREE.MeshStandardMaterial({
              color: 0xcbd5e1,
              roughness: 0.78,
              metalness: 0.08,
            });

      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.position.set(
        (w.x1Meters + w.x2Meters) / 2,
        w.heightM / 2,
        (w.y1Meters + w.y2Meters) / 2
      );
      wallMesh.rotation.y = -Math.atan2(dz, dx);
      wallMesh.castShadow = w.wallType !== "vidrio";
      wallMesh.receiveShadow = true;
      worldGroup.add(wallMesh);
    }
  }
}

export const EnvironmentMesh = {
  build: EnvironmentMeshBuilder.build,
};

