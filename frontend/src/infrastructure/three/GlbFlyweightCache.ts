/**
 * Patrón Estructural: Flyweight (refactoring.guru/design-patterns/flyweight)
 * Comparte en memoria los buffers intrínsecos de geometría y materiales glTF 3D (.glb) para cualquier cantidad
 * de objetos de escena y carcasas de cámaras, clonando transformaciones extrínsecas ligeras
 * y aplicando escalado exacto independiente por eje (X, Y, Z) y alineación milimétrica al centro y piso (Y = 0)
 * para encajar al 100% en las dimensiones físicas reales (Ancho, Largo y Alto).
 */
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { glbAssetStorage } from "./GlbAssetStorage";
import { withBasePath } from "@/infrastructure/config/appPaths";
import { disposeObject3D } from "./ThreeDisposeHelper";

export interface NormalizedPrototype {
  group: THREE.Group;
  rawSize: THREE.Vector3;
}

export interface InstantiateGlbOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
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
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  renderedWidthM: number;
  renderedHeightM: number;
  renderedDepthM: number;
}

/**
 * Calcula los factores de escala independientes por eje (X, Y, Z) para ajustar exactamente
 * la malla 3D al Bounding Box físico objetivo (widthM, heightM, depthM), protegiendo contra
 * división por cero y conservando la alineación automática del eje longitudinal.
 */
export function computeFittedMeshMetrics(
  rawSize: { x: number; y: number; z: number },
  widthM: number,
  heightM: number,
  depthM: number
): FittedMeshMetrics {
  const safeWidthM = Number.isFinite(widthM) && widthM > 0 ? widthM : 1;
  const safeHeightM = Number.isFinite(heightM) && heightM > 0 ? heightM : 1;
  const safeDepthM = Number.isFinite(depthM) && depthM > 0 ? depthM : 1;

  const canCompareHoriz = rawSize.x > 1e-6 && rawSize.z > 1e-6;
  let shouldRotate90 = false;
  if (canCompareHoriz) {
    const targetRatio = safeWidthM / Math.max(0.01, safeDepthM);
    const rawRatio = rawSize.x / rawSize.z;
    const diffDirect = Math.abs(Math.log(rawRatio / targetRatio));
    const diffRotated = Math.abs(Math.log((1 / rawRatio) / targetRatio));
    shouldRotate90 = diffRotated < diffDirect && diffDirect - diffRotated > 0.35;
  }

  const effRawX = shouldRotate90 ? rawSize.z : rawSize.x;
  const effRawY = rawSize.y;
  const effRawZ = shouldRotate90 ? rawSize.x : rawSize.z;

  const scaleX = effRawX > 1e-6 ? safeWidthM / effRawX : 1;
  const scaleY = effRawY > 1e-6 ? safeHeightM / effRawY : 1;
  const scaleZ = effRawZ > 1e-6 ? safeDepthM / effRawZ : 1;

  return {
    shouldRotate90,
    scaleX,
    scaleY,
    scaleZ,
    renderedWidthM: Number((effRawX > 1e-6 ? effRawX * scaleX : safeWidthM).toFixed(2)),
    renderedHeightM: Number((effRawY > 1e-6 ? effRawY * scaleY : safeHeightM).toFixed(2)),
    renderedDepthM: Number((effRawZ > 1e-6 ? effRawZ * scaleZ : safeDepthM).toFixed(2)),
  };
}

class GlbModelFlyweightFactory {
  private loader: GLTFLoader | null = null;
  private cache = new Map<string, Promise<NormalizedPrototype>>();

  private createConfiguredLoader(): GLTFLoader {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    return loader;
  }

