"use client";

/**
 * Capa de Presentación - Layout: DetachedViewportShell
 * Responsabilidad Única (SRP): Renderizar el visor 3D POV y el perfil de elevación
 * lateral a pantalla completa (100vw x 100vh) dentro de una ventana emergente nativa,
 * solicitando el estado inicial por CrossWindowSyncBus (REQUEST_SYNC) con fallback
 * local y controles de Pantalla Completa y Reacoplamiento.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, ArrowLeftToLine, Radio } from "lucide-react";
import {
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  GlobalOffset3D,
  ProjectSceneState,
} from "@/domain/types";
import { createEmptyProject } from "@/domain/demo/DemoProjectFactory";
import {
  ZERO_GLOBAL_OFFSET_3D,
  normalizeGlobalOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { crossWindowSyncBus } from "@/infrastructure/sync/CrossWindowSyncBus";
import { loadSavedProjectFromStorage } from "@/presentation/hooks/useProjectStorage";
import { useOpticalMath } from "@/presentation/hooks/useOpticalMath";
import { Viewport3DPov, Viewport3DPovHandle } from "@/presentation/components/Viewport3DPov";
import { SideElevationCanvas } from "@/presentation/components/SideElevationCanvas";
import { Button } from "@/presentation/components/ui";

export const DetachedViewportShell: React.FC = () => {
  const viewport3dRef = useRef<Viewport3DPovHandle | null>(null);
  const hasHydratedRef = useRef(false);

  const [scene, setScene] = useState<ProjectSceneState>(createEmptyProject);
  const [catalog, setCatalog] = useState<CameraCatalogItem[]>(DEFAULT_LOCAL_CATALOG);
  const [activePovCameraId, setActivePovCameraId] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<"connecting" | "synced" | "standalone">(
    "connecting"
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Motor óptico puro local (sin peticiones HTTP)
  const { analyses, activeCamera } = useOpticalMath(scene, activePovCameraId, catalog);

  const activeAnalysis = useMemo(
    () => (activeCamera ? analyses[activeCamera.id] ?? null : null),
    [activeCamera, analyses]
  );

  // Hidratación inicial por REQUEST_SYNC con timeout de fallback aislado por usuario (?uid=...)
  useEffect(() => {
    const scopeUid =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("uid")
        : null;
    crossWindowSyncBus.setScopeUserId(scopeUid);

    const unsubscribe = crossWindowSyncBus.subscribe((msg) => {
      if (msg.type === "SYNC_STATE") {
        hasHydratedRef.current = true;
        crossWindowSyncBus.runWithRemoteSyncGuard(() => {
          setScene(msg.payload.scene);
          setActivePovCameraId(msg.payload.activePovCameraId);
          if (msg.payload.catalog && msg.payload.catalog.length > 0) {
            setCatalog(msg.payload.catalog);
          }
          setSyncStatus("synced");
        });
      } else if (msg.type === "CAPTURE_POVS_REQUEST") {
        const reqId = msg.payload.requestId;
        (async () => {
          const snapshots = (await viewport3dRef.current?.captureAllCameraPovs()) ?? {};
          crossWindowSyncBus.publish({
            type: "CAPTURE_POVS_RESPONSE",
            payload: { requestId: reqId, snapshots },
          });
        })();
      }
    });

    crossWindowSyncBus.publish({ type: "REQUEST_SYNC" });

    const retrySyncTimer = window.setTimeout(() => {
      if (!hasHydratedRef.current) {
        crossWindowSyncBus.publish({ type: "REQUEST_SYNC" });
      }
    }, 250);

    const fallbackTimer = window.setTimeout(() => {
      if (hasHydratedRef.current) return;
      const saved = loadSavedProjectFromStorage(scopeUid);
      crossWindowSyncBus.runWithRemoteSyncGuard(() => {
        if (saved.scene) {
          setScene(saved.scene);
          setActivePovCameraId(
            saved.activePovCameraId ?? saved.scene.cameras[0]?.id ?? null
          );
        }
        setSyncStatus("standalone");
      });
      CctvApiFacade.fetchCatalog()
        .then((remoteCatalog) => {
          if (remoteCatalog.length > 0) setCatalog(remoteCatalog);
        })
        .catch(() => {
          // Mantener catálogo local por defecto si no hay red
        });
    }, 750);

    return () => {
      window.clearTimeout(retrySyncTimer);
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, []);

  // Notificar a la ventana principal al cerrar esta ventana emergente
  useEffect(() => {
    const notifyClosed = () => {
      crossWindowSyncBus.publish({ type: "DETACHED_CLOSED" });
    };
    window.addEventListener("pagehide", notifyClosed);
    window.addEventListener("beforeunload", notifyClosed);
    return () => {
      window.removeEventListener("pagehide", notifyClosed);
      window.removeEventListener("beforeunload", notifyClosed);
    };
  }, []);

  // Seguimiento de estado nativo de Pantalla Completa
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignorar si el navegador restringe Fullscreen API
    }
  }, []);

  const handleReattach = useCallback(() => {
    crossWindowSyncBus.publish({ type: "REQUEST_REATTACH" });
    try {
      window.opener?.focus();
    } catch {
      // Ignorar si opener no es accesible
    }
    window.close();
  }, []);

  const handleSelectCamera = useCallback((cameraId: string) => {
    setActivePovCameraId(cameraId);
    crossWindowSyncBus.publish({
      type: "SELECT_ACTIVE_CAMERA",
      payload: { cameraId },
    });
  }, []);

  const handleUpdateGlobalOffset3D = useCallback((patch: Partial<GlobalOffset3D>) => {
    setScene((prev) => ({
      ...prev,
      globalOffset3D: normalizeGlobalOffset3D({
        ...normalizeGlobalOffset3D(prev.globalOffset3D),
        ...patch,
      }),
    }));
    crossWindowSyncBus.publish({
      type: "PATCH_GLOBAL_OFFSET_3D",
      payload: patch,
    });
  }, []);

  const handleResetGlobalOffset3D = useCallback(() => {
    setScene((prev) => ({
      ...prev,
      globalOffset3D: { ...ZERO_GLOBAL_OFFSET_3D },
    }));
    crossWindowSyncBus.publish({ type: "RESET_GLOBAL_OFFSET_3D" });
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 font-sans text-slate-800 antialiased">
      {/* Cabecera corporativa de la ventana desacoplada */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-3 bg-[#005BAA] px-4 text-white shadow-xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="truncate text-xs font-bold tracking-wide uppercase">
            Simulador CCTV — Visor 3D Desacoplado
          </span>
          <span className="hidden truncate rounded bg-white/15 px-2 py-0.5 text-[11px] font-medium text-sky-100 sm:inline">
            {scene.projectName}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
              syncStatus === "synced"
                ? "bg-emerald-500/20 text-emerald-100"
                : syncStatus === "standalone"
                ? "bg-amber-500/25 text-amber-100"
                : "bg-white/15 text-sky-100"
            }`}
          >
            <Radio className="h-3 w-3" />
            {syncStatus === "synced"
              ? "Sincronizado en tiempo real"
              : syncStatus === "standalone"
              ? "Modo independiente"
              : "Conectando..."}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="inverse"
            size="xs"
            onClick={handleToggleFullscreen}
            icon={
              isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )
            }
          >
            {isFullscreen ? "Salir de Pantalla Completa" : "Pantalla Completa"}
          </Button>
          <Button
            type="button"
            variant="white"
            size="xs"
            onClick={handleReattach}
            icon={<ArrowLeftToLine className="h-3.5 w-3.5" />}
          >
            Reacoplar
          </Button>
        </div>
      </header>

      {/* Área 100vw x 100vh apilada verticalmente: 3/4 Visor 3D POV/Global arriba + 1/4 Elevación Lateral abajo */}
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 w-full flex-[3_1_0%] border-b border-slate-200 bg-white">
          <Viewport3DPov
            ref={viewport3dRef}
            scene={scene}
            catalog={catalog}
            activeCameraId={activeCamera?.id ?? null}
            analyses={analyses}
            onSelectCamera={handleSelectCamera}
            onUpdateGlobalOffset3D={handleUpdateGlobalOffset3D}
            onResetGlobalOffset3D={handleResetGlobalOffset3D}
          />
        </div>
        <div className="min-h-0 w-full flex-[1_1_0%] bg-white">
          <SideElevationCanvas
            camera={activeCamera}
            analysis={activeAnalysis}
            objects={scene.objects}
          />
        </div>
      </main>
    </div>
  );
};
