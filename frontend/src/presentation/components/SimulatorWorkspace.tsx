"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Box,
  BrickWall,
  Ruler,
  FileUp,
  FileDown,
  FileText,
  Undo2,
  Redo2,
  Database,
  Save,
  Trash2,
  Copy,
  MousePointer,
  Hand,
  Eye,
  RotateCcw,
  LogOut,
  KeyRound,
  User as UserIcon,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/presentation/context/AuthContext";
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
import {
  Iec62676OpticalStrategy,
  parseLensSpec,
} from "@/domain/optics/OpticalStrategy";
import {
  CommandHistoryManager,
  SnapshotMutationCommand,
} from "@/domain/commands/ProjectCommands";
import { createInitialDemoProject } from "@/domain/demo/DemoProjectFactory";
import { CctvApiFacade } from "@/infrastructure/api/CctvApiFacade";
import {
  ActiveToolMode,
  Canvas2DViewport,
  Canvas2DViewportHandle,
  SelectedEntityRef,
} from "./Canvas2DViewport";
import { Viewport3DPov, Viewport3DPovHandle } from "./Viewport3DPov";
import { SideElevationCanvas } from "./SideElevationCanvas";
import { CatalogManagerModal } from "./CatalogManagerModal";

const opticalStrategy = new Iec62676OpticalStrategy();

function fileToBase64DataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Error leyendo archivo local"));
    reader.readAsDataURL(file);
  });
}

function measureImageDimensions(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 1200, h: img.naturalHeight || 750 });
    img.onerror = () => reject(new Error("Imagen no válida"));
    img.src = dataUrl;
  });
}

