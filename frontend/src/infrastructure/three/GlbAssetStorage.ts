/**
 * Capa de Infraestructura: Almacenamiento Persistente de Modelos .glb en IndexedDB.
 * Responsabilidad Única (SRP): Guardar y recuperar binarios .glb personalizados
 * entre recargas del navegador (F5) y ventanas desacopladas del mismo origen,
 * evitando URLs efímeras blob: y sin saturar la cuota de localStorage.
 */

const DB_NAME = "cctv_sim_assets";
const DB_VERSION = 1;
const STORE_NAME = "glb_binaries";
export const IDB_GLB_PREFIX = "idb-glb://";

interface StoredGlbRecord {
  key: string;
  name: string;
  buffer: ArrayBuffer;
  savedAt: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Error leyendo archivo .glb"));
    reader.readAsDataURL(file);
  });
}

class GlbAssetStorageImpl {
  private dbPromise: Promise<IDBDatabase> | null = null;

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
        reject(req.error ?? new Error("No se pudo abrir IndexedDB"));
      };
    });

    return this.dbPromise;
  }

  public isIdbUri(uri?: string | null): boolean {
    return Boolean(uri && uri.startsWith(IDB_GLB_PREFIX));
  }

  /**
   * Guarda un archivo .glb en IndexedDB y retorna un URI persistente `idb-glb://...`.
   * Si IndexedDB no está disponible, usa Data URL base64 como respaldo.
   */
  public async saveGlbFile(file: File): Promise<string> {
    const key = `${IDB_GLB_PREFIX}${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    try {
      const buffer = await file.arrayBuffer();
      const db = await this.openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const record: StoredGlbRecord = {
          key,
          name: file.name,
          buffer,
          savedAt: Date.now(),
        };
        store.put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("Error guardando .glb en IndexedDB"));
      });
      return key;
    } catch {
      return readFileAsDataUrl(file);
    }
  }

  /**
   * Recupera el binario ArrayBuffer de un URI `idb-glb://...` almacenado en IndexedDB.
   */
  public async getGlbArrayBuffer(uri: string): Promise<ArrayBuffer | null> {
    if (!this.isIdbUri(uri)) return null;
    try {
      const db = await this.openDatabase();
      return await new Promise<ArrayBuffer | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(uri);
        req.onsuccess = () => {
          const rec = req.result as StoredGlbRecord | undefined;
          resolve(rec?.buffer ?? null);
        };
        req.onerror = () => reject(req.error ?? new Error("Error leyendo .glb desde IndexedDB"));
      });
    } catch {
      return null;
    }
  }
}

export const glbAssetStorage = new GlbAssetStorageImpl();
