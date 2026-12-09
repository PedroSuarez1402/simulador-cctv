/**
 * Capa de Presentación: Hook useDetachedViewport
 * Responsabilidad Única (SRP): Gestionar el ciclo de vida de la ventana emergente
 * del visor 3D mediante useSyncExternalStore, monitoreando pagehide, beforeunload,
 * polling de popupRef.closed y mensajes del bus entre ventanas.
 */
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { withBasePath } from "@/infrastructure/config/appPaths";
import { openDetachedAppWindow } from "@/infrastructure/sync/DetachedWindowManager";
import { crossWindowSyncBus } from "@/infrastructure/sync/CrossWindowSyncBus";

interface DetachedStoreState {
  isDetached: boolean;
  popupRef: Window | null;
}

const storeState: DetachedStoreState = {
  isDetached: false,
  popupRef: null,
};

const storeListeners = new Set<() => void>();
let pollTimerId: number | null = null;

function emitStoreChange(): void {
  for (const listener of storeListeners) {
    listener();
  }
}

function stopPolling(): void {
  if (pollTimerId !== null && typeof window !== "undefined") {
    window.clearInterval(pollTimerId);
    pollTimerId = null;
  }
}

function markReattached(closePopupIfOpen: boolean): void {
  stopPolling();
  const popup = storeState.popupRef;
  storeState.popupRef = null;
  if (closePopupIfOpen && popup && !popup.closed) {
    try {
      popup.close();
    } catch {
      // Ignorar si el navegador bloquea close
    }
  }
  if (storeState.isDetached) {
    storeState.isDetached = false;
    emitStoreChange();
  }
}

function attachPopupLifecycleListeners(popup: Window): void {
  stopPolling();

  const attachUnloadListeners = () => {
    try {
      const handlePopupUnload = () => {
        // Verificar en microtask si realmente se cerró o si solo recargó
        window.setTimeout(() => {
          if (!storeState.popupRef || storeState.popupRef.closed) {
            markReattached(false);
          }
        }, 60);
      };
      popup.addEventListener("pagehide", handlePopupUnload);
      popup.addEventListener("beforeunload", handlePopupUnload);
    } catch {
      // Fallback al polling si el acceso al documento falla temporalmente
    }
  };

  try {
    popup.addEventListener("load", attachUnloadListeners, { once: true });
  } catch {
    // El polling ligero cubrirá el monitoreo de cierre
  }

  pollTimerId = window.setInterval(() => {
    const current = storeState.popupRef;
    if (!current || current.closed) {
      markReattached(false);
    }
  }, 400);
}

function subscribe(listener: () => void): () => void {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return storeState.isDetached;
}

function getServerSnapshot(): boolean {
  return false;
}

export interface UseDetachedViewportResult {
  isComponentDetached: boolean;
  openDetachedWindow: () => boolean;
  focusDetachedWindow: () => void;
  reattachComponent: () => void;
}

export function useDetachedViewport(
  userId?: string | number | null
): UseDetachedViewportResult {
  const isComponentDetached = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
  const prevUserIdRef = useRef<string | number | null | undefined>(userId);

  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      markReattached(true);
    }
  }, [userId]);

  // Escuchar señales de cierre o reacoplamiento emitidas desde la ventana secundaria
  useEffect(() => {
    return crossWindowSyncBus.subscribe((msg) => {
      if (msg.type === "DETACHED_CLOSED") {
        markReattached(false);
      } else if (msg.type === "REQUEST_REATTACH") {
        markReattached(true);
        if (typeof window !== "undefined") {
          window.focus();
        }
      }
    });
  }, []);

  const openDetachedWindow = useCallback((): boolean => {
    const existing = storeState.popupRef;
    if (existing && !existing.closed) {
      existing.focus();
      if (!storeState.isDetached) {
        storeState.isDetached = true;
        emitStoreChange();
      }
      return true;
    }

    const uidParam =
      userId !== null && userId !== undefined ? `?uid=${encodeURIComponent(String(userId))}` : "";
    const popup = openDetachedAppWindow({
      url: withBasePath(`/detached-3d${uidParam}`),
      windowName: `cctv_sim_detached_3d_${userId ?? "default"}`,
    });

    if (!popup) {
      return false;
    }

    storeState.popupRef = popup;
    storeState.isDetached = true;
    attachPopupLifecycleListeners(popup);
    emitStoreChange();
    return true;
  }, [userId]);

  const focusDetachedWindow = useCallback(() => {
    const popup = storeState.popupRef;
    if (!popup || popup.closed) {
      markReattached(false);
      return;
    }
    popup.focus();
  }, []);

  const reattachComponent = useCallback(() => {
    markReattached(true);
    if (typeof window !== "undefined") {
      window.focus();
    }
  }, []);

  return {
    isComponentDetached,
    openDetachedWindow,
    focusDetachedWindow,
    reattachComponent,
  };
}
