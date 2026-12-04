"use client";

/**
 * Capa de Presentación - Catálogo: CatalogPageShell
 * Responsabilidad Única (SRP): Orquestar la página dedicada /catalogo con cabecera
 * corporativa Grupo ANS (#005BAA), selector de pestañas (Cámaras CCTV | Objetos 3D .glb),
 * sincronización con el borrador local del usuario y retorno seguro al Simulador.
 */
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Camera,
  CheckCircle2,
  Database,
} from "lucide-react";
import { CCTV_PERMISSIONS } from "@/domain/authTypes";
import {
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { withBasePath } from "@/infrastructure/config/appPaths";
import { useAuth } from "@/presentation/context/AuthContext";
import {
  loadSavedProjectFromStorage,
  saveProjectToStorage,
} from "@/presentation/hooks/useProjectStorage";
import { Button } from "@/presentation/components/ui";
import { HeaderUserMenu } from "@/presentation/components/workspace-layout/HeaderUserMenu";
import { CameraCatalogTab } from "./CameraCatalogTab";
import { Object3DCatalogTab } from "./Object3DCatalogTab";

export const CatalogPageShell: React.FC = () => {
  const router = useRouter();
  const { user, logout, openChangePasswordModal, hasPermission } = useAuth();
  const canManageCameras = hasPermission(CCTV_PERMISSIONS.CAMERAS_MANAGE);
  const canManageObjects3D = hasPermission(CCTV_PERMISSIONS.OBJECTS3D_MANAGE);

  const [activeTab, setActiveTab] = useState<"cameras" | "objects">("cameras");
  const [catalog, setCatalog] = useState<CameraCatalogItem[]>(DEFAULT_LOCAL_CATALOG);
  const [objectsCatalog, setObjectsCatalog] = useState<SceneObjectCatalogItem[]>(
    DEFAULT_LOCAL_SCENE_OBJECT_CATALOG
  );
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [remoteCameras, remoteObjects] = await Promise.all([
        CctvApiFacade.fetchCatalog(),
        CctvApiFacade.fetchSceneObjectCatalog(),
      ]);
      if (!active) return;
      setCatalog(remoteCameras);
      setObjectsCatalog(remoteObjects);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Sincroniza cualquier cámara editada en /catalogo con el borrador local activo del ingeniero
  const syncUpdatedCameraWithLocalDraft = useCallback(
    (updatedItem: CameraCatalogItem) => {
      if (!user?.id) return;
      const stored = loadSavedProjectFromStorage(user.id);
      if (!stored.scene) return;

      let touched = false;
      const parsedLens = parseLensSpec(updatedItem.lensSpec);
      const nextScene = structuredClone(stored.scene);

      for (const cam of nextScene.cameras) {
        if (cam.catalogId === updatedItem.id) {
          cam.brand = updatedItem.brand;
          cam.model = updatedItem.model;
          cam.partNumber = updatedItem.partNumber ?? null;
          cam.category = updatedItem.category;
          cam.lensType = updatedItem.lensType;
          cam.sensorFormatLabel = updatedItem.sensorFormatLabel;
          cam.minFocalMm = updatedItem.minFocalMm;
          cam.maxFocalMm = updatedItem.maxFocalMm;
          cam.wdrDb = updatedItem.wdrDb ?? null;
          cam.ipRating = updatedItem.ipRating ?? null;
          cam.ikRating = updatedItem.ikRating ?? null;
          cam.powerSpec = updatedItem.powerSpec ?? null;
          cam.megapixels = updatedItem.megapixels;
          cam.resolutionWidthPx = updatedItem.resolutionWidthPx;
          cam.resolutionHeightPx = updatedItem.resolutionHeightPx;
          cam.sensorWidthMm = updatedItem.sensorWidthMm;
          cam.sensorHeightMm = updatedItem.sensorHeightMm;
          cam.lensSpec = updatedItem.lensSpec;
          cam.officialHfovDeg = updatedItem.officialHfovDeg ?? null;
          cam.officialVfovDeg = updatedItem.officialVfovDeg ?? null;
          cam.irRangeM = updatedItem.irRangeM;
          if (
            cam.focalLengthMm < parsedLens.minMm ||
            cam.focalLengthMm > parsedLens.maxMm
          ) {
            cam.focalLengthMm = updatedItem.defaultFocalMm || parsedLens.minMm;
          }
          touched = true;
        }
      }

      if (touched) {
        saveProjectToStorage(
          user.id,
          nextScene,
          stored.activePovCameraId,
          true
        );
      }
    },
    [user?.id]
  );

  const handleCameraCatalogChanged = useCallback(
    (nextCatalog: CameraCatalogItem[], updatedItem?: CameraCatalogItem) => {
      setCatalog(nextCatalog);
      if (updatedItem) {
        syncUpdatedCameraWithLocalDraft(updatedItem);
      }
    },
    [syncUpdatedCameraWithLocalDraft]
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Cabecera Corporativa Grupo ANS (#005BAA) */}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#004482] bg-[#005BAA] px-5 py-3 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-12 items-center justify-center rounded-lg bg-white px-1.5 py-1 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBasePath("/ans-logo.png")}
              alt="Grupo ANS"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-200" />
            <h1 className="text-sm font-bold tracking-tight sm:text-base">
              Catálogo Cámaras
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="white"
            size="sm"
            onClick={() => router.push("/")}
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
          >
            Volver al Simulador
          </Button>
          {user && (
            <HeaderUserMenu
              user={user}
              onLogout={() => void logout()}
              onOpenChangePasswordModal={openChangePasswordModal}
            />
          )}
        </div>
      </header>

      {/* Selector de Pestañas y Contenido Principal */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            <Button
              variant={activeTab === "cameras" ? "primary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("cameras")}
              icon={<Camera className="h-4 w-4" />}
            >
              Cámaras CCTV ({catalog.length})
            </Button>
            <Button
              variant={activeTab === "objects" ? "primary" : "ghost"}
              size="sm"
              onClick={() => setActiveTab("objects")}
              icon={<Box className="h-4 w-4" />}
            >
              Objetos 3D .GLB ({objectsCatalog.length})
            </Button>
          </div>

          {toast && (() => {
            const isError =
              /^(no se pudo|error|no fue posible|fall[oó]|el archivo|la carga útil)/i.test(
                toast.trim()
              ) || /\(HTTP\s*[45]\d\d\)/i.test(toast);
            return (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-xs ${
                  isError
                    ? "border-rose-200 bg-rose-50 text-rose-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                {isError ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                )}
                <span>{toast}</span>
              </div>
            );
          })()}
        </div>

        {activeTab === "cameras" ? (
          <CameraCatalogTab
            catalog={catalog}
            canManageCameras={canManageCameras}
            onCatalogChanged={handleCameraCatalogChanged}
            onNotify={notify}
          />
        ) : (
          <Object3DCatalogTab
            objectsCatalog={objectsCatalog}
            canManageObjects3D={canManageObjects3D}
            onObjectsCatalogChanged={setObjectsCatalog}
            onNotify={notify}
          />
        )}
      </main>
    </div>
  );
};
