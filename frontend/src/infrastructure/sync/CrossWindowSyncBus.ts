/**
 * Capa de Infraestructura: Bus de Sincronización Entre Ventanas (Cross-Window Sync).
 * Responsabilidad Única (SRP): Transportar mensajes tipados entre la ventana principal
 * y ventanas emergentes desacopladas mediante canales BroadcastChannel aislados por
 * usuario SSO (`app_workspace_sync_sso_<id>`), con fallback en `storage` y control global `SESSION_CLEARED`.
 */
import {
  CameraCatalogItem,
  GlobalOffset3D,
  ProjectSceneState,
} from "@/domain/types";

export const WORKSPACE_SYNC_CHANNEL = "app_workspace_sync";
const AUTH_CONTROL_CHANNEL = "app_workspace_auth_control";
const AUTH_CONTROL_FALLBACK_KEY = "app_workspace_auth_control_fallback";
const MAX_SEEN_IDS = 300;

function generateUniqueId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export const TAB_ID: string =
  typeof window !== "undefined" ? generateUniqueId() : "server_ssr";

export interface SyncStatePayload {
  scene: ProjectSceneState;
  activePovCameraId: string | null;
  catalog?: CameraCatalogItem[];
}

export type WorkspaceSyncMessage = (
  | { type: "REQUEST_SYNC"; payload?: undefined }
  | { type: "SYNC_STATE"; payload: SyncStatePayload }
  | { type: "PATCH_GLOBAL_OFFSET_3D"; payload: Partial<GlobalOffset3D> }
  | { type: "RESET_GLOBAL_OFFSET_3D"; payload?: undefined }
  | { type: "SELECT_ACTIVE_CAMERA"; payload: { cameraId: string } }
  | { type: "DETACHED_CLOSED" | "REQUEST_REATTACH"; payload?: undefined }
  | { type: "CAPTURE_POVS_REQUEST"; payload: { requestId: string } }
  | { type: "CAPTURE_POVS_RESPONSE"; payload: { requestId: string; snapshots: Record<string, string> } }
  | { type: "SESSION_CLEARED"; payload: { previousUserId: string | null } }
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
  | { type: "CAPTURE_POVS_RESPONSE"; payload: { requestId: string; snapshots: Record<string, string> } }
  | { type: "SESSION_CLEARED"; payload: { previousUserId: string | null } };

type SyncListener = (message: WorkspaceSyncMessage) => void;

class CrossWindowSyncBusImpl {
  private scopedChannel: BroadcastChannel | null = null;
  private authControlChannel: BroadcastChannel | null = null;
  private listeners = new Set<SyncListener>();
  private seenMsgIds = new Set<string>();
  private seenQueue: string[] = [];
  private storageListenerAttached = false;
  private scopeUserId: string | null = null;
  private activeChannelName: string | null = null;

  public isSyncingFromRemote = false;

  public runWithRemoteSyncGuard(fn: () => void): void {
    this.isSyncingFromRemote = true;
    try {
      fn();
    } finally {
      this.isSyncingFromRemote = false;
    }
  }

  private getScopedChannelName(): string | null {
    return this.scopeUserId ? `${WORKSPACE_SYNC_CHANNEL}_sso_${this.scopeUserId}` : null;
  }

  private getScopedStorageFallbackKey(): string | null {
    return this.scopeUserId ? `app_workspace_sync_fallback_sso_${this.scopeUserId}` : null;
  }

  private reopenScopedChannel(): void {
    if (typeof window === "undefined") return;
    const nextChannelName = this.getScopedChannelName();
    if (this.activeChannelName === nextChannelName && (nextChannelName === null || this.scopedChannel)) {
      return;
    }
    if (this.scopedChannel) {
      try {
        this.scopedChannel.close();
      } catch {
        // Ignorar al cerrar canal previo
      }
      this.scopedChannel = null;
    }
    this.activeChannelName = nextChannelName;
    if (!nextChannelName || typeof BroadcastChannel === "undefined") return;

    try {
      this.scopedChannel = new BroadcastChannel(nextChannelName);
      this.scopedChannel.addEventListener("message", (event: MessageEvent) => {
        this.handleIncoming(event.data as WorkspaceSyncMessage);
      });
    } catch {
      this.scopedChannel = null;
    }
  }

  public setScopeUserId(userId: string | number | null | undefined): void {
    const normalized =
      userId !== null && userId !== undefined && String(userId).trim() !== ""
        ? String(userId).trim()
        : null;
    if (this.scopeUserId === normalized) {
      this.reopenScopedChannel();
      return;
    }
    this.scopeUserId = normalized;
    this.seenMsgIds.clear();
    this.seenQueue = [];
    this.reopenScopedChannel();
  }

  private ensureInitialized(): void {
    if (typeof window === "undefined") return;
    this.reopenScopedChannel();
    if (this.storageListenerAttached) return;
    this.storageListenerAttached = true;

    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.authControlChannel = new BroadcastChannel(AUTH_CONTROL_CHANNEL);
        this.authControlChannel.addEventListener("message", (event: MessageEvent) => {
          this.handleIncoming(event.data as WorkspaceSyncMessage);
        });
      } catch {
        this.authControlChannel = null;
      }
    }

    window.addEventListener("storage", this.handleStorageEvent);
  }

  private handleStorageEvent = (event: StorageEvent): void => {
    const scopedKey = this.getScopedStorageFallbackKey();
    const isRelevantKey =
      event.key === AUTH_CONTROL_FALLBACK_KEY || (scopedKey !== null && event.key === scopedKey);
    if (!isRelevantKey || !event.newValue) return;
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

    if (msg.type !== "SESSION_CLEARED") {
      if (!this.scopeUserId || !msg.ownerUserId || msg.ownerUserId !== this.scopeUserId) {
        return;
      }
    }

    if (this.seenMsgIds.has(msg.msgId)) return;
    this.markSeen(msg.msgId);
    for (const listener of this.listeners) {
      listener(msg);
    }
  }

  public broadcastSessionCleared(previousUserId: string | null): void {
    if (typeof window === "undefined") return;
    this.ensureInitialized();

    const envelope: WorkspaceSyncMessage = {
      type: "SESSION_CLEARED",
      payload: { previousUserId },
      msgId: generateUniqueId(),
      senderTabId: TAB_ID,
      ownerUserId: previousUserId,
      timestamp: Date.now(),
    };
    this.markSeen(envelope.msgId);

    if (this.authControlChannel) {
      try {
        this.authControlChannel.postMessage(envelope);
        return;
      } catch {
        // Continuar a fallback
      }
    }
    try {
      window.localStorage.setItem(AUTH_CONTROL_FALLBACK_KEY, JSON.stringify(envelope));
    } catch {
      // Ignorar cuota excedida
    }
  }

  public publish(message: OutgoingSyncMessage): void {
    if (typeof window === "undefined") return;
    if (message.type === "SESSION_CLEARED") {
      this.broadcastSessionCleared(message.payload.previousUserId);
      return;
    }
    if (!this.scopeUserId) return;
    this.ensureInitialized();

    const envelope = {
      ...message,
      msgId: generateUniqueId(),
      senderTabId: TAB_ID,
      ownerUserId: this.scopeUserId,
      timestamp: Date.now(),
    } as WorkspaceSyncMessage;

    this.markSeen(envelope.msgId);

    if (this.scopedChannel) {
      try {
        this.scopedChannel.postMessage(envelope);
        return;
      } catch {
        // Fallback a localStorage por usuario
      }
    }

    const fallbackKey = this.getScopedStorageFallbackKey();
    if (!fallbackKey) return;
    try {
      window.localStorage.setItem(fallbackKey, JSON.stringify(envelope));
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
