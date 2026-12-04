/**
 * Capa de Infraestructura - Three.js: GlbThumbnailGenerator
 * Responsabilidad Única (SRP): Generar miniaturas 2D (WebP/PNG ~10 KB) de modelos .glb
 * usando un único WebGLRenderer offscreen y cola FIFO serializada (concurrency = 1),
 * liberando inmediatamente geometrías/materiales/texturas de RAM/VRAM tras cada captura
 * y haciendo backfill automático al servidor para evitar futuras descargas de .glb.
 */
import * as THREE from "three";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { glbFlyweightCache } from "./GlbFlyweightCache";
import { disposeObject3D } from "./ThreeDisposeHelper";

export interface GlbThumbnailRequest {
  objectId?: string;
  glbUrl: string;
  widthM: number;
  heightM: number;
  depthM: number;
  allowServerBackfill?: boolean;
}

interface StoredThumbnailRecord {
  key: string;
  dataUrl: string;
  savedAt: number;
}

interface ThumbnailStudio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  grid: THREE.GridHelper;
}

const THUMB_WIDTH = 280;
const THUMB_HEIGHT = 176;
const DB_NAME = "cctv_sim_thumbnails";
const DB_VERSION = 1;
const STORE_NAME = "glb_thumbnails";

function buildCacheKey(req: GlbThumbnailRequest): string {
  const w = Number.isFinite(req.widthM) && req.widthM > 0 ? req.widthM : 1;
  const h = Number.isFinite(req.heightM) && req.heightM > 0 ? req.heightM : 1;
  const d = Number.isFinite(req.depthM) && req.depthM > 0 ? req.depthM : 1;
  return `v1|${req.glbUrl}|${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`;
}

class GlbThumbnailGeneratorService {
  private memoryCache = new Map<string, string>();
  private inFlight = new Map<string, Promise<string | null>>();
  private backfilledIds = new Set<string>();
  private dbPromise: Promise<IDBDatabase> | null = null;
  private studio: ThumbnailStudio | null = null;
  private studioFailed = false;
  private queueChain: Promise<void> = Promise.resolve();

  public getCachedSync(req: GlbThumbnailRequest): string | null {
    if (!req.glbUrl) return null;
    return this.memoryCache.get(buildCacheKey(req)) ?? null;
  }

  public getThumbnail(req: GlbThumbnailRequest): Promise<string | null> {
    if (!req.glbUrl || typeof window === "undefined") {
      return Promise.resolve(null);
    }

    const key = buildCacheKey(req);
    const cached = this.memoryCache.get(key);
    if (cached) {
      this.scheduleBackfillIfNeeded(req, cached);
      return Promise.resolve(cached);
    }

    const existingFlight = this.inFlight.get(key);
    if (existingFlight) return existingFlight;

    const taskPromise = this.resolveThumbnail(key, req).finally(() => {
      this.inFlight.delete(key);
    });

    this.inFlight.set(key, taskPromise);
    return taskPromise;
  }

  /**
   * Genera una miniatura en memoria directamente desde un .glb (ej. blob: local)
   * sin persistirla en IndexedDB y liberando los buffers 3D inmediatamente.
   */
  public generateEphemeralThumbnail(
    req: GlbThumbnailRequest
  ): Promise<string | null> {
    if (!req.glbUrl || typeof window === "undefined") {
      return Promise.resolve(null);
    }
    return this.enqueueRender(req);
  }

  private scheduleBackfillIfNeeded(
    req: GlbThumbnailRequest,
    dataUrl: string
  ): void {
    if (
      req.allowServerBackfill === false ||
      !req.objectId ||
      req.glbUrl.startsWith("blob:") ||
      this.backfilledIds.has(req.objectId)
    ) {
      return;
    }
    this.backfilledIds.add(req.objectId);
    void CctvApiFacade.persistSceneObjectThumbnail(req.objectId, dataUrl);
  }

  private async resolveThumbnail(
    key: string,
    req: GlbThumbnailRequest
  ): Promise<string | null> {
    const canPersistIdb = !req.glbUrl.startsWith("blob:");

    if (canPersistIdb) {
      const fromIdb = await this.readFromIdb(key);
      if (fromIdb) {
        this.memoryCache.set(key, fromIdb);
        this.scheduleBackfillIfNeeded(req, fromIdb);
        return fromIdb;
      }
    }

    const rendered = await this.enqueueRender(req);
    if (!rendered) return null;

    this.memoryCache.set(key, rendered);
    if (canPersistIdb) {
      void this.writeToIdb(key, rendered);
      this.scheduleBackfillIfNeeded(req, rendered);
    }
    return rendered;
  }

