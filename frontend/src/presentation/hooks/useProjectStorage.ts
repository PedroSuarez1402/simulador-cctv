/**
 * Capa de Presentación: Custom Hook useProjectStorage
 * Responsabilidad Única (SRP): Gestionar la persistencia y recuperación automática del estado
 * del proyecto CCTV (lienzo, plano, cámaras, muros, objetos y cámara POV activa) en localStorage.
 */
import { useCallback, useEffect, useRef } from "react";
import { ProjectSceneState } from "@/domain/types";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";

const STORAGE_KEY_SCENE = "cctv_active_project_state_v2";
const STORAGE_KEY_POV_CAMERA = "cctv_active_pov_camera_id_v2";
const STORAGE_KEY_STARTED = "cctv_project_has_started_v2";

export interface ProjectStorageData {
  scene: ProjectSceneState | null;
  activePovCameraId: string | null;
  hasStarted: boolean;
}

export function loadSavedProjectFromStorage(): ProjectStorageData {
  if (typeof window === "undefined") {
    return { scene: null, activePovCameraId: null, hasStarted: false };
  }

  try {
    const rawScene = localStorage.getItem(STORAGE_KEY_SCENE);
    const activePovCameraId = localStorage.getItem(STORAGE_KEY_POV_CAMERA);
    const hasStarted = localStorage.getItem(STORAGE_KEY_STARTED) === "true";

    if (!rawScene) {
      return { scene: null, activePovCameraId, hasStarted };
    }

    const parsed = JSON.parse(rawScene) as ProjectSceneState;
    if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.walls)) {
      parsed.globalOffset3D = normalizeGlobalOffset3D(parsed.globalOffset3D);
      return { scene: parsed, activePovCameraId, hasStarted };
    }
  } catch (err) {
    console.warn("[useProjectStorage] Error al recuperar proyecto previo:", err);
  }

  return { scene: null, activePovCameraId: null, hasStarted: false };
}

export function saveProjectToStorage(
  scene: ProjectSceneState,
  activePovCameraId?: string | null
): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(STORAGE_KEY_SCENE, JSON.stringify(scene));
    localStorage.setItem(STORAGE_KEY_STARTED, "true");
    if (activePovCameraId) {
      localStorage.setItem(STORAGE_KEY_POV_CAMERA, activePovCameraId);
    }
  } catch (err) {
    console.warn("[useProjectStorage] No se pudo guardar en localStorage (cuota excedida):", err);
  }
}

export function clearProjectStorage(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY_SCENE);
    localStorage.removeItem(STORAGE_KEY_POV_CAMERA);
    localStorage.removeItem(STORAGE_KEY_STARTED);
  } catch (err) {
    console.warn("[useProjectStorage] Error al limpiar almacenamiento:", err);
  }
}

export function useProjectStorage(
  scene: ProjectSceneState,
  activePovCameraId: string | null,
  isProjectStarted: boolean
) {
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-guardado sincronizado con debounce (250 ms) para no degradar el rendimiento a 60 fps
  useEffect(() => {
    if (!isProjectStarted) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      saveProjectToStorage(scene, activePovCameraId);
    }, 250);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [scene, activePovCameraId, isProjectStarted]);

  const saveImmediate = useCallback(
    (currentScene: ProjectSceneState, currentCamId?: string | null) => {
      saveProjectToStorage(currentScene, currentCamId ?? activePovCameraId);
    },
    [activePovCameraId]
  );

  return {
    saveImmediate,
    clearStorage: clearProjectStorage,
  };
}
