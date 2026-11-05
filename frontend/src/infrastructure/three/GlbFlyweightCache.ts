/**
 * Patrón Estructural: Flyweight (refactoring.guru/design-patterns/flyweight)
 * Comparte en memoria los buffers intrínsecos de geometría y materiales glTF 3D (.glb) para cualquier cantidad
 * de objetos de escena y carcasas de cámaras, clonando únicamente las transformaciones extrínsecas ligeras
 * (posición, rotación y dimensiones métricas reales ancho x alto x profundidad en metros).
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

interface NormalizedPrototype {
  group: THREE.Group;
  rawSize: THREE.Vector3;
}

class GlbModelFlyweightFactory {
  private loader: GLTFLoader | null = null;
  private cache = new Map<string, Promise<NormalizedPrototype>>();

  private getLoader(): GLTFLoader {
    if (!this.loader) {
      this.loader = new GLTFLoader();
    }
    return this.loader;
  }

  private loadPrototype(glbUrl: string): Promise<NormalizedPrototype> {
    const existing = this.cache.get(glbUrl);
    if (existing) return existing;

    const promise = new Promise<NormalizedPrototype>((resolve) => {
      this.getLoader().load(
        glbUrl,
        (gltf) => {
          const root = gltf.scene || new THREE.Group();
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const wrapper = new THREE.Group();
          // Shift child so XZ center is (0,0) and bottom rests cleanly on y = 0
          root.position.set(-center.x, -box.min.y, -center.z);
          root.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          wrapper.add(root);

          resolve({
            group: wrapper,
            rawSize: new THREE.Vector3(
              Math.max(0.05, size.x),
              Math.max(0.05, size.y),
              Math.max(0.05, size.z)
            ),
          });
        },
        undefined,
        () => {
          // Clean procedural fallback box if custom URL fails to load
          const fallbackGroup = new THREE.Group();
          const geom = new THREE.BoxGeometry(1, 1, 1);
          const mat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            roughness: 0.55,
            metalness: 0.15,
          });
          const mesh = new THREE.Mesh(geom, mat);
          mesh.position.y = 0.5;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          fallbackGroup.add(mesh);
          resolve({
            group: fallbackGroup,
            rawSize: new THREE.Vector3(1, 1, 1),
          });
        }
      );
    });

    this.cache.set(glbUrl, promise);
    return promise;
  }

  public async instantiateScaled(
    glbUrl: string,
    widthM: number,
    heightM: number,
    depthM: number
  ): Promise<THREE.Group> {
    const proto = await this.loadPrototype(glbUrl);
    const instance = proto.group.clone(true);
    instance.scale.set(
      widthM / proto.rawSize.x,
      heightM / proto.rawSize.y,
      depthM / proto.rawSize.z
    );
    return instance;
  }
}

export const glbFlyweightCache = new GlbModelFlyweightFactory();