export function SimulatorWorkspace() {
  const [mounted, setMounted] = useState(false);
  const [scene, setScene] = useState<ProjectSceneState>(() => ({
    projectName: "Cargando...",
    author: "Ingeniería CCTV",
    organization: "Simulador CCTV",
    notes: "",
    floorPlan: {
      name: "Demo",
      dataUrl: null,
      widthPx: 1200,
      heightPx: 750,
      scalePxPerMeter: 25,
    },
    cameras: [],
    walls: [],
    objects: [],
  }));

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

  const { user, logout, openChangePasswordModal } = useAuth();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const [backendHealth, setBackendHealth] = useState<{
    nodeOnline: boolean;
    pythonOnline: boolean;
  }>({ nodeOnline: false, pythonOnline: false });
  const [backendAnalyses, setBackendAnalyses] = useState<
    Record<string, CameraAnalysisResult> | null
  >(null);

  // Calibration modal state
  const [pendingCalibPx, setPendingCalibPx] = useState<number | null>(null);
  const [calibRealMetersInput, setCalibRealMetersInput] = useState("10.0");

  // Status toast & export spinner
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

  // Client-side initialization (demo floor plan + backend sync)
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

  // Instant 60fps client-side optical + 2D blind-spot calculation
  const clientAnalyses = useMemo(() => {
    const map: Record<string, CameraAnalysisResult> = {};
    for (const cam of scene.cameras) {
      map[cam.id] = opticalStrategy.analyzeCamera(cam, scene.walls, scene.objects);
    }
    return map;
  }, [scene.cameras, scene.walls, scene.objects]);

  // Debounced authoritative verification with backend-node -> backend-python REST engine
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

  // Execute reversible mutation via Command Pattern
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

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete)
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

  // --- Feature 1: Upload Base Floor Plan (PDF or Image) & Visual Scale Calibration ---

  const handleFloorPlanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await fileToBase64DataUrl(file);
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        notifyToast("Rasterizando plano PDF en motor Python (pypdfium2)...");
        const converted = await CctvApiFacade.convertPdfFloorPlan(dataUrl);
        applyMutation("Cargar plano PDF", (draft) => {
          draft.floorPlan = {
            name: file.name,
            dataUrl: converted.dataUrl,
            widthPx: converted.width,
            heightPx: converted.height,
            scalePxPerMeter: draft.floorPlan.scalePxPerMeter,
          };
          return draft;
        });
        notifyToast(
          `Plano PDF cargado (${converted.width}×${converted.height}px). Usa 'Calibrar Escala' para ajustar metros reales.`
        );
      } else {
        const dims = await measureImageDimensions(dataUrl);
        applyMutation("Cargar plano de imagen", (draft) => {
          draft.floorPlan = {
            name: file.name,
            dataUrl,
            widthPx: dims.w,
            heightPx: dims.h,
            scalePxPerMeter: draft.floorPlan.scalePxPerMeter,
          };
          return draft;
        });
        notifyToast(
          `Plano '${file.name}' cargado (${dims.w}×${dims.h}px). Usa 'Calibrar Escala' para definir la medida real.`
        );
      }
      setTimeout(() => canvas2dRef.current?.fitToScreen(), 80);
    } catch (err) {
      notifyToast(err instanceof Error ? err.message : String(err));
    } finally {
      e.target.value = "";
    }
  };

  const confirmScaleCalibration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingCalibPx) return;
    const realMeters = parseFloat(calibRealMetersInput);
    if (!Number.isFinite(realMeters) || realMeters <= 0.05) {
      notifyToast("Ingresa una distancia real válida en metros (> 0.05 m).");
      return;
    }
    const newScale = Number((pendingCalibPx / realMeters).toFixed(3));
    const oldScale = scene.floorPlan.scalePxPerMeter || 25;
    const ratio = oldScale / newScale;

    applyMutation(`Calibrar escala a ${newScale.toFixed(2)} px/m`, (draft) => {
      draft.floorPlan.scalePxPerMeter = newScale;
      // Preserve visual pixel positions of existing elements on the newly calibrated plan
      for (const c of draft.cameras) {
        c.xMeters = Number((c.xMeters * ratio).toFixed(2));
        c.yMeters = Number((c.yMeters * ratio).toFixed(2));
      }
      for (const w of draft.walls) {
        w.x1Meters = Number((w.x1Meters * ratio).toFixed(2));
        w.y1Meters = Number((w.y1Meters * ratio).toFixed(2));
        w.x2Meters = Number((w.x2Meters * ratio).toFixed(2));
        w.y2Meters = Number((w.y2Meters * ratio).toFixed(2));
      }
      for (const o of draft.objects) {
        o.xMeters = Number((o.xMeters * ratio).toFixed(2));
        o.yMeters = Number((o.yMeters * ratio).toFixed(2));
      }
      return draft;
    });

    setPendingCalibPx(null);
    setToolMode("select");
    notifyToast(`Escala calibrada con éxito: ${newScale.toFixed(2)} píxeles por metro.`);
  };

  // --- Feature 2: Drag & Drop Cameras, Walls, and .glb 3D Objects ---

  const handleDropCatalogCamera = (catalogId: string, xMeters: number, yMeters: number) => {
    const spec = catalog.find((c) => c.id === catalogId) ?? catalog[0];
    if (!spec) return;
    const newId = `cam-${Date.now().toString(36).slice(-5)}`;
    const parsedLens = parseLensSpec(spec.lensSpec);
    applyMutation("Insertar cámara en plano", (draft) => {
      const idx = draft.cameras.length + 1;
      draft.cameras.push({
        id: newId,
        catalogId: spec.id,
        name: `CAM-${String(idx).padStart(2, "0")}`,
        brand: spec.brand,
        model: spec.model,
        xMeters,
        yMeters,
        mountHeightM: 3.0,
        panDeg: 0,
        tiltDeg: 16,
        focalLengthMm: spec.defaultFocalMm || parsedLens.minMm,
        lensSpec: spec.lensSpec,
        sensorWidthMm: spec.sensorWidthMm,
        sensorHeightMm: spec.sensorHeightMm,
        megapixels: spec.megapixels,
        maxReachM: spec.defaultReachM,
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
    applyMutation(`Insertar ${preset.label}`, (draft) => {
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

  // --- Feature 5: Synchronized Camera Catalog Handlers (Observer Pattern) ---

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

    // Synchronize all placed cameras matching savedItem.id in active model immediately!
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

  // --- Feature 6: Export Professional Project Reports in PDF and Word (.docx) ---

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
          analysis: activeAnalyses[cam.id] ?? opticalStrategy.analyzeCamera(cam, scene.walls, scene.objects),
          povSnapshotDataUrl: povMap[cam.id] ?? null,
        })),
      });
      notifyToast(`Informe profesional ${format.toUpperCase()} exportado correctamente.`);
    } catch (err) {
      notifyToast(err instanceof Error ? err.message : String(err));
    } finally {
      setExportingFormat(null);
    }
  };

  const handleSaveProject = async () => {
    try {
      const id = await CctvApiFacade.saveProjectToServer(scene, savedProjectId);
      setSavedProjectId(id);
      notifyToast(`Proyecto guardado en servidor Node.js (ID: ${id}).`);
    } catch (err) {
      localStorage.setItem("simulador_cctv_backup", JSON.stringify(scene));
      notifyToast(
        err instanceof Error
          ? `${err.message}. Respaldo guardado localmente.`
          : "Proyecto respaldado localmente."
      );
    }
  };

  // Resolve currently selected entities for inspector & 3D POV
  const selectedCamera: PlacedCamera | null =
    selected?.kind === "camera"
      ? scene.cameras.find((c) => c.id === selected.id) ?? null
      : null;
  const activePovCamera: PlacedCamera | null =
    selectedCamera ?? scene.cameras[0] ?? null;
  const activePovAnalysis = activePovCamera ? activeAnalyses[activePovCamera.id] ?? null : null;

  const selectedWall: PlacedWall | null =
    selected?.kind === "wall" ? scene.walls.find((w) => w.id === selected.id) ?? null : null;
  const selectedObject: PlacedSceneObject | null =
    selected?.kind === "object"
      ? scene.objects.find((o) => o.id === selected.id) ?? null
      : null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Top Engineering Header */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3.5 py-2">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 font-bold text-white shadow">
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-white">
                  Simulador CCTV
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    backendHealth.nodeOnline && backendHealth.pythonOnline
                      ? "bg-emerald-950 text-emerald-300 border border-emerald-700/60"
                      : "bg-amber-950 text-amber-300 border border-amber-700/60"
                  }`}
                >
                  {backendHealth.nodeOnline && backendHealth.pythonOnline
                    ? "API Node + Motor Python Activos"
                    : "Modo Autónomo Local"}
                </span>
              </div>
              <input
                value={scene.projectName}
                onChange={(e) =>
                  setScene((prev) => ({ ...prev, projectName: e.target.value }))
                }
                className="w-60 bg-transparent text-xs text-slate-300 outline-none focus:text-sky-300"
                title="Nombre del proyecto"
              />
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          {/* Floorplan & Scale Calibration Controls */}
          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
            <FileUp className="h-3.5 w-3.5 text-sky-400" />
            <span>Cargar Plano (PDF / Img)</span>
            <input
              type="file"
              accept=".pdf,image/*"
              onChange={handleFloorPlanUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() =>
              setToolMode((m) => (m === "calibrate_scale" ? "select" : "calibrate_scale"))
            }
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              toolMode === "calibrate_scale"
                ? "border-amber-500 bg-amber-600 text-white"
                : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            <span>Calibrar Escala</span>
          </button>

          {/* Undo / Redo */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!historyRef.current.canUndo}
              className="rounded p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              title="Deshacer (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!historyRef.current.canRedo}
              className="rounded p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
              title="Rehacer (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Right Actions: Catalog, Save, Export PDF & Word */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCatalogOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-sky-700/60 bg-sky-950/70 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-900/70"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Catálogo ({catalog.length})</span>
          </button>

          <button
            type="button"
            onClick={handleSaveProject}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <Save className="h-3.5 w-3.5 text-emerald-400" />
            <span>Guardar</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExportReport("pdf")}
            className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-rose-500 disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{exportingFormat === "pdf" ? "Generando PDF..." : "Exportar PDF"}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleExportReport("docx")}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-indigo-500 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{exportingFormat === "docx" ? "Generando Word..." : "Exportar Word"}</span>
          </button>

          {/* User Session Pill & Dropdown */}
          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/90 pl-1.5 pr-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700 transition"
              >
                {user.foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.foto_url}
                    alt={user.nombre}
                    className="h-6 w-6 rounded-full object-cover border border-sky-500/50"
                  />
                ) : (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-700 text-[11px] font-bold text-white uppercase">
                    {user.nombre ? user.nombre.charAt(0) : "U"}
                  </div>
                )}
                <div className="flex flex-col text-left leading-tight">
                  <span className="font-semibold text-white max-w-[120px] truncate text-[11px]">
                    {user.nombre}
                  </span>
                  <span className="text-[9px] text-sky-400 max-w-[120px] truncate">
                    {user.cargo || user.email}
                  </span>
                </div>
                <ChevronDown className="h-3 w-3 text-slate-400 ml-0.5" />
              </button>

              {isUserMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setIsUserMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-xl animate-fadeIn">
                    <div className="px-2.5 py-2 border-b border-slate-800 mb-1">
                      <p className="text-xs font-bold text-white truncate">{user.nombre}</p>
                      <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
                      {user.cargo && (
                        <p className="mt-1 text-[10px] text-sky-400 bg-sky-950/70 border border-sky-800/40 rounded px-1.5 py-0.5 inline-block">
                          {user.cargo}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        openChangePasswordModal();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                      <span>Cambiar contraseña</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-950/50 transition mt-1"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Cerrar sesión</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main 3-Column Engineering Layout */}
      <div className="grid flex-1 grid-cols-12 overflow-hidden">
        {/* Left Sidebar: Drag & Drop Palette + Properties Inspector */}
        <aside className="col-span-3 flex flex-col overflow-hidden border-r border-slate-800 bg-slate-900/95 xl:col-span-2">
          {/* Tool Mode Quick Strip */}
          <div className="grid grid-cols-4 gap-1 border-b border-slate-800 p-2 text-[11px]">
            <button
              type="button"
              onClick={() => setToolMode("select")}
              className={`flex flex-col items-center gap-0.5 rounded py-1.5 ${
                toolMode === "select"
                  ? "bg-sky-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <MousePointer className="h-3.5 w-3.5" />
              <span>Selec.</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode("pan")}
              className={`flex flex-col items-center gap-0.5 rounded py-1.5 ${
                toolMode === "pan"
                  ? "bg-sky-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
              <span>Mover</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode("draw_wall_muro")}
              className={`flex flex-col items-center gap-0.5 rounded py-1.5 ${
                toolMode === "draw_wall_muro"
                  ? "bg-amber-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <BrickWall className="h-3.5 w-3.5" />
              <span>Muro</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode("draw_wall_vidrio")}
              className={`flex flex-col items-center gap-0.5 rounded py-1.5 ${
                toolMode === "draw_wall_vidrio"
                  ? "bg-cyan-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Vidrio</span>
            </button>
          </div>

          {/* Sidebar Tabs */}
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
              Librería (Arrastrar)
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

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {leftTab === "palette" ? (
              <div className="flex flex-col gap-4">
                {/* Cameras Drag Section */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-[10px] text-slate-400">
                      Cámaras (Arrastrar al Plano)
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {catalog.map((c) => (
                      <div
                        key={c.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            "application/simulador-cctv-item",
                            JSON.stringify({ dropType: "catalog_camera", idOrType: c.id })
                          );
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

                {/* Walls Drag Section */}
                <div>
                  <span className="mb-1.5 block font-semibold uppercase tracking-wider text-[10px] text-slate-400">
                    Cerramientos (Arrastrar o Dibujar)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData(
                          "application/simulador-cctv-item",
                          JSON.stringify({ dropType: "wall_segment", idOrType: "muro" })
                        )
                      }
                      onClick={() => setToolMode("draw_wall_muro")}
                      className="cursor-grab rounded-lg border border-slate-800 bg-slate-950 p-2 text-center hover:border-amber-500/70"
                    >
                      <div className="font-semibold text-slate-200">Muro Opaco</div>
                      <div className="text-[10px] text-slate-400">Genera sombra</div>
                    </div>
                    <div
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData(
                          "application/simulador-cctv-item",
                          JSON.stringify({ dropType: "wall_segment", idOrType: "vidrio" })
                        )
                      }
                      onClick={() => setToolMode("draw_wall_vidrio")}
                      className="cursor-grab rounded-lg border border-slate-800 bg-slate-950 p-2 text-center hover:border-cyan-500/70"
                    >
                      <div className="font-semibold text-cyan-300">Muro Vidrio</div>
                      <div className="text-[10px] text-slate-400">Visión libre</div>
                    </div>
                  </div>
                </div>

                {/* 3D .glb Objects Drag Section */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-[10px] text-slate-400">
                      Objetos 3D (.glb Optimizados)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {GLB_OBJECT_PRESETS.map((p) => (
                      <div
                        key={p.type}
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData(
                            "application/simulador-cctv-item",
                            JSON.stringify({ dropType: "glb_object", idOrType: p.type })
                          )
                        }
                        className="flex cursor-grab items-center justify-between rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 hover:border-emerald-500/70 active:cursor-grabbing"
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

                  <label className="mt-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-700 bg-slate-950/60 py-2 text-[11px] font-medium text-sky-400 hover:border-sky-500">
                    <FileUp className="h-3.5 w-3.5" />
                    <span>Importar archivo .glb propio</span>
                    <input
                      type="file"
                      accept=".glb"
                      onChange={handleCustomGlbUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Display toggles */}
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={showAllDoriCones}
                      onChange={(e) => setShowAllDoriCones(e.target.checked)}
                      className="accent-sky-500"
                    />
                    <span>Mostrar conos DORI de todas las cámaras</span>
                  </label>
                </div>
              </div>
            ) : (
              /* Inspector Tab */
              <div className="flex flex-col gap-3">
                {selectedCamera ? (
                  (() => {
                    const camLens = parseLensSpec(selectedCamera.lensSpec);
                    const camAn = activeAnalyses[selectedCamera.id];
                    const updateCam = (patch: Partial<PlacedCamera>) => {
                      applyMutation("Actualizar parámetros de cámara", (draft) => {
                        const target = draft.cameras.find((c) => c.id === selectedCamera.id);
                        if (target) Object.assign(target, patch);
                        return draft;
                      });
                    };
                    return (
                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sky-400">
                            Cámara Seleccionada
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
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
                              className="rounded bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
                              title="Duplicar cámara (Prototype)"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                applyMutation("Eliminar cámara", (draft) => {
                                  draft.cameras = draft.cameras.filter(
                                    (c) => c.id !== selectedCamera.id
                                  );
                                  return draft;
                                });
                                setSelected(null);
                              }}
                              className="rounded bg-red-950/70 p-1.5 text-red-400 hover:bg-red-900/70"
                              title="Eliminar cámara"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <label className="flex flex-col gap-1">
                          <span className="text-slate-400">Etiqueta / Identificador</span>
                          <input
                            value={selectedCamera.name}
                            onChange={(e) => updateCam({ name: e.target.value })}
                            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                          />
                        </label>

                        {/* Dynamic Lens Control (Fixed vs Varifocal Slider vs Multifocal Selector) */}
                        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-slate-400">Distancia Focal (mm)</span>
                            <span className="font-bold text-sky-400">
                              {selectedCamera.focalLengthMm.toFixed(1)} mm
                            </span>
                          </div>
                          {camLens.kind === "varifocal" ? (
                            <input
                              type="range"
                              min={camLens.minMm}
                              max={camLens.maxMm}
                              step={0.1}
                              value={selectedCamera.focalLengthMm}
                              onChange={(e) =>
                                updateCam({ focalLengthMm: parseFloat(e.target.value) })
                              }
                              className="w-full accent-sky-500"
                            />
                          ) : camLens.kind === "multifocal" ? (
                            <div className="flex flex-wrap gap-1">
                              {camLens.optionsMm.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => updateCam({ focalLengthMm: opt })}
                                  className={`rounded px-2 py-0.5 text-[11px] ${
                                    Math.abs(selectedCamera.focalLengthMm - opt) < 0.05
                                      ? "bg-sky-600 text-white"
                                      : "bg-slate-800 text-slate-300"
                                  }`}
                                >
                                  {opt} mm
                                </button>
                              ))}
                            </div>
                          ) : (
                            <input
                              type="number"
                              step="0.1"
                              min={1.0}
                              max={200}
                              value={selectedCamera.focalLengthMm}
                              onChange={(e) =>
                                updateCam({
                                  focalLengthMm: parseFloat(e.target.value) || 2.8,
                                })
                              }
                              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                            />
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Altura Montaje (m)</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0.5}
                              max={25}
                              value={selectedCamera.mountHeightM}
                              onChange={(e) =>
                                updateCam({
                                  mountHeightM: parseFloat(e.target.value) || 3.0,
                                })
                              }
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Inclinación Tilt (°)</span>
                            <input
                              type="number"
                              step="1"
                              min={0}
                              max={85}
                              value={selectedCamera.tiltDeg}
                              onChange={(e) =>
                                updateCam({
                                  tiltDeg: Math.max(0, Math.min(85, parseFloat(e.target.value) || 0)),
                                })
                              }
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Orientación Pan (°)</span>
                            <input
                              type="number"
                              step="1"
                              value={selectedCamera.panDeg}
                              onChange={(e) =>
                                updateCam({ panDeg: parseFloat(e.target.value) || 0 })
                              }
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Alcance Máx (m)</span>
                            <input
                              type="number"
                              step="1"
                              min={4}
                              max={150}
                              value={selectedCamera.maxReachM}
                              onChange={(e) =>
                                updateCam({ maxReachM: parseFloat(e.target.value) || 20 })
                              }
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Megapíxeles (MP)</span>
                            <input
                              type="number"
                              step="0.5"
                              min={0.5}
                              max={64}
                              value={selectedCamera.megapixels}
                              onChange={(e) =>
                                updateCam({ megapixels: parseFloat(e.target.value) || 4 })
                              }
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-slate-400">Sensor Ancho (mm)</span>
                            <input
                              type="number"
                              step="0.05"
                              min={1.2}
                              max={36}
                              value={selectedCamera.sensorWidthMm}
                              onChange={(e) =>
                                updateCam({ sensorWidthMm: parseFloat(e.target.value) || 5.37 })
                              }
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                            />
                          </label>
                        </div>

                        {/* Live Optical & DORI Readout Card */}
                        {camAn && (
                          <div className="mt-1 rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[11px]">
                            <div className="mb-1.5 font-semibold text-slate-200">
                              Resultados Ópticos & DORI
                            </div>
                            <div className="grid grid-cols-2 gap-y-1 text-slate-400">
                              <span>HFOV / VFOV:</span>
                              <span className="text-right font-semibold text-white">
                                {camAn.hfovDeg}° / {camAn.vfovDeg}°
                              </span>
                              <span>Punto Ciego Basal:</span>
                              <span className="text-right font-semibold text-red-400">
                                {camAn.deadZoneM} m
                              </span>
                              <span>Sombra Obstáculos:</span>
                              <span className="text-right font-semibold text-amber-300">
                                {(camAn.occludedAreaRatio * 100).toFixed(1)}%
                              </span>
                            </div>
                            <div className="mt-2 space-y-1 border-t border-slate-800 pt-2">
                              {camAn.doriBands.map((b) => (
                                <div key={b.level} className="flex items-center justify-between">
                                  <span className="flex items-center gap-1.5">
                                    <span
                                      className="inline-block h-2 w-2 rounded-full"
                                      style={{ backgroundColor: b.colorHex }}
                                    />
                                    {b.labelEs}
                                  </span>
                                  <span className="font-mono text-white">
                                    {b.startM}–{b.endM} m
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : selectedWall ? (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-400">Muro / Cerramiento</span>
                      <button
                        type="button"
                        onClick={() => {
                          applyMutation("Eliminar muro", (draft) => {
                            draft.walls = draft.walls.filter((w) => w.id !== selectedWall.id);
                            return draft;
                          });
                          setSelected(null);
                        }}
                        className="rounded bg-red-950/70 p-1.5 text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <label className="flex flex-col gap-1">
                      <span className="text-slate-400">Material Óptico</span>
                      <select
                        value={selectedWall.wallType}
                        onChange={(e) =>
                          applyMutation("Cambiar tipo de muro", (draft) => {
                            const w = draft.walls.find((x) => x.id === selectedWall.id);
                            if (w) w.wallType = e.target.value as WallType;
                            return draft;
                          })
                        }
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                      >
                        <option value="muro">Muro Opaco (Genera ángulo ciego)</option>
                        <option value="vidrio">División de Vidrio (Transparente)</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-slate-400">Altura del Muro (m)</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0.3}
                        max={15}
                        value={selectedWall.heightM}
                        onChange={(e) =>
                          applyMutation("Cambiar altura de muro", (draft) => {
                            const w = draft.walls.find((x) => x.id === selectedWall.id);
                            if (w) w.heightM = parseFloat(e.target.value) || 3.0;
                            return draft;
                          })
                        }
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                      />
                    </label>
                  </div>
                ) : selectedObject ? (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-400">Objeto 3D (.glb)</span>
                      <button
                        type="button"
                        onClick={() => {
                          applyMutation("Eliminar objeto 3D", (draft) => {
                            draft.objects = draft.objects.filter(
                              (o) => o.id !== selectedObject.id
                            );
                            return draft;
                          });
                          setSelected(null);
                        }}
                        className="rounded bg-red-950/70 p-1.5 text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <label className="flex flex-col gap-1">
                      <span className="text-slate-400">Etiqueta</span>
                      <input
                        value={selectedObject.label}
                        onChange={(e) =>
                          applyMutation("Renombrar objeto", (draft) => {
                            const o = draft.objects.find((x) => x.id === selectedObject.id);
                            if (o) o.label = e.target.value;
                            return draft;
                          })
                        }
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Rotación (°)</span>
                        <input
                          type="number"
                          step="15"
                          value={selectedObject.rotationDeg}
                          onChange={(e) =>
                            applyMutation("Rotar objeto 3D", (draft) => {
                              const o = draft.objects.find((x) => x.id === selectedObject.id);
                              if (o) o.rotationDeg = parseFloat(e.target.value) || 0;
                              return draft;
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Altura 3D (m)</span>
                        <input
                          type="number"
                          step="0.1"
                          min={0.2}
                          max={20}
                          value={selectedObject.heightM}
                          onChange={(e) =>
                            applyMutation("Ajustar altura objeto", (draft) => {
                              const o = draft.objects.find((x) => x.id === selectedObject.id);
                              if (o) o.heightM = parseFloat(e.target.value) || 1.75;
                              return draft;
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Ancho (m)</span>
                        <input
                          type="number"
                          step="0.1"
                          min={0.2}
                          max={20}
                          value={selectedObject.widthM}
                          onChange={(e) =>
                            applyMutation("Ajustar ancho objeto", (draft) => {
                              const o = draft.objects.find((x) => x.id === selectedObject.id);
                              if (o) o.widthM = parseFloat(e.target.value) || 1.0;
                              return draft;
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-slate-400">Fondo (m)</span>
                        <input
                          type="number"
                          step="0.1"
                          min={0.2}
                          max={20}
                          value={selectedObject.depthM}
                          onChange={(e) =>
                            applyMutation("Ajustar fondo objeto", (draft) => {
                              const o = draft.objects.find((x) => x.id === selectedObject.id);
                              if (o) o.depthM = parseFloat(e.target.value) || 1.0;
                              return draft;
                            })
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-white"
                        />
                      </label>
                    </div>

                    <label className="mt-1 flex cursor-pointer items-center gap-2 text-slate-300">
                      <input
                        type="checkbox"
                        checked={selectedObject.blocksVision}
                        onChange={(e) =>
                          applyMutation("Cambiar oclusión de objeto", (draft) => {
                            const o = draft.objects.find((x) => x.id === selectedObject.id);
                            if (o) o.blocksVision = e.target.checked;
                            return draft;
                          })
                        }
                        className="accent-amber-500"
                      />
                      <span>Genera sombra / punto ciego en 2D</span>
                    </label>
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-slate-400">
                    Haz clic sobre cualquier cámara, muro u objeto 3D en el lienzo 2D para editar sus parámetros técnicos.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const demo = createInitialDemoProject();
                    applyMutation("Restaurar escena base", () => demo);
                    setSelected({ kind: "camera", id: "cam-01" });
                    setTimeout(() => canvas2dRef.current?.fitToScreen(), 60);
                  }}
                  className="mt-4 flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 py-1.5 text-[11px] text-slate-400 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restaurar Escena Demo</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Center Interactive 2D Floor Plan Canvas */}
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

          {/* Visual Scale Calibration Popover Dialog */}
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

        {/* Right Split Column: Exact 3D Camera POV + Lateral Elevation Profile */}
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

      {/* Synchronized Camera Catalog Modal */}
      <CatalogManagerModal
        isOpen={isCatalogOpen}
        catalog={catalog}
        onClose={() => setIsCatalogOpen(false)}
        onSaveItem={handleSaveCatalogItem}
        onDeleteItem={handleDeleteCatalogItem}
        onImportCsv={handleImportCatalogCsv}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-md rounded-lg border border-sky-500/60 bg-slate-900/95 px-4 py-2.5 text-xs font-medium text-sky-100 shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
