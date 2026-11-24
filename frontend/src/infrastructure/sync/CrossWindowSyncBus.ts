/**
 * Capa de Infraestructura: Bus de Sincronización Entre Ventanas (Cross-Window Sync).
 * Responsabilidad Única (SRP): Transportar mensajes tipados entre la ventana principal
 * y ventanas emergentes desacopladas mediante BroadcastChannel('app_workspace_sync')
 * con respaldo en evento nativo 'storage', deduplicación por msgId y control de eco (TAB_ID).
 */
import {
  CameraCatalogItem,
  GlobalOffset3D,
  ProjectSceneState,
} from "@/domain/types";

export const WORKSPACE_SYNC_CHANNEL = "app_workspace_sync";
const STORAGE_FALLBACK_KEY = "app_workspace_sync_fallback";
const MAX_SEEN_IDS = 300;

function generateUniqueId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Identificador único por pestaña/ventana para evitar bucles de eco. */
export const TAB_ID: string =
  typeof window !== "undefined" ? generateUniqueId() : "server_ssr";

export interface SyncStatePayload {
  scene: ProjectSceneState;
  activePovCameraId: string | null;
  catalog?: CameraCatalogItem[];
}

export type WorkspaceSyncMessage = (
  | {
      type: "REQUEST_SYNC";
      payload?: undefined;
    }
  | {
      type: "SYNC_STATE";
      payload: SyncStatePayload;
    }
  | {
      type: "PATCH_GLOBAL_OFFSET_3D";
      payload: Partial<GlobalOffset3D>;
    }
  | {
      type: "RESET_GLOBAL_OFFSET_3D";
      payload?: undefined;
    }
  | {
      type: "SELECT_ACTIVE_CAMERA";
      payload: { cameraId: string };
    }
  | {
      type: "DETACHED_CLOSED" | "REQUEST_REATTACH";
      payload?: undefined;
    }
  | {
      type: "CAPTURE_POVS_REQUEST";
      payload: { requestId: string };
    }
  | {
      type: "CAPTURE_POVS_RESPONSE";
      payload: { requestId: string; snapshots: Record<string, string> };
    }
) & {
  msgId: string;
  senderTabId: string;
  ownerUserId?: string | null;
  timestamp: number;
};

export type OutgoingSyncMessage =
  | { type: "REQUEST_SYNC"; payload?: undefined }
  | { type: "SYNC_STATE"; payload: SyncStatePayload }
  | { type: "PATCH_GLOBAL_OFFSET_3D"; payload: Partial<GlobalOffset3D> }
  | { type: "RESET_GLOBAL_OFFSET_3D"; payload?: undefined }
  | { type: "SELECT_ACTIVE_CAMERA"; payload: { cameraId: string } }
  | { type: "DETACHED_CLOSED" | "REQUEST_REATTACH"; payload?: undefined }
  | { type: "CAPTURE_POVS_REQUEST"; payload: { requestId: string } }
  | {
      type: "CAPTURE_POVS_RESPONSE";
      payload: { requestId: string; snapshots: Record<string, string> };
    };

type SyncListener = (message: WorkspaceSyncMessage) => void;

class CrossWindowSyncBusImpl {
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<SyncListener>();
  private seenMsgIds = new Set<string>();
  private seenQueue: string[] = [];
  private isListening = false;
  private scopeUserId: string | null = null;

  /**
   * Define el ID del usuario propietario de esta ventana para aislar la sincronización
   * multi-monitor entre distintos perfiles abiertos en pestañas del mismo navegador.
   */
  public setScopeUserId(userId: string | number | null | undefined): void {
    this.scopeUserId =
      userId !== null && userId !== undefined && String(userId).trim() !== ""
        ? String(userId).trim()
        : null;
  }

  /**
   * Bandera de protección para hidratar el estado en memoria sin disparar
   * recálculos ni peticiones HTTP o re-emisiones redundantes hacia otras ventanas.
   */
  public isSyncingFromRemote = false;

  public runWithRemoteSyncGuard(fn: () => void): void {
    this.isSyncingFromRemote = true;
    try {
      fn();
    } finally {
      this.isSyncingFromRemote = false;
    }
  }

  private ensureInitialized(): void {
    if (typeof window === "undefined" || this.isListening) return;
    this.isListening = true;

    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.channel = new BroadcastChannel(WORKSPACE_SYNC_CHANNEL);
        this.channel.addEventListener("message", (event: MessageEvent) => {
          this.handleIncoming(event.data as WorkspaceSyncMessage);
        });
      } catch {
        this.channel = null;
      }
    }

    window.addEventListener("storage", this.handleStorageEvent);
  }

  private handleStorageEvent = (event: StorageEvent): void => {
    if (event.key !== STORAGE_FALLBACK_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue) as WorkspaceSyncMessage;
      this.handleIncoming(parsed);
    } catch {
      // Ignorar payloads malformados
    }
  };

  private markSeen(msgId: string): void {
    this.seenMsgIds.add(msgId);
    this.seenQueue.push(msgId);
    if (this.seenQueue.length > MAX_SEEN_IDS) {
      const oldest = this.seenQueue.shift();
      if (oldest) this.seenMsgIds.delete(oldest);
    }
  }

  private handleIncoming(msg: WorkspaceSyncMessage | null | undefined): void {
    if (!msg || typeof msg !== "object" || !msg.msgId || !msg.type) return;
    if (msg.senderTabId === TAB_ID) return;
    // Ignorar mensajes pertenecientes explícitamente a otro usuario autenticado en otra pestaña
    if (this.scopeUserId && msg.ownerUserId && msg.ownerUserId !== this.scopeUserId) {
      return;
    }
    if (this.seenMsgIds.has(msg.msgId)) return;

    this.markSeen(msg.msgId);
    for (const listener of this.listeners) {
      listener(msg);
    }
  }

  public publish(message: OutgoingSyncMessage): void {
    if (typeof window === "undefined") return;
    this.ensureInitialized();

    const envelope = {
      ...message,
      msgId: generateUniqueId(),
      senderTabId: TAB_ID,
      ownerUserId: this.scopeUserId,
      timestamp: Date.now(),
    } as WorkspaceSyncMessage;

    this.markSeen(envelope.msgId);

    if (this.channel) {
      try {
        this.channel.postMessage(envelope);
        return;
      } catch {
        // Continuar hacia fallback de storage si BroadcastChannel falla (p. ej. clonación)
      }
    }

    try {
      window.localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(envelope));
    } catch {
      // Ignorar si localStorage está lleno o restringido
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.ensureInitialized();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const crossWindowSyncBus = new CrossWindowSyncBusImpl();