  private enqueueRender(req: GlbThumbnailRequest): Promise<string | null> {
    const run = async (): Promise<string | null> => {
      try {
        return await this.renderSingleThumbnail(req);
      } finally {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    };

    const result = this.queueChain.then(run, run);
    this.queueChain = result.then(
      () => undefined,
      () => undefined
    );
    return result;
  }

  private ensureStudio(): ThumbnailStudio | null {
    if (this.studio) return this.studio;
    if (this.studioFailed || typeof window === "undefined") return null;

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(1);
      renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0f172a);

      const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 1.0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.35);
      keyLight.position.set(5, 8, 6);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
      rimLight.position.set(-5, 4, -5);
      scene.add(rimLight);

      const grid = new THREE.GridHelper(10, 10, 0x334155, 0x1e293b);
      scene.add(grid);

      const camera = new THREE.PerspectiveCamera(
        38,
        THUMB_WIDTH / THUMB_HEIGHT,
        0.05,
        200
      );

      this.studio = { renderer, scene, camera, grid };
      return this.studio;
    } catch {
      this.studioFailed = true;
      return null;
    }
  }

  private async renderSingleThumbnail(
    req: GlbThumbnailRequest
  ): Promise<string | null> {
    const widthM = Number.isFinite(req.widthM) && req.widthM > 0 ? req.widthM : 1;
    const heightM = Number.isFinite(req.heightM) && req.heightM > 0 ? req.heightM : 1;
    const depthM = Number.isFinite(req.depthM) && req.depthM > 0 ? req.depthM : 1;

    const { container, isSharedClone } =
      await glbFlyweightCache.acquireForThumbnail(
        req.glbUrl,
        widthM,
        heightM,
        depthM
      );

    const studio = this.ensureStudio();
    if (!studio) {
      if (!isSharedClone) disposeObject3D(container);
      return null;
    }

    const { renderer, scene, camera, grid } = studio;

    const radius = Math.max(0.35, Math.hypot(widthM / 2, heightM / 2, depthM / 2));
    const vFovRad = (38 * Math.PI) / 360;
    const hFovRad = Math.atan(Math.tan(vFovRad) * (THUMB_WIDTH / THUMB_HEIGHT));
    const dist = (radius / Math.sin(Math.min(vFovRad, hFovRad))) * 0.92;

    const target = new THREE.Vector3(0, heightM * 0.48, 0);
    const dir = new THREE.Vector3(0.72, 0.46, 0.78).normalize();
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.near = Math.max(0.02, dist * 0.01);
    camera.far = Math.max(100, dist * 10);
    camera.lookAt(target);
    camera.updateProjectionMatrix();

    grid.scale.setScalar(Math.max(0.4, Math.max(widthM, depthM) * 0.25));

    scene.add(container);
    try {
      renderer.render(scene, camera);
      const webpUrl = renderer.domElement.toDataURL("image/webp", 0.82);
      if (webpUrl.startsWith("data:image/webp")) {
        return webpUrl;
      }
      return renderer.domElement.toDataURL("image/png");
    } catch {
      return null;
    } finally {
      scene.remove(container);
      if (!isSharedClone) {
        disposeObject3D(container);
      }
      renderer.renderLists.dispose();
    }
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      return Promise.reject(new Error("IndexedDB no disponible"));
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error("No se pudo abrir IndexedDB de miniaturas"));
      };
    });

    return this.dbPromise;
  }

  private async readFromIdb(key: string): Promise<string | null> {
    try {
      const db = await this.openDatabase();
      return await new Promise<string | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => {
          const rec = req.result as StoredThumbnailRecord | undefined;
          resolve(rec?.dataUrl ?? null);
        };
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  private async writeToIdb(key: string, dataUrl: string): Promise<void> {
    try {
      const db = await this.openDatabase();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const record: StoredThumbnailRecord = {
          key,
          dataUrl,
          savedAt: Date.now(),
        };
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignorar errores de cuota en IndexedDB; la caché en memoria sigue activa
    }
  }
}

export const glbThumbnailGenerator = new GlbThumbnailGeneratorService();
