/**
 * Capa de Presentación: Hook useWorkspaceWindowSync
 * Responsabilidad Única (SRP): Mantener sincronizado en tiempo real el estado
 * de la escena entre la ventana principal (host) y la ventana desacoplada,
 * usando la bandera isSyncingFromRemote para evitar bucles de eco y recálculos HTTP.
 */
import { useCallback, useEffect, useRef } from "react";
import {
  CameraCatalogItem,
  GlobalOffset3D,
  ProjectSceneState,
} from "@/domain/types";
import { crossWindowSyncBus } from "@/infrastructure/sync/CrossWindowSyncBus";

export interface UseWorkspaceWindowSyncOptions {
  userId?: string | number | null;
  scene: ProjectSceneState;
  catalog?: CameraCatalogItem[];
  activePovCameraId: string | null;
  isComponentDetached: boolean;
  setActivePovCameraId: (id: string | null) => void;
  onUpdateGlobalOffset3D: (patch: Partial<GlobalOffset3D>) => void;
  onResetGlobalOffset3D: () => void;
}

export function useWorkspaceWindowSync({
  userId,
  scene,
  catalog,
  activePovCameraId,
  isComponentDetached,
  setActivePovCameraId,
  onUpdateGlobalOffset3D,
  onResetGlobalOffset3D,
}: UseWorkspaceWindowSyncOptions) {
  crossWindowSyncBus.setScopeUserId(userId);
  useEffect(() => {
    crossWindowSyncBus.setScopeUserId(userId);
  }, [userId]);
  const latestSceneRef = useRef(scene);
  latestSceneRef.current = scene;

  const latestCatalogRef = useRef(catalog);
  latestCatalogRef.current = catalog;

  const latestCameraIdRef = useRef(activePovCameraId);
  latestCameraIdRef.current = activePovCameraId;

  const pendingCaptureResolversRef = useRef<
    Map<string, (snapshots: Record<string, string>) => void>
  >(new Map());

  // Suscripción a comandos entrantes desde la ventana desacoplada
  useEffect(() => {
    if (!userId) return;
    return crossWindowSyncBus.subscribe((msg) => {
      switch (msg.type) {
        case "REQUEST_SYNC": {
          crossWindowSyncBus.publish({
            type: "SYNC_STATE",
            payload: {
              scene: latestSceneRef.current,
              activePovCameraId: latestCameraIdRef.current,
              catalog: latestCatalogRef.current,
            },
          });
          break;
        }
        case "PATCH_GLOBAL_OFFSET_3D": {
          crossWindowSyncBus.runWithRemoteSyncGuard(() => {
            onUpdateGlobalOffset3D(msg.payload);
          });
          break;
        }
        case "RESET_GLOBAL_OFFSET_3D": {
          crossWindowSyncBus.runWithRemoteSyncGuard(() => {
            onResetGlobalOffset3D();
          });
          break;
        }
        case "SELECT_ACTIVE_CAMERA": {
          crossWindowSyncBus.runWithRemoteSyncGuard(() => {
            setActivePovCameraId(msg.payload.cameraId);
          });
          break;
        }
        case "CAPTURE_POVS_RESPONSE": {
          const resolver = pendingCaptureResolversRef.current.get(msg.payload.requestId);
          if (resolver) {
            pendingCaptureResolversRef.current.delete(msg.payload.requestId);
            resolver(msg.payload.snapshots);
          }
          break;
        }
        default:
          break;
      }
    });
  }, [userId, onResetGlobalOffset3D, onUpdateGlobalOffset3D, setActivePovCameraId]);

  // Emitir estado actualizado hacia la ventana desacoplada cuando haya cambios locales
  useEffect(() => {
    if (!userId || !isComponentDetached) return;
    if (crossWindowSyncBus.isSyncingFromRemote) return;

    crossWindowSyncBus.publish({
      type: "SYNC_STATE",
      payload: {
        scene,
        activePovCameraId,
        catalog,
      },
    });
  }, [scene, catalog, activePovCameraId, isComponentDetached]);

  // Puente para capturar snapshots 3D desde la ventana desacoplada al exportar PDF/Word
  const captureDetachedCameraPovs = useCallback((): Promise<Record<string, string>> => {
    if (!isComponentDetached) return Promise.resolve({});

    const requestId = `cap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return new Promise((resolve) => {
      const timeoutId = window.setTimeout(() => {
        pendingCaptureResolversRef.current.delete(requestId);
        resolve({});
      }, 3500);

      pendingCaptureResolversRef.current.set(requestId, (snapshots) => {
        window.clearTimeout(timeoutId);
        resolve(snapshots);
      });

      crossWindowSyncBus.publish({
        type: "CAPTURE_POVS_REQUEST",
        payload: { requestId },
      });
    });
  }, [isComponentDetached]);

  return { captureDetachedCameraPovs };
}
