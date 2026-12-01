/**
 * Capa de Presentación: Custom Hook useWorkspaceState
 * Responsabilidad Única (SRP): Encapsular el estado reactivo del espacio de trabajo
 * del simulador CCTV, las mutaciones de elementos (cámaras, muros, objetos 3D) mediante
 * el Patrón Command (deshacer/rehacer), atajos de teclado y selección activa.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CameraCatalogItem,
  GLB_OBJECT_PRESETS,
  GlbObjectType,
  GlobalOffset3D,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectNvrSizingConfig,
  ProjectSceneState,
  SceneObjectCatalogItem,
  WallShapeType,
  WallType,
} from "@/domain/types";
import {
  ZERO_GLOBAL_OFFSET_3D,
  normalizeGlobalOffset3D,
} from "@/domain/geometry/SceneTransform3D";
import {
  buildWallFromDrag,
  scaleWallShape,
  translateWallShape,
} from "@/domain/geometry/WallShapeGeometry";
import {
  DEFAULT_SCALE_PX_PER_METER,
  clampScalePxPerMeter,
  computeScaleFromMeasurement,
  formatMeasuredMeters,
} from "@/domain/geometry/ScaleCalibration";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { createEmptyProject } from "@/domain/demo/DemoProjectFactory";
import {
  CommandHistoryManager,
  SnapshotMutationCommand,
} from "@/domain/commands/ProjectCommands";
import {
  ClipboardEntitySnapshot,
  cloneEntityToClipboard,
  instantiateClipboardPaste,
} from "@/domain/commands/SceneClipboard";
import { ActiveToolMode, SelectedEntityRef } from "@/presentation/components/Canvas2DViewport";
import { glbFlyweightCache } from "@/infrastructure/three/GlbFlyweightCache";
import { glbAssetStorage } from "@/infrastructure/three/GlbAssetStorage";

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

  // Modo de herramienta activa, forma de trazo y elemento seleccionado
  const [toolMode, setToolMode] = useState<ActiveToolMode>("select");
  const [wallDrawShape, setWallDrawShape] = useState<WallShapeType>("line");
  const [selected, setSelected] = useState<SelectedEntityRef | null>(null);
  const [activePovCameraId, setActivePovCameraId] = useState<string | null>(null);

  // Estado de calibración métrica visual y anclaje al plano
  const [pendingCalibPx, setPendingCalibPx] = useState<number | null>(null);
  const [calibRealMetersInput, setCalibRealMetersInput] = useState("");
  const [keepElementsPinnedToFloorplan, setKeepElementsPinnedToFloorplan] = useState(true);
  const [isScaleModalOpen, setIsScaleModalOpen] = useState(false);

  // Estado de cambios sin guardar en servidor (Dirty State)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Historial de comandos (Patrón Command) y portapapeles (Patrón Prototype)
  const historyRef = useRef(new CommandHistoryManager());
  const clipboardRef = useRef<{
    snapshot: ClipboardEntitySnapshot;
    pasteCount: number;
  } | null>(null);
  const [, setHistoryTick] = useState(0);

  // Ejecución de mutaciones reversibles mediante Patrón Command
  const applyMutation = useCallback(
    (label: string, mutator: (draft: ProjectSceneState) => ProjectSceneState) => {
      onMutation?.();
      setHasUnsavedChanges(true);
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
      if (undone) {
        setHasUnsavedChanges(true);
      }
      setHistoryTick((t) => t + 1);
      return undone ?? prev;
    });
  }, [onMutation]);

  const handleRedo = useCallback(() => {
    onMutation?.();
    setScene((prev) => {
      const redone = historyRef.current.redo(prev);
      if (redone) {
        setHasUnsavedChanges(true);
      }
      setHistoryTick((t) => t + 1);
      return redone ?? prev;
    });
  }, [onMutation]);

  // Portapapeles Ctrl+C / Ctrl+V para formas geométricas, cámaras y objetos 3D
  const handleCopySelected = useCallback(() => {
    const snapshot = cloneEntityToClipboard(scene, selected);
    if (!snapshot) return;
    clipboardRef.current = { snapshot, pasteCount: 0 };
    notifyToast?.("Elemento copiado al portapapeles. Presiona Ctrl+V para pegar.");
  }, [scene, selected, notifyToast]);

  const handlePasteClipboard = useCallback(() => {
    const entry = clipboardRef.current;
    if (!entry) return;

    entry.pasteCount += 1;
    const pasted = instantiateClipboardPaste(entry.snapshot, entry.pasteCount);

    applyMutation(`Pegar ${pasted.label}`, (draft) => {
      pasted.applyToDraft(draft);
      return draft;
    });

    setSelected({ kind: pasted.kind, id: pasted.id });
    if (pasted.kind === "camera") {
      setActivePovCameraId(pasted.id);
    }
    onOpenInspectorTab?.();
    notifyToast?.(`${pasted.label} pegado en el plano.`);
  }, [applyMutation, onOpenInspectorTab, notifyToast]);

  // Atajos de teclado para operaciones rápidas (Ctrl+Z, Ctrl+Y, Ctrl+C, Ctrl+V, Suprimir, Esc)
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
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
        const hasTextSelection = Boolean(window.getSelection()?.toString());
        if (selected && !hasTextSelection) {
          e.preventDefault();
          handleCopySelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        if (clipboardRef.current) {
          e.preventDefault();
          handlePasteClipboard();
        }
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
      } else if (
        selected &&
        (e.key === "ArrowLeft" ||
          e.key === "ArrowRight" ||
          e.key === "ArrowUp" ||
          e.key === "ArrowDown")
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 0.1 : 0.02;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        applyMutation("Ajustar posición con teclado", (draft) => {
          if (selected.kind === "wall") {
            draft.walls = draft.walls.map((w) =>
              w.id === selected.id ? translateWallShape(w, dx, dy) : w
            );
          } else if (selected.kind === "camera") {
            draft.cameras = draft.cameras.map((c) =>
              c.id === selected.id
                ? {
                    ...c,
                    xMeters: Number((c.xMeters + dx).toFixed(3)),
                    yMeters: Number((c.yMeters + dy).toFixed(3)),
                  }
                : c
            );
          } else {
            draft.objects = draft.objects.map((o) =>
              o.id === selected.id
                ? {
                    ...o,
                    xMeters: Number((o.xMeters + dx).toFixed(3)),
                    yMeters: Number((o.yMeters + dy).toFixed(3)),
                  }
                : o
            );
          }
          return draft;
        });
      } else if (e.key === "Escape") {
        setToolMode("select");
        setPendingCalibPx(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleCopySelected,
    handlePasteClipboard,
    selected,
    applyMutation,
  ]);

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
          category: item.category,
          partNumber: item.partNumber ?? null,
          lensType: item.lensType,
          sensorFormatLabel: item.sensorFormatLabel,
          minFocalMm: item.minFocalMm ?? parsedLens.minMm,
          maxFocalMm: item.maxFocalMm ?? parsedLens.maxMm,
          wdrDb: item.wdrDb ?? null,
          maxFps: item.maxFps ?? null,
          minShutterDenominator: item.minShutterDenominator ?? null,
          supportsHlc: item.supportsHlc ?? null,
          supportsSmartIr: item.supportsSmartIr ?? null,
          lprProcessingMode: item.lprProcessingMode ?? null,
          ipRating: item.ipRating ?? null,
          ikRating: item.ikRating ?? null,
          powerSpec: item.powerSpec ?? null,
          xMeters,
          yMeters,
          mountHeightM: 3.0,
          tiltDeg: item.category === "fisheye" ? 85.0 : 15.0,
          panDeg: 0.0,
          focalLengthMm: item.defaultFocalMm || parsedLens.minMm,
          sensorWidthMm: item.sensorWidthMm,
          sensorHeightMm: item.sensorHeightMm,
          megapixels: item.megapixels,
          resolutionWidthPx: item.resolutionWidthPx,
          resolutionHeightPx: item.resolutionHeightPx,
          officialHfovDeg: item.officialHfovDeg ?? null,
          officialVfovDeg: item.officialVfovDeg ?? null,
          irRangeM: item.irRangeM,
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

  // Manejador Drag & Drop para objetos 3D (del catálogo global o presets base)
  const handleDropGlbPreset = useCallback(
    (
      presetOrCatalogId: string,
      xMeters: number,
      yMeters: number,
      objectsCatalogList?: SceneObjectCatalogItem[]
    ) => {
      const fromCatalog = objectsCatalogList?.find(
        (item) => item.id === presetOrCatalogId || item.typeKey === presetOrCatalogId
      );
      const fromPresets = GLB_OBJECT_PRESETS.find((p) => p.type === presetOrCatalogId);

      const resolved = fromCatalog
        ? {
            type: (GLB_OBJECT_PRESETS.some((p) => p.type === fromCatalog.typeKey)
              ? fromCatalog.typeKey
              : "custom_glb") as GlbObjectType,
            label: fromCatalog.name,
            glbUrl: fromCatalog.glbUrl,
            widthM: fromCatalog.widthM,
            depthM: fromCatalog.depthM,
            heightM: fromCatalog.heightM,
            blocksVision: fromCatalog.blocksVision,
          }
        : fromPresets
          ? {
              type: fromPresets.type,
              label: fromPresets.label,
              glbUrl: fromPresets.glbUrl,
              widthM: fromPresets.widthM,
              depthM: fromPresets.depthM,
              heightM: fromPresets.heightM,
              blocksVision: fromPresets.blocksVision,
            }
          : null;

      if (!resolved) return;

      const newId = `obj-${Date.now().toString(36).slice(-5)}`;
      applyMutation(`Agregar ${resolved.label}`, (draft) => {
        draft.objects.push({
          id: newId,
          type: resolved.type,
          label: resolved.label,
          glbUrl: resolved.glbUrl,
          xMeters,
          yMeters,
          widthM: resolved.widthM,
          depthM: resolved.depthM,
          heightM: resolved.heightM,
          rotationDeg: 0,
          blocksVision: resolved.blocksVision,
        });
        return draft;
      });

      setSelected({ kind: "object", id: newId });
      onOpenInspectorTab?.();
    },
    [applyMutation, onOpenInspectorTab]
  );

  // Manejador Drag & Drop para cerramientos, muros y volúmenes geométricos
  const handleDropWallPreset = useCallback(
    (wallType: WallType, xMeters: number, yMeters: number) => {
      const newId = `w-${Date.now().toString(36).slice(-5)}`;
      const shape = wallDrawShape;
      const newWall =
        shape === "line"
          ? buildWallFromDrag({
              id: newId,
              startX: Number((xMeters - 2.0).toFixed(2)),
              startY: yMeters,
              endX: Number((xMeters + 2.0).toFixed(2)),
              endY: yMeters,
              wallType,
              shapeType: "line",
            })
          : shape === "cyl"
          ? buildWallFromDrag({
              id: newId,
              startX: xMeters,
              startY: yMeters,
              endX: xMeters + 0.8,
              endY: yMeters,
              wallType,
              shapeType: "cyl",
            })
          : buildWallFromDrag({
              id: newId,
              startX: xMeters - 1.2,
              startY: yMeters - 1.2,
              endX: xMeters + 1.2,
              endY: yMeters + 1.2,
              wallType,
              shapeType: shape,
            });

      applyMutation("Insertar cerramiento en plano", (draft) => {
        draft.walls.push(newWall);
        return draft;
      });

      setSelected({ kind: "wall", id: newId });
      onOpenInspectorTab?.();
    },
    [applyMutation, onOpenInspectorTab, wallDrawShape]
  );

  // Importación de modelos 3D (.glb) propios del usuario con normalización métrica automática
  const handleCustomGlbUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const persistentUrl = await glbAssetStorage.saveGlbFile(file);
      const newId = `obj-${Date.now().toString(36).slice(-5)}`;

      let widthM = 1.2;
      let depthM = 1.2;
      let heightM = 1.8;

      try {
        const dims = await glbFlyweightCache.inspectGlb(persistentUrl);
        widthM = dims.naturalWidth;
        depthM = dims.naturalDepth;
        heightM = dims.naturalHeight;
      } catch {
        // Fallback si la inspección no decodifica
      }

      applyMutation("Importar modelo 3D .glb propio", (draft) => {
        const cx = (draft.floorPlan.widthPx / draft.floorPlan.scalePxPerMeter) * 0.5;
        const cy = (draft.floorPlan.heightPx / draft.floorPlan.scalePxPerMeter) * 0.5;
        draft.objects.push({
          id: newId,
          type: "custom_glb",
          label: file.name.replace(/\.glb$/i, ""),
          glbUrl: persistentUrl,
          xMeters: Number(cx.toFixed(2)),
          yMeters: Number(cy.toFixed(2)),
          widthM,
          depthM,
          heightM,
          rotationDeg: 0,
          blocksVision: true,
        });
        return draft;
      });

      setSelected({ kind: "object", id: newId });
      onOpenInspectorTab?.();
      notifyToast?.(
        `Modelo 3D '${file.name}' integrado (${widthM}m × ${depthM}m × ${heightM}m).`
      );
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

  // Mutaciones de Muro / Volumen Geométrico
  const handleUpdateWall = useCallback(
    (patch: Partial<PlacedWall>) => {
      if (!selectedWall) return;
      applyMutation("Actualizar cerramiento", (draft) => {
        const w = draft.walls.find((x) => x.id === selectedWall.id);
        if (w) {
          Object.assign(w, patch);
          if (patch.heightM !== undefined && !patch.geometry) {
            w.geometry = { ...(w.geometry ?? {}), h: patch.heightM };
          }
        }
        return draft;
      });
    },
    [selectedWall, applyMutation]
  );

  const handleDuplicateWall = useCallback(() => {
    if (!selectedWall) return;
    const snapshot = cloneEntityToClipboard(scene, {
      kind: "wall",
      id: selectedWall.id,
    });
    if (!snapshot) return;
    const pasted = instantiateClipboardPaste(snapshot, 1);

    applyMutation(`Duplicar ${pasted.label}`, (draft) => {
      pasted.applyToDraft(draft);
      return draft;
    });

    setSelected({ kind: "wall", id: pasted.id });
    notifyToast?.(`${pasted.label} duplicado.`);
  }, [selectedWall, scene, applyMutation, notifyToast]);

  const handleDeleteWall = useCallback(() => {
    if (!selectedWall) return;
    applyMutation("Eliminar muro", (draft) => {
      draft.walls = draft.walls.filter((w) => w.id !== selectedWall.id);
      return draft;
    });
    setSelected(null);
  }, [selectedWall, applyMutation]);

  // Mutaciones de Desfase Global 3D
  const handleUpdateGlobalOffset3D = useCallback(
    (patch: Partial<GlobalOffset3D>) => {
      applyMutation("Ajustar desfase global 3D", (draft) => {
        const current = normalizeGlobalOffset3D(draft.globalOffset3D);
        draft.globalOffset3D = normalizeGlobalOffset3D({
          ...current,
          ...patch,
        });
        return draft;
      });
    },
    [applyMutation]
  );

  const handleResetGlobalOffset3D = useCallback(() => {
    applyMutation("Restablecer desfase global 3D", (draft) => {
      draft.globalOffset3D = { ...ZERO_GLOBAL_OFFSET_3D };
      return draft;
    });
  }, [applyMutation]);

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

  // Creación de muro o figura volumétrica interactiva desde el canvas
  const handleCreateWall = useCallback(
    (
      x1M: number,
      y1M: number,
      x2M: number,
      y2M: number,
      wallType: WallType,
      shapeType: WallShapeType = wallDrawShape,
      shiftKey = false
    ) => {
      const id = `w-${Date.now().toString(36).slice(-5)}`;
      const newWall = buildWallFromDrag({
        id,
        startX: x1M,
        startY: y1M,
        endX: x2M,
        endY: y2M,
        wallType,
        shapeType,
        shiftKey,
      });
      applyMutation(
        shapeType === "line" ? "Dibujar muro en plano" : "Dibujar volumen en plano",
        (draft) => {
          draft.walls.push(newWall);
          return draft;
        }
      );
      setSelected({ kind: "wall", id });
      if (onOpenInspectorTab) onOpenInspectorTab();
    },
    [applyMutation, onOpenInspectorTab, wallDrawShape]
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
      setHasUnsavedChanges(true);
      setScene(updatedScene);
      setHistoryTick((t) => t + 1);
    },
    []
  );

  // Finalización de trazo de cinta métrica / calibrador: pre-llena con la medida actual en metros
  const handleFinishCalibrationLine = useCallback(
    (pxDist: number) => {
      const currentScale = scene.floorPlan.scalePxPerMeter || DEFAULT_SCALE_PX_PER_METER;
      const measuredMetersStr = formatMeasuredMeters(pxDist, currentScale);
      setPendingCalibPx(pxDist);
      setCalibRealMetersInput(measuredMetersStr);
    },
    [scene.floorPlan.scalePxPerMeter]
  );

  // Calibración visual de escala y sincronización métrica de entidades
  const confirmScaleCalibration = useCallback(
    (e?: React.FormEvent, customNewScale?: number, customKeepPinned?: boolean) => {
      if (e) e.preventDefault();

      let newScale: number | null = customNewScale !== undefined ? clampScalePxPerMeter(customNewScale) : null;
      if (newScale === null) {
        const realMeters = parseFloat(calibRealMetersInput);
        if (pendingCalibPx === null) return;
        newScale = computeScaleFromMeasurement(pendingCalibPx, realMeters);
        if (newScale === null) return;
      }

      const oldScale = scene.floorPlan.scalePxPerMeter || DEFAULT_SCALE_PX_PER_METER;
      const shouldKeepPinned = customKeepPinned ?? keepElementsPinnedToFloorplan;

      if (newScale === oldScale) {
        setPendingCalibPx(null);
        setIsScaleModalOpen(false);
        setToolMode("select");
        if (notifyToast) {
          notifyToast(`Escala verificada: el plano ya se encuentra calibrado a ${oldScale} px/m.`);
        }
        return;
      }

      applyMutation(`Calibrar escala a ${newScale} px/m`, (draft) => {
        draft.floorPlan.scalePxPerMeter = newScale;

        // Si se mantiene el anclaje visual (comportamiento por defecto):
        // Recalcular las coordenadas métricas (x1Meters, y1Meters, etc.)
        // para que en pantalla sigan exactamente en los mismos píxeles de la imagen de fondo.
        if (shouldKeepPinned && oldScale !== newScale) {
          const ratio = oldScale / newScale;
          draft.walls = draft.walls.map((w) => scaleWallShape(w, ratio));
          for (const c of draft.cameras) {
            c.xMeters = Number((c.xMeters * ratio).toFixed(3));
            c.yMeters = Number((c.yMeters * ratio).toFixed(3));
          }
          for (const o of draft.objects) {
            o.xMeters = Number((o.xMeters * ratio).toFixed(3));
            o.yMeters = Number((o.yMeters * ratio).toFixed(3));
          }
        }
        return draft;
      });

      setPendingCalibPx(null);
      setIsScaleModalOpen(false);
      setToolMode("select");
      if (notifyToast) {
        notifyToast(
          shouldKeepPinned
            ? `Escala calibrada a ${newScale} px/m (muros y elementos mantenidos sobre el plano).`
            : `Escala calibrada a ${newScale} px/m.`
        );
      }
    },
    [
      pendingCalibPx,
      calibRealMetersInput,
      scene.floorPlan.scalePxPerMeter,
      keepElementsPinnedToFloorplan,
      applyMutation,
      notifyToast,
    ]
  );

  /**
   * Re-alinea muros y elementos que se hayan desfasado debido a una calibración previa.
   * Multiplica las coordenadas por (fromScale / toScale) para devolverlas exactamente a su posición sobre el plano.
   */
  const handleRealignShiftedElements = useCallback(
    (fromScale: number = 25, toScale?: number) => {
      const currentScale = toScale ?? scene.floorPlan.scalePxPerMeter ?? 34;
      if (fromScale <= 0 || currentScale <= 0 || fromScale === currentScale) return;

      const ratio = fromScale / currentScale;
      applyMutation(
        `Re-alinear muros al plano (deshacer desfase ${fromScale} -> ${currentScale} px/m)`,
        (draft) => {
          draft.walls = draft.walls.map((w) => scaleWallShape(w, ratio));
          for (const c of draft.cameras) {
            c.xMeters = Number((c.xMeters * ratio).toFixed(3));
            c.yMeters = Number((c.yMeters * ratio).toFixed(3));
          }
          for (const o of draft.objects) {
            o.xMeters = Number((o.xMeters * ratio).toFixed(3));
            o.yMeters = Number((o.yMeters * ratio).toFixed(3));
          }
          return draft;
        }
      );

      if (notifyToast) {
        notifyToast(`Muros y elementos re-alineados con éxito al plano arquitectónico.`);
      }
    },
    [scene.floorPlan.scalePxPerMeter, applyMutation, notifyToast]
  );

  const cancelScaleCalibration = useCallback(() => {
    setPendingCalibPx(null);
    setIsScaleModalOpen(false);
    setToolMode("select");
  }, []);

  const handleUpdateNvrSizingConfig = useCallback(
    (nextConfig: ProjectNvrSizingConfig) => {
      applyMutation("Actualizar dimensionamiento NVR y PoE", (draft) => {
        draft.nvrSizingConfig = structuredClone(nextConfig);
        return draft;
      });
    },
    [applyMutation]
  );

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
    scene,
    setScene,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    toolMode,
    setToolMode,
    wallDrawShape,
    setWallDrawShape,
    selected,
    setSelected,
    activePovCameraId,
    setActivePovCameraId,
    selectedCamera,
    selectedWall,
    selectedObject,
    canUndo: historyRef.current.canUndo,
    canRedo: historyRef.current.canRedo,
    handleUndo,
    handleRedo,
    applyMutation,
    handleDropCameraItem,
    handleDropCatalogCamera,
    handleDropGlbPreset,
    handleDropWallPreset,
    handleCustomGlbUpload,
    handleUpdateCamera,
    handleDuplicateCamera,
    handleDeleteCamera,
    handleUpdateWall,
    handleDuplicateWall,
    handleDeleteWall,
    handleCopySelected,
    handlePasteClipboard,
    handleUpdateGlobalOffset3D,
    handleResetGlobalOffset3D,
    handleUpdateObject,
    handleDeleteObject,
    handleCreateWall,
    handleLiveScenePreview,
    handleCommitSceneDrag,
    pendingCalibPx,
    setPendingCalibPx,
    handleFinishCalibrationLine,
    calibRealMetersInput,
    setCalibRealMetersInput,
    keepElementsPinnedToFloorplan,
    setKeepElementsPinnedToFloorplan,
    isScaleModalOpen,
    setIsScaleModalOpen,
    confirmScaleCalibration,
    cancelScaleCalibration,
    handleRealignShiftedElements,
    handleUpdateNvrSizingConfig,
    loadSceneDirectly,
  };
}