  private getLoader(): GLTFLoader {
    if (!this.loader) {
      this.loader = this.createConfiguredLoader();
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
        Number.isFinite(size.x) && size.x > 0 ? size.x : 0,
        Number.isFinite(size.y) && size.y > 0 ? size.y : 0,
        Number.isFinite(size.z) && size.z > 0 ? size.z : 0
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

  private async loadRawPrototype(
    glbUrl: string,
    loader: GLTFLoader
  ): Promise<NormalizedPrototype> {
    if (glbAssetStorage.isIdbUri(glbUrl)) {
      const buffer = await glbAssetStorage.getGlbArrayBuffer(glbUrl);
      if (!buffer) {
        return this.createFallbackPrototype();
      }
      return new Promise<NormalizedPrototype>((resolve) => {
        loader.parse(
          buffer,
          "",
          (gltf) => resolve(this.normalizeLoadedGltf(gltf)),
          () => resolve(this.createFallbackPrototype())
        );
      });
    }

    const fetchUrl = glbUrl.startsWith("/") ? withBasePath(glbUrl) : glbUrl;
    return new Promise<NormalizedPrototype>((resolve) => {
      loader.load(
        fetchUrl,
        (gltf) => resolve(this.normalizeLoadedGltf(gltf)),
        undefined,
        () => resolve(this.createFallbackPrototype())
      );
    });
  }

  private buildFittedContainer(
    proto: NormalizedPrototype,
    widthM: number,
    heightM: number,
    depthM: number,
    cloneFromPrototype: boolean,
    options?: InstantiateGlbOptions
  ): THREE.Group {
    const metrics = computeFittedMeshMetrics(proto.rawSize, widthM, heightM, depthM);

    const alignedGroup = new THREE.Group();
    const instance = cloneFromPrototype ? proto.group.clone(true) : proto.group;

    if (metrics.shouldRotate90) {
      instance.rotation.y = -Math.PI / 2;
    }

    if (options && (options.castShadow !== undefined || options.receiveShadow !== undefined)) {
      instance.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (options.castShadow !== undefined) mesh.castShadow = options.castShadow;
          if (options.receiveShadow !== undefined) mesh.receiveShadow = options.receiveShadow;
        }
      });
    }

    alignedGroup.add(instance);
    alignedGroup.scale.set(metrics.scaleX, metrics.scaleY, metrics.scaleZ);

    const container = new THREE.Group();
    container.add(alignedGroup);
    return container;
  }

  public hasCachedPrototype(glbUrl: string): boolean {
    return this.cache.has(glbUrl);
  }

  public evict(glbUrl: string): void {
    const pending = this.cache.get(glbUrl);
    if (!pending) return;
    this.cache.delete(glbUrl);
    void pending
      .then((proto) => {
        disposeObject3D(proto.group);
      })
      .catch(() => undefined);
  }

  public loadPrototype(glbUrl: string): Promise<NormalizedPrototype> {
    const existing = this.cache.get(glbUrl);
    if (existing) return existing;

    const promise = this.loadRawPrototype(glbUrl, this.getLoader());
    this.cache.set(glbUrl, promise);
    return promise;
  }

  /**
   * Instancia un modelo .glb aplicando escalado independiente por eje (X, Y, Z)
   * y alineación exacta tras escalar al centro horizontal (X, Z) y piso (Y = 0)
   * para encajar al 100% en las dimensiones físicas objetivo (widthM, heightM, depthM).
   */
  public async instantiateScaled(
    glbUrl: string,
    widthM: number,
    heightM: number,
    depthM: number,
    options?: InstantiateGlbOptions
  ): Promise<THREE.Group> {
    const proto = await this.loadPrototype(glbUrl);
    return this.buildFittedContainer(proto, widthM, heightM, depthM, true, options);
  }

  /**
   * Carga una instancia para captura de miniatura: reutiliza la caché Flyweight si ya está
   * cargada para la escena 3D activa, o carga de forma efímera sin retener geometrías/texturas en RAM.
   */
  public async acquireForThumbnail(
    glbUrl: string,
    widthM: number,
    heightM: number,
    depthM: number
  ): Promise<{ container: THREE.Group; isSharedClone: boolean }> {
    if (this.cache.has(glbUrl)) {
      const proto = await this.loadPrototype(glbUrl);
      return {
        container: this.buildFittedContainer(proto, widthM, heightM, depthM, true),
        isSharedClone: true,
      };
    }

    const ephemeralLoader = this.createConfiguredLoader();
    const proto = await this.loadRawPrototype(glbUrl, ephemeralLoader);
    return {
      container: this.buildFittedContainer(proto, widthM, heightM, depthM, false),
      isSharedClone: false,
    };
  }

  /**
   * Inspecciona un archivo .glb y obtiene su bounding box natural
   * normalizada a metros para sugerir o actualizar dimensiones automáticamente.
   */
  public async inspectGlb(glbUrl: string): Promise<GlbInspectionResult> {
    const proto = await this.loadPrototype(glbUrl);
    const rx = proto.rawSize.x > 1e-6 ? proto.rawSize.x : 1;
    const ry = proto.rawSize.y > 1e-6 ? proto.rawSize.y : 1;
    const rz = proto.rawSize.z > 1e-6 ? proto.rawSize.z : 1;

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
