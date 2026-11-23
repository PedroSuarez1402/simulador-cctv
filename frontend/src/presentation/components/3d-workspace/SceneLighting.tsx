/**
 * Capa de Presentación - Espacio 3D: SceneLighting
 * Administra la iluminación ambiental, luz direccional y modo nocturno infrarrojo (IR).
 */
import * as THREE from "three";

export interface LightingOptions {
  scene: THREE.Scene;
  ambientLight: THREE.AmbientLight;
  dirLight: THREE.DirectionalLight;
  nightIrMode: boolean;
  irRangeM?: number;
}

export class SceneLightingManager {
  public static applyLighting(opts: LightingOptions): void {
    const { scene, ambientLight, dirLight, nightIrMode, irRangeM } = opts;
    if (nightIrMode) {
      const irMax = Math.max(8, irRangeM || 30);
      scene.background = new THREE.Color(0x05100a);
      scene.fog = new THREE.Fog(0x05100a, irMax * 0.45, irMax * 1.35);
      ambientLight.color.setHex(0x86efac);
      ambientLight.intensity = 0.55;
      dirLight.color.setHex(0xbbf7d0);
      dirLight.intensity = 0.7;
    } else {
      scene.background = new THREE.Color(0x0b1220);
      scene.fog = null;
      ambientLight.color.setHex(0xffffff);
      ambientLight.intensity = 0.88;
      dirLight.color.setHex(0xf8fafc);
      dirLight.intensity = 1.15;
    }
  }
}

export const SceneLighting = {
  apply: SceneLightingManager.applyLighting,
};

