/**
 * Patrón Estructural: Flyweight (refactoring.guru/design-patterns/flyweight)
 * Comparte en memoria los buffers intrínsecos de geometría y materiales glTF 3D (.glb) para cualquier cantidad
 * de objetos de escena y carcasas de cámaras, clonando transformaciones extrínsecas ligeras
 * y aplicando normalización matemática de Bounding Box para encajar exactamente en las dimensiones físicas
 * (Ancho, Largo y Alto) preservando su relación de aspecto (aspect ratio) sin deformación.
 */
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { glbAssetStorage } from "./GlbAssetStorage";

export interface NormalizedPrototype {
  group: THREE.Group;
  rawSize: THREE.Vector3;
}

export interface GlbInspectionResult {
  rawWidth: number;
  rawHeight: number;
  rawDepth: number;
  naturalWidth: number;
  naturalHeight: number;
  naturalDepth: number;
}

export interface FittedMeshMetrics {
  shouldRotate90: boolean;
  uniformScale: number;
  renderedWidthM: number;
  renderedHeightM: number;
  renderedDepthM: number;
  limitingAxis: "width" | "height" | "depth" | null;
}

/**
 * Calcula las métricas reales de ajuste uniforme manteniendo la relación de aspecto
 * dentro del Bounding Box objetivo (widthM, heightM, depthM), indicando si algún eje
 * limita el crecimiento de la malla 3D.
 */
export function computeFittedMeshMetrics(
  rawSize: { x: number; y: number; z: number },
  widthM: number,
  heightM: number,
  depthM: number
): FittedMeshMetrics {
  const targetRatio = widthM / Math.max(0.01, depthM);
  const rawRatio = rawSize.x / Math.max(0.01, rawSize.z);

  const diffDirect = Math.abs(Math.log(rawRatio / targetRatio));
  const diffRotated = Math.abs(Math.log((1 / rawRatio) / targetRatio));
  const shouldRotate90 = diffRotated < diffDirect && diffDirect - diffRotated > 0.35;

  const effRawX = shouldRotate90 ? rawSize.z : rawSize.x;
  const effRawY = rawSize.y;
  const effRawZ = shouldRotate90 ? rawSize.x : rawSize.z;

  const scaleX = widthM / Math.max(0.001, effRawX);
  const scaleY = heightM / Math.max(0.001, effRawY);
  const scaleZ = depthM / Math.max(0.001, effRawZ);
  const uniformScale = Math.min(scaleX, scaleY, scaleZ);
  const maxScale = Math.max(scaleX, scaleY, scaleZ);

  let limitingAxis: "width" | "height" | "depth" | null = null;
  if (maxScale > uniformScale * 1.12) {
    if (uniformScale === scaleX) limitingAxis = "width";
    else if (uniformScale === scaleZ) limitingAxis = "depth";
    else limitingAxis = "height";
  }

  return {
    shouldRotate90,
    uniformScale,
    renderedWidthM: Number((effRawX * uniformScale).toFixed(2)),
    renderedHeightM: Number((effRawY * uniformScale).toFixed(2)),
    renderedDepthM: Number((effRawZ * uniformScale).toFixed(2)),
    limitingAxis,
  };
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

  private normalizeLoadedGltf(gltf: GLTF): NormalizedPrototype {
    const root = gltf.scene || new THREE.Group();
    root.updateMatrixWorld(true);

    // 1. Calcular Bounding Box original del modelo
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const wrapper = new THREE.Group();
    // 2. Centrar modelo en plano horizontal (X, Z = 0) y asentar base en el suelo (Y = 0)
    root.position.set(-center.x, -box.min.y, -center.z);

    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    wrapper.add(root);

    return {
      group: wrapper,
      rawSize: new THREE.Vector3(
        Math.max(0.01, size.x),
        Math.max(0.01, size.y),
        Math.max(0.01, size.z)
      ),
    };
  }

  private createFallbackPrototype(): NormalizedPrototype {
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
    return {
      group: fallbackGroup,
      rawSize: new THREE.Vector3(1, 1, 1),
    };
  }

  public loadPrototype(glbUrl: string): Promise<NormalizedPrototype> {
    const existing = this.cache.get(glbUrl);
    if (existing) return existing;

    const promise = (async (): Promise<NormalizedPrototype> => {
      if (glbAssetStorage.isIdbUri(glbUrl)) {
        const buffer = await glbAssetStorage.getGlbArrayBuffer(glbUrl);
        if (!buffer) {
          return this.createFallbackPrototype();
        }
        return new Promise<NormalizedPrototype>((resolve) => {
          this.getLoader().parse(
            buffer,
            "",
            (gltf) => resolve(this.normalizeLoadedGltf(gltf)),
            () => resolve(this.createFallbackPrototype())
          );
        });
      }

      return new Promise<NormalizedPrototype>((resolve) => {
        this.getLoader().load(
          glbUrl,
          (gltf) => resolve(this.normalizeLoadedGltf(gltf)),
          undefined,
          () => resolve(this.createFallbackPrototype())
        );
      });
    })();

    this.cache.set(glbUrl, promise);
    return promise;
  }

  /**
   * Instancia un modelo .glb escalado matemáticamente para encajar de forma exacta
   * en las dimensiones físicas objetivo (widthM, heightM, depthM) manteniendo su aspect ratio.
   */
  public async instantiateScaled(
    glbUrl: string,
    widthM: number,
    heightM: number,
    depthM: number
  ): Promise<THREE.Group> {
    const proto = await this.loadPrototype(glbUrl);

    const metrics = computeFittedMeshMetrics(proto.rawSize, widthM, heightM, depthM);

    const container = new THREE.Group();
    const instance = proto.group.clone(true);

    if (metrics.shouldRotate90) {
      instance.rotation.y = -Math.PI / 2;
    }

    instance.scale.set(metrics.uniformScale, metrics.uniformScale, metrics.uniformScale);
    container.add(instance);

    return container;
  }

  /**
   * Inspecciona un archivo .glb y obtiene su bounding box natural
   * normalizada a metros para sugerir o actualizar dimensiones automáticamente.
   */
  public async inspectGlb(glbUrl: string): Promise<GlbInspectionResult> {
    const proto = await this.loadPrototype(glbUrl);
    const rx = proto.rawSize.x;
    const ry = proto.rawSize.y;
    const rz = proto.rawSize.z;

    // Detección y corrección de unidades métricas
    let normFactor = 1.0;
    const maxDim = Math.max(rx, ry, rz);
    if (maxDim > 50) {
      // Exportado en milímetros (típico en CAD/Revit/SolidWorks: 4500mm -> 4.5m)
      normFactor = 0.001;
    } else if (maxDim < 0.1) {
      // Exportado en escala diminuta
      normFactor = 1.0 / maxDim;
    }

    const isLongAlongX = rx > rz * 1.3;
    const natW = Number(((isLongAlongX ? rz : rx) * normFactor).toFixed(2));
    const natH = Number((ry * normFactor).toFixed(2));
    const natD = Number(((isLongAlongX ? rx : rz) * normFactor).toFixed(2));

    return {
      rawWidth: rx,
      rawHeight: ry,
      rawDepth: rz,
      naturalWidth: Math.max(0.2, natW),
      naturalHeight: Math.max(0.2, natH),
      naturalDepth: Math.max(0.2, natD),
    };
  }
}

export const glbFlyweightCache = new GlbModelFlyweightFactory();
