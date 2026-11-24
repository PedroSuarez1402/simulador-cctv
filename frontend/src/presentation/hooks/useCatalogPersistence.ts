/**
 * Capa de Presentación: Custom Hook useCatalogPersistence
 * Responsabilidad Única (SRP): Gestionar la carga y sincronización del catálogo global
 * de cámaras CCTV y objetos 3D (.glb) con el backend Node.js y propagar cambios ópticos
 * a las cámaras activas de la escena.
 */
import React, { useCallback, useState } from "react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  DEFAULT_LOCAL_SCENE_OBJECT_CATALOG,
  ProjectSceneState,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";

export interface UseCatalogPersistenceOptions {
  nodeOnline: boolean;
  setScene: React.Dispatch<React.SetStateAction<ProjectSceneState>>;
  setBackendAnalyses: React.Dispatch<
    React.SetStateAction<Record<string, CameraAnalysisResult> | null>
  >;
}

export function useCatalogPersistence({
  nodeOnline,
  setScene,
  setBackendAnalyses,
}: UseCatalogPersistenceOptions) {
  const [catalog, setCatalog] = useState<CameraCatalogItem[]>(DEFAULT_LOCAL_CATALOG);
  const [sceneObjectsCatalog, setSceneObjectsCatalog] = useState<SceneObjectCatalogItem[]>(
    DEFAULT_LOCAL_SCENE_OBJECT_CATALOG
  );
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);

  const handleSaveCatalogItem = useCallback(
    async (payload: Omit<CameraCatalogItem, "id"> & { id?: string }) => {
      let savedItem: CameraCatalogItem;
      if (nodeOnline) {
        const res = await CctvApiFacade.saveCatalogItem(payload);
        savedItem = res.item;
        const refreshed = await CctvApiFacade.fetchCatalog();
        setCatalog(refreshed);
      } else {
        savedItem = {
          ...payload,
          id: payload.id ?? `cat-${Date.now().toString(36)}`,
        };
        setCatalog((prev) => {
          const exists = prev.some((x) => x.id === savedItem.id);
          return exists
            ? prev.map((x) => (x.id === savedItem.id ? savedItem : x))
            : [...prev, savedItem];
        });
      }

      const parsedLens = parseLensSpec(savedItem.lensSpec);
      setBackendAnalyses(null);
      setScene((prev) => {
        const next = structuredClone(prev);
        for (const cam of next.cameras) {
          if (cam.catalogId === savedItem.id) {
            cam.brand = savedItem.brand;
            cam.model = savedItem.model;
            cam.category = savedItem.category;
            cam.partNumber = savedItem.partNumber ?? null;
            cam.lensType = savedItem.lensType;
            cam.sensorFormatLabel = savedItem.sensorFormatLabel;
            cam.minFocalMm = savedItem.minFocalMm;
            cam.maxFocalMm = savedItem.maxFocalMm;
            cam.wdrDb = savedItem.wdrDb ?? null;
            cam.ipRating = savedItem.ipRating ?? null;
            cam.ikRating = savedItem.ikRating ?? null;
            cam.powerSpec = savedItem.powerSpec ?? null;
            cam.megapixels = savedItem.megapixels;
            cam.resolutionWidthPx = savedItem.resolutionWidthPx;
            cam.resolutionHeightPx = savedItem.resolutionHeightPx;
            cam.officialHfovDeg = savedItem.officialHfovDeg ?? null;
            cam.officialVfovDeg = savedItem.officialVfovDeg ?? null;
            cam.irRangeM = savedItem.irRangeM;
            cam.sensorWidthMm = savedItem.sensorWidthMm;
            cam.sensorHeightMm = savedItem.sensorHeightMm;
            cam.lensSpec = savedItem.lensSpec;
            if (cam.focalLengthMm < parsedLens.minMm || cam.focalLengthMm > parsedLens.maxMm) {
              cam.focalLengthMm = savedItem.defaultFocalMm || parsedLens.minMm;
            }
          }
        }
        return next;
      });
    },
    [nodeOnline, setBackendAnalyses, setScene]
  );

  const handleDeleteCatalogItem = useCallback(
    async (id: string) => {
      if (nodeOnline) {
        await CctvApiFacade.deleteCatalogItem(id);
        setCatalog(await CctvApiFacade.fetchCatalog());
      } else {
        setCatalog((prev) => prev.filter((x) => x.id !== id));
      }
    },
    [nodeOnline]
  );

  const handleImportCatalogCsv = useCallback(
    async (csvText: string) => {
      if (nodeOnline) {
        await CctvApiFacade.importCatalogCsv(csvText);
        setCatalog(await CctvApiFacade.fetchCatalog());
      }
    },
    [nodeOnline]
  );

  return {
    catalog,
    setCatalog,
    sceneObjectsCatalog,
    setSceneObjectsCatalog,
    isCatalogOpen,
    setIsCatalogOpen,
    handleSaveCatalogItem,
    handleDeleteCatalogItem,
    handleImportCatalogCsv,
  };
}
