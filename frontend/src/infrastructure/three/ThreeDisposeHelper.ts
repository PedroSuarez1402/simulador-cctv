/**
 * Capa de Infraestructura - Three.js: ThreeDisposeHelper
 * Responsabilidad Única (SRP): Liberar recursivamente de RAM y VRAM todas las geometrías,
 * materiales y texturas asociadas a un grafo THREE.Object3D tras renders efímeros o evicción.
 */
import * as THREE from "three";

function disposeMaterialAndTextures(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (value && typeof value === "object" && (value as THREE.Texture).isTexture) {
      (value as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

export function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (const mat of mesh.material) {
          disposeMaterialAndTextures(mat);
        }
      } else {
        disposeMaterialAndTextures(mesh.material);
      }
    }
  });
}
