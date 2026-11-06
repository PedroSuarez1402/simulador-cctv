/**
 * Capa de Presentación: Custom Hook useWorkspaceState
 * Responsabilidad Única (SRP): Encapsular el estado reactivo del espacio de trabajo
 * del simulador CCTV, las mutaciones de elementos (cámaras, muros, objetos 3D) mediante
 * el Patrón Command (deshacer/rehacer), atajos de teclado y selección activa.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CameraCatalogItem, GLB_OBJECT_PRESETS, GlbObjectType, PlacedCamera, PlacedSceneObject, PlacedWall, ProjectSceneState, WallType,
} from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { createEmptyProject } from "@/domain/demo/DemoProjectFactory";
import {
  CommandHistoryManager,
  SnapshotMutationCommand,
} from "@/domain/commands/ProjectCommands";
import { ActiveToolMode, SelectedEntityRef } from "@/presentation/components/Canvas2DViewport";

export interface UseWorkspaceStateOptions {
  initialScene?: ProjectSceneState;
  notifyToast?: (message: string) => void;
  onMutation?: () => void;
  onOpenInspectorTab?: () => void;
}

export function useWorkspaceState({
  initialScene,
  notifyToast,
  onMutation,
  onOpenInspectorTab,
}: UseWorkspaceStateOptions = {}) {
  // Estado principal de la escena CCTV
  const [scene, setScene] = useState<ProjectSceneState>(initialScene ?? createEmptyProject);

  // Modo de herramienta activa y elemento seleccionado
  const [toolMode, setToolMode] = useState<ActiveToolMode>("select");
  const [selected, setSelected] = useState<SelectedEntityRef | null>(null);
  const [activePovCameraId, setActivePovCameraId] = useState<string | null>(null);

  // Estado de calibración métrica visual
  const [pendingCalibPx, setPendingCalibPx] = useState<number | null>(null);
  const [calibRealMetersInput, setCalibRealMetersInput] = useState("10.0");

  // Historial de comandos (Patrón Command)
  const historyRef = useRef(new CommandHistoryManager());
  const [, setHistoryTick] = useState(0);

  // Ejecución de mutaciones reversibles mediante Patrón Command
  const applyMutation = useCallback(
    (label: string, mutator: (draft: ProjectSceneState) => ProjectSceneState) => {
      onMutation?.();
      setScene((prev) => {
        const cmd = new SnapshotMutationCommand(label, mutator, prev);
        const next = historyRef.current.executeCommand(cmd, prev);
        setHistoryTick((t) => t + 1);
        return next;
      });
    },
    [onMutation]
  );

  const handleUndo = useCallback(() => {
    onMutation?.();
    setScene((prev) => {
      const undone = historyRef.current.undo(prev);
      setHistoryTick((t) => t + 1);
      return undone ?? prev;
    });
  }, [onMutation]);

  const handleRedo = useCallback(() => {
    onMutation?.();
    setScene((prev) => {
      const redone = historyRef.current.redo(prev);
      setHistoryTick((t) => t + 1);
      return redone ?? prev;
    });
  }, [onMutation]);

  // Atajos de teclado para operaciones rápidas (Ctrl+Z, Ctrl+Y, Suprimir, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if (e.key === "Delete" && selected) {
        e.preventDefault();
        applyMutation("Eliminar elemento", (draft) => {
          if (selected.kind === "camera") {
            draft.cameras = draft.cameras.filter((c) => c.id !== selected.id);
          } else if (selected.kind === "wall") {
            draft.walls = draft.walls.filter((w) => w.id !== selected.id);
          } else {
            draft.objects = draft.objects.filter((o) => o.id !== selected.id);
          }
          return draft;
        });
        setSelected(null);
      } else if (e.key === "Escape") {
        setToolMode("select");
        setPendingCalibPx(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo, selected, applyMutation]);

  // Elementos seleccionados derivados
  const selectedCamera =
    selected?.kind === "camera" ? scene.cameras.find((c) => c.id === selected.id) ?? null : null;
  const selectedWall =
    selected?.kind === "wall" ? scene.walls.find((w) => w.id === selected.id) ?? null : null;
  const selectedObject =
    selected?.kind === "object" ? scene.objects.find((o) => o.id === selected.id) ?? null : null;

  // Manejador para agregar una cámara por su especificación de catálogo
  const handleDropCameraItem = useCallback(
    (item: CameraCatalogItem, xMeters: number, yMeters: number) => {
      const count = scene.cameras.length + 1;
      const newId = `cam-${Date.now().toString(36).slice(-5)}`;
      const parsedLens = parseLensSpec(item.lensSpec);

      applyMutation(`Agregar ${item.brand} ${item.model}`, (draft) => {
        draft.cameras.push({
          id: newId,
          catalogId: item.id,
          name: `CAM-${count < 10 ? "0" + count : count}`,
          brand: item.brand,
          model: item.model,
          xMeters,
          yMeters,
          mountHeightM: 3.0,
          tiltDeg: 15.0,
          panDeg: 0.0,
          focalLengthMm: item.defaultFocalMm || parsedLens.minMm,
          sensorWidthMm: item.sensorWidthMm,
          sensorHeightMm: item.sensorHeightMm,
          megapixels: item.megapixels,
          lensSpec: item.lensSpec,
          maxReachM: item.defaultReachM || 25.0,
          colorHex: "#0ea5e9",
        });
        return draft;
      });

      setSelected({ kind: "camera", id: newId });
      setActivePovCameraId(newId);
      onOpenInspectorTab?.();
    },
    [scene.cameras.length, applyMutation, onOpenInspectorTab]
  );

  const handleDropCatalogCamera = useCallback(
    (catalogId: string, xMeters: number, yMeters: number, catalogList: CameraCatalogItem[]) => {
      const item = catalogList.find((c) => c.id === catalogId);
      if (item) {
        handleDropCameraItem(item, xMeters, yMeters);
      }
    },
    [handleDropCameraItem]
  );

  // Manejador Drag & Drop para objetos 3D predefinidos
  const handleDropGlbPreset = useCallback(
    (presetType: string, xMeters: number, yMeters: number) => {
      const preset = GLB_OBJECT_PRESETS.find((p) => p.type === presetType);
      if (!preset) return;

      const newId = `obj-${Date.now().toString(36).slice(-5)}`;
      applyMutation(`Agregar ${preset.label}`, (draft) => {
        draft.objects.push({
          id: newId,
          type: preset.type,
          label: preset.label,
          glbUrl: preset.glbUrl,
          xMeters,
          yMeters,
          widthM: preset.widthM,
          depthM: preset.depthM,
          heightM: preset.heightM,
          rotationDeg: 0,
          blocksVision: preset.blocksVision,
        });
        return draft;
      });

      setSelected({ kind: "object", id: newId });
      onOpenInspectorTab?.();
    },
    [applyMutation, onOpenInspectorTab]
  );

  // Manejador Drag & Drop para cerramientos y muros
  const handleDropWallPreset = useCallback(
    (wallType: WallType, xMeters: number, yMeters: number) => {
      const newId = `w-${Date.now().toString(36).slice(-5)}`;
      applyMutation("Insertar segmento de muro", (draft) => {
        draft.walls.push({
          id: newId,
          x1Meters: Number((xMeters - 2.0).toFixed(2)),
          y1Meters: yMeters,
          x2Meters: Number((xMeters + 2.0).toFixed(2)),
          y2Meters: yMeters,
          heightM: wallType === "vidrio" ? 2.8 : 3.0,
          thicknessM: wallType === "vidrio" ? 0.1 : 0.2,
          wallType,
        });
        return draft;
      });

      setSelected({ kind: "wall", id: newId });
      onOpenInspectorTab?.();
    },
    [applyMutation, onOpenInspectorTab]
  );

  // Importación de modelos 3D (.glb) propios del usuario
  const handleCustomGlbUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const objectUrl = URL.createObjectURL(file);
      const newId = `obj-${Date.now().toString(36).slice(-5)}`;

      applyMutation("Importar modelo 3D .glb propio", (draft) => {
        const cx = (draft.floorPlan.widthPx / draft.floorPlan.scalePxPerMeter) * 0.5;
        const cy = (draft.floorPlan.heightPx / draft.floorPlan.scalePxPerMeter) * 0.5;
        draft.objects.push({
          id: newId,
          type: "custom_glb",
          label: file.name.replace(/\.glb$/i, ""),
          glbUrl: objectUrl,
          xMeters: Number(cx.toFixed(2)),
          yMeters: Number(cy.toFixed(2)),
          widthM: 1.2,
          depthM: 1.2,
          heightM: 1.8,
          rotationDeg: 0,
          blocksVision: true,
        });
        return draft;
      });

      setSelected({ kind: "object", id: newId });
      onOpenInspectorTab?.();
      notifyToast?.(`Modelo 3D '${file.name}' integrado en escena.`);
      e.target.value = "";
    },
    [applyMutation, onOpenInspectorTab, notifyToast]
  );

  // Mutaciones de Cámara
  const handleUpdateCamera = useCallback(
    (patch: Partial<PlacedCamera>) => {
      if (!selectedCamera) return;
      applyMutation("Actualizar parámetros de cámara", (draft) => {
        const target = draft.cameras.find((c) => c.id === selectedCamera.id);
        if (target) Object.assign(target, patch);
        return draft;
      });
    },
    [selectedCamera, applyMutation]
  );

  const handleDuplicateCamera = useCallback(() => {
    if (!selectedCamera) return;
    const copyId = `cam-${Date.now().toString(36).slice(-5)}`;

    applyMutation("Duplicar cámara", (draft) => {
      draft.cameras.push({
        ...selectedCamera,
        id: copyId,
        name: `${selectedCamera.name}-B`,
        xMeters: Number((selectedCamera.xMeters + 2).toFixed(2)),
        yMeters: Number((selectedCamera.yMeters + 2).toFixed(2)),
      });
      return draft;
    });

    setSelected({ kind: "camera", id: copyId });
    setActivePovCameraId(copyId);
  }, [selectedCamera, applyMutation]);

  const handleDeleteCamera = useCallback(() => {
    if (!selectedCamera) return;
    const delId = selectedCamera.id;

    applyMutation("Eliminar cámara", (draft) => {
      draft.cameras = draft.cameras.filter((c) => c.id !== delId);
      return draft;
    });

    if (activePovCameraId === delId) {
      const remaining = scene.cameras.filter((c) => c.id !== delId);
      setActivePovCameraId(remaining[0]?.id ?? null);
    }
    setSelected(null);
  }, [selectedCamera, activePovCameraId, scene.cameras, applyMutation]);

  // Mutaciones de Muro
  const handleUpdateWall = useCallback(
    (patch: Partial<PlacedWall>) => {
      if (!selectedWall) return;
      applyMutation("Actualizar muro", (draft) => {
        const w = draft.walls.find((x) => x.id === selectedWall.id);
        if (w) Object.assign(w, patch);
        return draft;
      });
    },
    [selectedWall, applyMutation]
  );

  const handleDeleteWall = useCallback(() => {
    if (!selectedWall) return;
    applyMutation("Eliminar muro", (draft) => {
      draft.walls = draft.walls.filter((w) => w.id !== selectedWall.id);
      return draft;
    });
    setSelected(null);
  }, [selectedWall, applyMutation]);

  // Mutaciones de Objeto 3D
  const handleUpdateObject = useCallback(
    (patch: Partial<PlacedSceneObject>) => {
      if (!selectedObject) return;
      applyMutation("Actualizar objeto 3D", (draft) => {
        const o = draft.objects.find((x) => x.id === selectedObject.id);
        if (o) Object.assign(o, patch);
        return draft;
      });
    },
    [selectedObject, applyMutation]
  );

  const handleDeleteObject = useCallback(() => {
    if (!selectedObject) return;
    applyMutation("Eliminar objeto 3D", (draft) => {
      draft.objects = draft.objects.filter((o) => o.id !== selectedObject.id);
      return draft;
    });
    setSelected(null);
  }, [selectedObject, applyMutation]);

  // Creación de muro interactiva desde el canvas
  const handleCreateWall = useCallback(
    (x1M: number, y1M: number, x2M: number, y2M: number, wallType: WallType) => {
      const id = `w-${Date.now().toString(36).slice(-5)}`;
      applyMutation("Dibujar muro en plano", (draft) => {
        draft.walls.push({
          id,
          x1Meters: x1M,
          y1Meters: y1M,
          x2Meters: x2M,
          y2Meters: y2M,
          heightM: wallType === "vidrio" ? 2.8 : 3.0,
          thicknessM: wallType === "vidrio" ? 0.1 : 0.2,
          wallType,
        });
        return draft;
      });
      setSelected({ kind: "wall", id });
      if (onOpenInspectorTab) onOpenInspectorTab();
    },
    [applyMutation, onOpenInspectorTab]
  );

  // Previsualización y arrastre fluido en Canvas 2D
  const handleLiveScenePreview = useCallback(
    (previewScene: ProjectSceneState) => {
      if (onMutation) onMutation();
      setScene(previewScene);
    },
    [onMutation]
  );

  const handleCommitSceneDrag = useCallback(
    (beforeSnapshot: ProjectSceneState, updatedScene: ProjectSceneState, label: string) => {
      const cmd = new SnapshotMutationCommand(
        label,
        () => structuredClone(updatedScene),
        beforeSnapshot
      );
      historyRef.current.executeCommand(cmd, beforeSnapshot);
      setScene(updatedScene);
      setHistoryTick((t) => t + 1);
    },
    []
  );

  // Calibración visual de escala
  const confirmScaleCalibration = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!pendingCalibPx) return;
      const realMeters = parseFloat(calibRealMetersInput);
      if (!realMeters || realMeters <= 0.1) return;

      const newScale = Math.round(pendingCalibPx / realMeters);
      applyMutation(`Calibrar escala a ${newScale} px/m`, (draft) => {
        draft.floorPlan.scalePxPerMeter = Math.max(5, Math.min(150, newScale));
        return draft;
      });

      setPendingCalibPx(null);
      setToolMode("select");
      if (notifyToast) notifyToast(`Escala calibrada a ${newScale} px/m.`);
    },
    [pendingCalibPx, calibRealMetersInput, applyMutation, notifyToast]
  );

  const cancelScaleCalibration = useCallback(() => {
    setPendingCalibPx(null);
    setToolMode("select");
  }, []);

  // Carga directa de proyecto (ej. nuevo limpio, demo o restauración)
  const loadSceneDirectly = useCallback(
    (newScene: ProjectSceneState, newActiveCameraId?: string | null, clearHistory = true) => {
      setScene(newScene);
      setActivePovCameraId(newActiveCameraId ?? newScene.cameras[0]?.id ?? null);
      if (newActiveCameraId) {
        setSelected({ kind: "camera", id: newActiveCameraId });
      } else {
        setSelected(null);
      }
      if (clearHistory) {
        historyRef.current.clear();
        setHistoryTick((t) => t + 1);
      }
    },
    []
  );

  return {
    scene, setScene, toolMode, setToolMode, selected, setSelected, activePovCameraId, setActivePovCameraId, selectedCamera, selectedWall, selectedObject, canUndo: historyRef.current.canUndo, canRedo: historyRef.current.canRedo, handleUndo, handleRedo, applyMutation, handleDropCameraItem, handleDropCatalogCamera, handleDropGlbPreset, handleDropWallPreset, handleCustomGlbUpload, handleUpdateCamera, handleDuplicateCamera, handleDeleteCamera, handleUpdateWall, handleDeleteWall, handleUpdateObject, handleDeleteObject, handleCreateWall, handleLiveScenePreview, handleCommitSceneDrag, pendingCalibPx, setPendingCalibPx, calibRealMetersInput, setCalibRealMetersInput, confirmScaleCalibration, cancelScaleCalibration, loadSceneDirectly,
  };
}
