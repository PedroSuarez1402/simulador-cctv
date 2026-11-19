/**
 * Capa de Presentación: Custom Hook useProjectStorage
 * Responsabilidad Única (SRP): Gestionar la persistencia y recuperación automática del borrador
 * del proyecto CCTV en localStorage estrictamente aislado por usuario (userId), evitando
 * cualquier fuga o sobrescritura cruzada entre distintos perfiles en el mismo navegador.
 */
import { useCallback, useEffect, useRef } from "react";
import { ProjectSceneState } from "@/domain/types";
import { normalizeGlobalOffset3D } from "@/domain/geometry/SceneTransform3D";

export type UserStorageScope = string | number | null | undefined;

interface ScopedStorageKeys {
  scene: string;
  povCamera: string;
  started: string;
  unsaved: string;
  projectId: string;
}

function getScopedKeys(userId: UserStorageScope): ScopedStorageKeys | null {
  if (userId === null || userId === undefined || String(userId).trim() === "") {
    return null;
  }
  const safeId = String(userId).trim();
  const prefix = `cctv_u${safeId}`;
  return {
    scene: `${prefix}_active_project_state_v3`,
    povCamera: `${prefix}_active_pov_camera_id_v3`,
    started: `${prefix}_project_has_started_v3`,
    unsaved: `${prefix}_project_has_unsaved_changes_v3`,
    projectId: `${prefix}_saved_project_id_v3`,
  };
}

export interface ProjectStorageData {
  scene: ProjectSceneState | null;
  activePovCameraId: string | null;
  hasStarted: boolean;
  hasUnsavedChanges: boolean;
  savedProjectId: string | null;
}

const EMPTY_STORAGE_DATA: ProjectStorageData = {
  scene: null,
  activePovCameraId: null,
  hasStarted: false,
  hasUnsavedChanges: false,
  savedProjectId: null,
};

export function loadSavedProjectFromStorage(userId: UserStorageScope): ProjectStorageData {
  if (typeof window === "undefined") {
    return { ...EMPTY_STORAGE_DATA };
  }

  const keys = getScopedKeys(userId);
  if (!keys) {
    return { ...EMPTY_STORAGE_DATA };
  }

  try {
    const rawScene = localStorage.getItem(keys.scene);
    const activePovCameraId = localStorage.getItem(keys.povCamera);
    const hasStarted = localStorage.getItem(keys.started) === "true";
    const hasUnsavedChanges = localStorage.getItem(keys.unsaved) === "true";
    const savedProjectId = localStorage.getItem(keys.projectId) || null;

    if (!rawScene) {
      return { scene: null, activePovCameraId, hasStarted, hasUnsavedChanges, savedProjectId };
    }

    const parsed = JSON.parse(rawScene) as ProjectSceneState;
    if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.walls)) {
      parsed.globalOffset3D = normalizeGlobalOffset3D(parsed.globalOffset3D);
      return {
        scene: parsed,
        activePovCameraId,
        hasStarted,
        hasUnsavedChanges,
        savedProjectId,
      };
    }
  } catch (err) {
    console.warn("[useProjectStorage] Error al recuperar proyecto previo:", err);
  }

  return { ...EMPTY_STORAGE_DATA };
}

export function saveRemoteProjectIdToStorage(
  userId: UserStorageScope,
  projectId: string | null
): void {
  if (typeof window === "undefined") return;
  const keys = getScopedKeys(userId);
  if (!keys) return;

  try {
    if (projectId) {
      localStorage.setItem(keys.projectId, projectId);
    } else {
      localStorage.removeItem(keys.projectId);
    }
  } catch (err) {
    console.warn("[useProjectStorage] Error al persistir ID de proyecto:", err);
  }
}

export function saveUnsavedChangesFlag(
  userId: UserStorageScope,
  hasUnsavedChanges: boolean
): void {
  if (typeof window === "undefined") return;
  const keys = getScopedKeys(userId);
  if (!keys) return;

  try {
    localStorage.setItem(keys.unsaved, String(hasUnsavedChanges));
  } catch (err) {
    console.warn("[useProjectStorage] Error al guardar estado de cambios pendientes:", err);
  }
}

export function saveProjectToStorage(
  userId: UserStorageScope,
  scene: ProjectSceneState,
  activePovCameraId?: string | null,
  hasUnsavedChanges?: boolean
): void {
  if (typeof window === "undefined") return;
  const keys = getScopedKeys(userId);
  if (!keys) return;

  try {
    localStorage.setItem(keys.scene, JSON.stringify(scene));
    localStorage.setItem(keys.started, "true");
    if (activePovCameraId) {
      localStorage.setItem(keys.povCamera, activePovCameraId);
    } else {
      localStorage.removeItem(keys.povCamera);
    }
    if (hasUnsavedChanges !== undefined) {
      localStorage.setItem(keys.unsaved, String(hasUnsavedChanges));
    }
  } catch (err) {
    console.warn("[useProjectStorage] No se pudo guardar en localStorage (cuota excedida):", err);
  }
}

export function clearProjectStorage(userId: UserStorageScope): void {
  if (typeof window === "undefined") return;
  const keys = getScopedKeys(userId);
  if (!keys) return;

  try {
    localStorage.removeItem(keys.scene);
    localStorage.removeItem(keys.povCamera);
    localStorage.removeItem(keys.started);
    localStorage.removeItem(keys.unsaved);
    localStorage.removeItem(keys.projectId);
  } catch (err) {
    console.warn("[useProjectStorage] Error al limpiar almacenamiento:", err);
  }
}

export function useProjectStorage(
  userId: UserStorageScope,
  scene: ProjectSceneState,
  activePovCameraId: string | null,
  isProjectStarted: boolean,
  hasUnsavedChanges: boolean
) {
  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-guardado sincronizado con debounce (250 ms) aislado por usuario
  useEffect(() => {
    if (!isProjectStarted || !userId) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      saveProjectToStorage(userId, scene, activePovCameraId, hasUnsavedChanges);
    }, 250);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [userId, scene, activePovCameraId, isProjectStarted, hasUnsavedChanges]);

  const saveImmediate = useCallback(
    (
      currentScene: ProjectSceneState,
      currentCamId?: string | null,
      unsavedFlag?: boolean
    ) => {
      saveProjectToStorage(
        userId,
        currentScene,
        currentCamId ?? activePovCameraId,
        unsavedFlag ?? hasUnsavedChanges
      );
    },
    [userId, activePovCameraId, hasUnsavedChanges]
  );

  const clearStorage = useCallback(() => {
    clearProjectStorage(userId);
  }, [userId]);

  return {
    saveImmediate,
    clearStorage,
  };
}
