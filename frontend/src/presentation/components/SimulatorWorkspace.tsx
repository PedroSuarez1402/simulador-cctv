"use client";

/**
 * Capa de Presentación: Espacio de Trabajo Principal del Simulador CCTV.
 * Orquesta la barra de herramientas (Toolbar), el panel de propiedades (PropertiesPanel),
 * las acciones de exportación (ExportActions), el visor 2D, el visor 3D POV y la elevación lateral.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  FileUp,
  RotateCcw,
} from "lucide-react";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  DEFAULT_LOCAL_CATALOG,
  GLB_OBJECT_PRESETS,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
  WallType,
} from "@/domain/types";
import { parseLensSpec } from "@/domain/optics/OpticalStrategy";
import { createInitialDemoProject } from "@/domain/demo/DemoProjectFactory";
import {
  CommandHistoryManager,
  SnapshotMutationCommand,
} from "@/domain/commands/ProjectCommands";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import { useAuth } from "@/presentation/context/AuthContext";
import { useOpticalMath } from "@/presentation/hooks/useOpticalMath";
import {
  ActiveToolMode,
  Canvas2DViewport,
  Canvas2DViewportHandle,
  SelectedEntityRef,
} from "./Canvas2DViewport";
import { Viewport3DPov, Viewport3DPovHandle } from "./Viewport3DPov";
import { SideElevationCanvas } from "./SideElevationCanvas";
import { CatalogManagerModal } from "./CatalogManagerModal";
import { Toolbar } from "./workspace-layout/Toolbar";
import { PropertiesPanel } from "./workspace-layout/PropertiesPanel";
import { ExportActions } from "./workspace-layout/ExportActions";

export function SimulatorWorkspace() {
  const [mounted, setMounted] = useState(false);
  const [scene, setScene] = useState<ProjectSceneState>(createInitialDemoProject);

  const [catalog, setCatalog] = useState<CameraCatalogItem[]>(DEFAULT_LOCAL_CATALOG);
  const [toolMode, setToolMode] = useState<ActiveToolMode>("select");
  const [selected, setSelected] = useState<SelectedEntityRef | null>({
    kind: "camera",
    id: "cam-01",
  });
  const [showAllDoriCones, setShowAllDoriCones] = useState(true);
  const [leftTab, setLeftTab] = useState<"palette" | "inspector">("palette");
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);

  const { user, logout, openChangePasswordModal } = useAuth();

  const [backendHealth, setBackendHealth] = useState<{
    nodeOnline: boolean;
    pythonOnline: boolean;
  }>({ nodeOnline: false, pythonOnline: false });
  const [backendAnalyses, setBackendAnalyses] = useState<
    Record<string, CameraAnalysisResult> | null
  >(null);

  // Estado de calibración métrica
  const [pendingCalibPx, setPendingCalibPx] = useState<number | null>(null);
  const [calibRealMetersInput, setCalibRealMetersInput] = useState("10.0");

  // Estado de toast y spinner de exportación
  const [toast, setToast] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "docx" | null>(null);

  const historyRef = useRef(new CommandHistoryManager());
  const [, setHistoryTick] = useState(0);

  const canvas2dRef = useRef<Canvas2DViewportHandle | null>(null);
  const viewport3dRef = useRef<Viewport3DPovHandle | null>(null);

  const notifyToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4200);
  }, []);

  // Hook del motor óptico (cálculo de HFOV, VFOV, bandas DORI y telemetría a 60 fps)
  const activeSelectedCameraId = selected?.kind === "camera" ? selected.id : null;
  const { analyses: clientAnalyses, activeCamera: activePovCamera } = useOpticalMath(
    scene,
    activeSelectedCameraId
  );

  // Inicialización del cliente (demo floor plan + sincronización backend)
  useEffect(() => {
    setMounted(true);
    const demo = createInitialDemoProject();
    setScene(demo);

    (async () => {
      const [health, remoteCatalog] = await Promise.all([
        CctvApiFacade.checkBackendStatus(),
        CctvApiFacade.fetchCatalog(),
      ]);
      setBackendHealth(health);
      setCatalog(remoteCatalog);
    })();
  }, []);

  // Verificación autoritativa periódica con backend-python
  useEffect(() => {
    if (!mounted || !backendHealth.pythonOnline || scene.cameras.length === 0) {
      setBackendAnalyses(null);
      return;
    }
    const timer = setTimeout(async () => {
      const remote = await CctvApiFacade.analyzeSceneOnBackend(
        scene.cameras,
        scene.walls,
        scene.objects
      );
      if (remote) {
        setBackendAnalyses(remote);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [mounted, backendHealth.pythonOnline, scene.cameras, scene.walls, scene.objects]);

  const activeAnalyses = backendAnalyses ?? clientAnalyses;
  const activePovAnalysis = activePovCamera ? activeAnalyses[activePovCamera.id] ?? null : null;

  // Ejecución de mutaciones reversibles mediante Patrón Command
  const applyMutation = useCallback(
    (label: string, mutator: (draft: ProjectSceneState) => ProjectSceneState) => {
      setBackendAnalyses(null);
      setScene((prev) => {
        const cmd = new SnapshotMutationCommand(label, mutator, prev);
        const next = historyRef.current.executeCommand(cmd, prev);
        setHistoryTick((t) => t + 1);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setBackendAnalyses(null);
    setScene((prev) => {
      const undone = historyRef.current.undo(prev);
      setHistoryTick((t) => t + 1);
      return undone ?? prev;
    });
  }, []);

  const handleRedo = useCallback(() => {
    setBackendAnalyses(null);
    setScene((prev) => {
      const redone = historyRef.current.redo(prev);
      setHistoryTick((t) => t + 1);
      return redone ?? prev;
    });
  }, []);

  // Atajos de teclado (Ctrl+Z, Ctrl+Y, Suprimir)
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

  // Selección activa
  const selectedCamera =
    selected?.kind === "camera" ? scene.cameras.find((c) => c.id === selected.id) ?? null : null;
  const selectedWall =
    selected?.kind === "wall" ? scene.walls.find((w) => w.id === selected.id) ?? null : null;
  const selectedObject =
    selected?.kind === "object" ? scene.objects.find((o) => o.id === selected.id) ?? null : null;

  // Manejadores de Drag & Drop
  const handleDropCatalogCamera = (catalogId: string, xMeters: number, yMeters: number) => {
    const item = catalog.find((c) => c.id === catalogId);
    if (!item) return;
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
    setLeftTab("inspector");
  };

  const handleDropGlbPreset = (presetType: string, xMeters: number, yMeters: number) => {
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
    setLeftTab("inspector");
  };

  const handleDropWallPreset = (wallType: WallType, xMeters: number, yMeters: number) => {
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
    setLeftTab("inspector");
  };

  const handleCustomGlbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
    setLeftTab("inspector");
    notifyToast(`Modelo 3D '${file.name}' integrado en escena.`);
    e.target.value = "";
  };

  // Manejadores del catálogo sincronizado (Observer Pattern)
  const handleSaveCatalogItem = async (
    payload: Omit<CameraCatalogItem, "id"> & { id?: string }
  ) => {
    let savedItem: CameraCatalogItem;
    if (backendHealth.nodeOnline) {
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
          cam.megapixels = savedItem.megapixels;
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
  };

  const handleDeleteCatalogItem = async (id: string) => {
    if (backendHealth.nodeOnline) {
      await CctvApiFacade.deleteCatalogItem(id);
      setCatalog(await CctvApiFacade.fetchCatalog());
    } else {
      setCatalog((prev) => prev.filter((x) => x.id !== id));
    }
  };

  const handleImportCatalogCsv = async (csvText: string) => {
    if (backendHealth.nodeOnline) {
      await CctvApiFacade.importCatalogCsv(csvText);
      setCatalog(await CctvApiFacade.fetchCatalog());
    }
  };

  // Exportación de informes técnicos (PDF / Word)
  const handleExportReport = async (format: "pdf" | "docx") => {
    try {
      setExportingFormat(format);
      notifyToast(
        `Capturando plano 2D general y vistas 3D POV de ${scene.cameras.length} cámaras para informe ${format.toUpperCase()}...`
      );
      const plan2dDataUrl = canvas2dRef.current?.captureFullPlanDataUrl() ?? null;
      const povMap = (await viewport3dRef.current?.captureAllCameraPovs()) ?? {};

      await CctvApiFacade.downloadEngineeringReport({
        format,
        scene,
        plan2dDataUrl,
        cameraPayloads: scene.cameras.map((cam) => ({
          camera: cam,
          analysis: activeAnalyses[cam.id] ?? clientAnalyses[cam.id],
          povSnapshotDataUrl: povMap[cam.id] ?? null,
        })),
      });
      notifyToast(`Informe ${format.toUpperCase()} descargado con éxito.`);
    } catch (err) {
      notifyToast(
        `Error generando informe: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setExportingFormat(null);
    }
  };

  // Guardado de proyecto en Base de Datos (Node.js API)
  const handleSaveProject = async () => {
    try {
      setIsSavingProject(true);
      const projectId = await CctvApiFacade.saveProjectToServer(scene, savedProjectId ?? undefined);
      setSavedProjectId(projectId);
      notifyToast(`Proyecto '${scene.projectName}' guardado correctamente en MySQL.`);
    } catch (err) {
      notifyToast(`Error al guardar: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsSavingProject(false);
    }
  };

  // Calibración métrica
  const confirmScaleCalibration = (e: React.FormEvent) => {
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
    notifyToast(`Escala calibrada a ${newScale} px/m.`);
  };

  // Importación de plano arquitectónico en PDF
  const handleImportPdfFloorplan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      notifyToast("Rasterizando plano arquitectónico PDF mediante motor Python...");
      const reader = new FileReader();
      reader.onload = async () => {
        const b64 = reader.result as string;
        const res = await CctvApiFacade.convertPdfFloorPlan(b64);
        applyMutation("Cargar plano arquitectónico desde PDF", (draft) => {
          draft.floorPlan.dataUrl = res.dataUrl;
          draft.floorPlan.widthPx = res.width;
          draft.floorPlan.heightPx = res.height;
          return draft;
        });
        notifyToast(`Plano PDF rasterizado con éxito (${res.width}x${res.height} px).`);
        setTimeout(() => canvas2dRef.current?.fitToScreen(), 100);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      notifyToast(`Error cargando PDF: ${err instanceof Error ? err.message : String(err)}`);
    }
    e.target.value = "";
  };

  // Exportar / Importar JSON
  const handleExportJson = () => {
    const jsonStr = JSON.stringify(scene, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${scene.projectName.toLowerCase().replace(/\s+/g, "_") || "proyecto_cctv"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notifyToast("Proyecto descargado en formato JSON.");
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (parsed && Array.isArray(parsed.cameras) && Array.isArray(parsed.walls)) {
          applyMutation(`Importar proyecto '${parsed.projectName ?? parsed.name ?? file.name}'`, () => parsed);
          notifyToast("Proyecto cargado exitosamente.");
          setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
        }
      } catch (err) {
        notifyToast("El archivo JSON no es válido.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 font-sans text-slate-100 antialiased">
      {/* 1. Cabecera y Acciones de Exportación (Modular ExportActions) */}
      <ExportActions
        backendHealth={backendHealth}
        catalogCount={catalog.length}
        onOpenCatalog={() => setIsCatalogOpen(true)}
        onSaveProject={handleSaveProject}
        isSavingProject={isSavingProject}
        onExportReport={handleExportReport}
        exportingFormat={exportingFormat}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onImportPdfFloorplan={handleImportPdfFloorplan}
        user={user}
        onLogout={logout}
        onOpenChangePasswordModal={openChangePasswordModal}
      />

      {/* 2. Barra de Herramientas y Modos (Modular Toolbar) */}
      <Toolbar
        toolMode={toolMode}
        setToolMode={setToolMode}
        showAllDoriCones={showAllDoriCones}
        setShowAllDoriCones={setShowAllDoriCones}
        onFitToScreen={() => canvas2dRef.current?.fitToScreen()}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={historyRef.current.canUndo}
        canRedo={historyRef.current.canRedo}
        onOpenCatalog={() => setIsCatalogOpen(true)}
      />

      {/* 3. Área Principal de Trabajo Dividida en 3 Columnas */}
      <div className="grid flex-1 grid-cols-12 overflow-hidden">
        {/* Columna Izquierda: Paleta de Librería / Inspector de Propiedades */}
        <aside className="col-span-3 flex flex-col overflow-hidden border-r border-slate-800 bg-slate-900/95 xl:col-span-2">
          {/* Pestañas Librería vs Propiedades */}
          <div className="grid grid-cols-2 border-b border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLeftTab("palette")}
              className={`py-2 ${
                leftTab === "palette"
                  ? "border-b-2 border-sky-500 text-sky-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Librería
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("inspector")}
              className={`py-2 ${
                leftTab === "inspector"
                  ? "border-b-2 border-sky-500 text-sky-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Propiedades
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {leftTab === "palette" ? (
              <div className="flex flex-col gap-4">
                {/* Sección Cámaras */}
                <div>
                  <span className="mb-1.5 block font-semibold uppercase tracking-wider text-[10px] text-slate-400">
                    Cámaras (Arrastrar al Plano)
                  </span>
                  <div className="flex flex-col gap-1.5">
                    {catalog.map((c) => (
                      <div
                        key={c.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("application/x-cctv-catalog-id", c.id);
                        }}
                        className="cursor-grab rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-2 transition hover:border-sky-500/70 active:cursor-grabbing"
                      >
                        <div className="flex items-center justify-between font-semibold text-white">
                          <span>
                            {c.brand} {c.model}
                          </span>
                          <span className="rounded bg-sky-950 px-1.5 py-0.5 text-[10px] text-sky-300">
                            {c.megapixels} MP
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-slate-400">
                          Lente: {c.lensSpec} mm · Sensor: {c.sensorFormatLabel}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sección Muros */}
                <div>
                  <span className="mb-1.5 block font-semibold uppercase tracking-wider text-[10px] text-slate-400">
                    Cerramientos
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("application/x-cctv-wall-type", "muro")}
                      onClick={() => setToolMode("draw_wall_muro")}
                      className="cursor-grab rounded-lg border border-slate-800 bg-slate-950 p-2 text-center hover:border-amber-500/70 transition"
                    >
                      <div className="font-semibold text-slate-200">Muro Opaco</div>
                      <div className="text-[10px] text-slate-400">Genera sombra</div>
                    </div>
                    <div
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("application/x-cctv-wall-type", "vidrio")}
                      onClick={() => setToolMode("draw_wall_vidrio")}
                      className="cursor-grab rounded-lg border border-slate-800 bg-slate-950 p-2 text-center hover:border-cyan-500/70 transition"
                    >
                      <div className="font-semibold text-cyan-300">Muro Vidrio</div>
                      <div className="text-[10px] text-slate-400">Visión libre</div>
                    </div>
                  </div>
                </div>

                {/* Sección Objetos 3D */}
                <div>
                  <span className="mb-1.5 block font-semibold uppercase tracking-wider text-[10px] text-slate-400">
                    Objetos 3D (.glb)
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {GLB_OBJECT_PRESETS.map((p) => (
                      <div
                        key={p.type}
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData("application/x-cctv-preset-type", p.type)
                        }
                        className="flex cursor-grab items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 hover:border-emerald-500/70 active:cursor-grabbing transition"
                      >
                        <div className="flex items-center gap-2">
                          <Box className="h-3.5 w-3.5" style={{ color: p.accentHex }} />
                          <span className="font-medium text-slate-200">{p.label}</span>
                        </div>
                        <span className="text-[10px] text-slate-500">
                          {p.blocksVision ? "Ocluye" : "Objetivo"}
                        </span>
                      </div>
                    ))}
                  </div>

                  <label className="mt-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-700 bg-slate-950/60 py-2 text-[11px] font-medium text-sky-400 hover:border-sky-500 transition">
                    <FileUp className="h-3.5 w-3.5" />
                    <span>Importar modelo .glb</span>
                    <input
                      type="file"
                      accept=".glb"
                      onChange={handleCustomGlbUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Botón restaurar escena demo */}
                <button
                  type="button"
                  onClick={() => {
                    const demo = createInitialDemoProject();
                    applyMutation("Restaurar escena base", () => demo);
                    setSelected({ kind: "camera", id: "cam-01" });
                    setTimeout(() => canvas2dRef.current?.fitToScreen(), 60);
                  }}
                  className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 py-1.5 text-[11px] text-slate-400 hover:text-white transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restaurar Escena Demo</span>
                </button>
              </div>
            ) : (
              /* Pestaña Inspector (Modular PropertiesPanel) */
              <PropertiesPanel
                selected={selected}
                selectedCamera={selectedCamera}
                selectedWall={selectedWall}
                selectedObject={selectedObject}
                cameraAnalysis={selectedCamera ? activeAnalyses[selectedCamera.id] ?? null : null}
                onUpdateCamera={(patch) => {
                  if (!selectedCamera) return;
                  applyMutation("Actualizar parámetros de cámara", (draft) => {
                    const target = draft.cameras.find((c) => c.id === selectedCamera.id);
                    if (target) Object.assign(target, patch);
                    return draft;
                  });
                }}
                onDuplicateCamera={() => {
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
                }}
                onDeleteCamera={() => {
                  if (!selectedCamera) return;
                  applyMutation("Eliminar cámara", (draft) => {
                    draft.cameras = draft.cameras.filter((c) => c.id !== selectedCamera.id);
                    return draft;
                  });
                  setSelected(null);
                }}
                onUpdateWall={(patch) => {
                  if (!selectedWall) return;
                  applyMutation("Actualizar muro", (draft) => {
                    const w = draft.walls.find((x) => x.id === selectedWall.id);
                    if (w) Object.assign(w, patch);
                    return draft;
                  });
                }}
                onDeleteWall={() => {
                  if (!selectedWall) return;
                  applyMutation("Eliminar muro", (draft) => {
                    draft.walls = draft.walls.filter((w) => w.id !== selectedWall.id);
                    return draft;
                  });
                  setSelected(null);
                }}
                onUpdateObject={(patch) => {
                  if (!selectedObject) return;
                  applyMutation("Actualizar objeto 3D", (draft) => {
                    const o = draft.objects.find((x) => x.id === selectedObject.id);
                    if (o) Object.assign(o, patch);
                    return draft;
                  });
                }}
                onDeleteObject={() => {
                  if (!selectedObject) return;
                  applyMutation("Eliminar objeto 3D", (draft) => {
                    draft.objects = draft.objects.filter((o) => o.id !== selectedObject.id);
                    return draft;
                  });
                  setSelected(null);
                }}
                onDeselect={() => setSelected(null)}
              />
            )}
          </div>
        </aside>

        {/* Columna Central: Visor Interactivo 2D en Canvas HTML5 */}
        <main className="col-span-5 relative h-full overflow-hidden xl:col-span-6">
          <Canvas2DViewport
            ref={canvas2dRef}
            scene={scene}
            analyses={activeAnalyses}
            toolMode={toolMode}
            selected={selected}
            showAllDoriCones={showAllDoriCones}
            onSelect={(sel) => {
              setSelected(sel);
              if (sel) setLeftTab("inspector");
            }}
            onDropCatalogCamera={handleDropCatalogCamera}
            onDropGlbPreset={handleDropGlbPreset}
            onDropWallPreset={handleDropWallPreset}
            onCreateWall={(x1M, y1M, x2M, y2M, wallType) => {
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
            }}
            onLiveScenePreview={(previewScene) => {
              setBackendAnalyses(null);
              setScene(previewScene);
            }}
            onCommitSceneDrag={(beforeSnapshot, updatedScene, label) => {
              const cmd = new SnapshotMutationCommand(
                label,
                () => structuredClone(updatedScene),
                beforeSnapshot
              );
              historyRef.current.executeCommand(cmd, beforeSnapshot);
              setScene(updatedScene);
              setHistoryTick((t) => t + 1);
            }}
            onFinishCalibrationLine={(pxDist) => setPendingCalibPx(pxDist)}
          />

          {/* Diálogo de Calibración Métrica Visual */}
          {pendingCalibPx !== null && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-xs">
              <form
                onSubmit={confirmScaleCalibration}
                className="w-88 rounded-xl border border-amber-500/60 bg-slate-900 p-4 shadow-2xl"
              >
                <h3 className="text-sm font-bold text-amber-400">
                  Calibración Visual de Escala Real
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  Longitud medida sobre el plano:{" "}
                  <strong className="text-white">{pendingCalibPx.toFixed(1)} píxeles</strong>.
                  Ingresa a cuántos metros reales equivale este segmento:
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    autoFocus
                    value={calibRealMetersInput}
                    onChange={(e) => setCalibRealMetersInput(e.target.value)}
                    className="flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                  />
                  <span className="text-xs font-semibold text-slate-400">metros</span>
                </div>
                <div className="mt-4 flex justify-end gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingCalibPx(null);
                      setToolMode("select");
                    }}
                    className="rounded bg-slate-800 px-3 py-1.5 text-slate-300 hover:bg-slate-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-amber-600 px-3.5 py-1.5 font-semibold text-white hover:bg-amber-500"
                  >
                    Aplicar Escala
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>

        {/* Columna Derecha: Visor 3D POV Exacto + Elevación Lateral */}
        <section className="col-span-4 flex h-full flex-col overflow-hidden border-l border-slate-800">
          <div className="h-[64%] border-b border-slate-800">
            <Viewport3DPov
              ref={viewport3dRef}
              scene={scene}
              activeCameraId={activePovCamera?.id ?? null}
              analyses={activeAnalyses}
              onSelectCamera={(camId) => {
                setSelected({ kind: "camera", id: camId });
                setLeftTab("inspector");
              }}
            />
          </div>
          <div className="h-[36%]">
            <SideElevationCanvas
              camera={activePovCamera}
              analysis={activePovAnalysis}
              objects={scene.objects}
            />
          </div>
        </section>
      </div>

      {/* Modal CRUD del Catálogo Sincronizado */}
      <CatalogManagerModal
        isOpen={isCatalogOpen}
        catalog={catalog}
        onClose={() => setIsCatalogOpen(false)}
        onSaveItem={handleSaveCatalogItem}
        onDeleteItem={handleDeleteCatalogItem}
        onImportCsv={handleImportCatalogCsv}
      />

      {/* Notificación Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-md rounded-lg border border-sky-500/60 bg-slate-900/95 px-4 py-2.5 text-xs font-medium text-sky-100 shadow-2xl animate-fadeIn">
          {toast}
        </div>
      )}
    </div>
  );
}
