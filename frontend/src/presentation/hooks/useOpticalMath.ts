/**
 * Capa de Presentación: Custom Hook useOpticalMath
 * Envuelve las llamadas al motor óptico Iec62676OpticalStrategy y evaluateTargetTelemetry,
 * memoizando y entregando las métricas DORI, alcances y oclusiones 2D listos para renderizar.
 */
import { useMemo } from "react";
import {
  CameraAnalysisResult,
  PlacedCamera,
  ProjectSceneState,
} from "@/domain/types";
import {
  Iec62676OpticalStrategy,
  evaluateTargetTelemetry,
} from "@/domain/optics/OpticalStrategy";

const opticalStrategy = new Iec62676OpticalStrategy();

export interface VisibleTargetTelemetry {
  id: string;
  label: string;
  distanceM: number;
  ppm: number;
  doriLabel: string;
  doriColor: string;
  inHorizontalCone: boolean;
}

export interface UseOpticalMathResult {
  analyses: Record<string, CameraAnalysisResult>;
  activeCamera: PlacedCamera | null;
  activeAnalysis: CameraAnalysisResult | null;
  visibleTargetsHud: VisibleTargetTelemetry[];
  analyzeCamera: (cam: PlacedCamera) => CameraAnalysisResult;
}

export function useOpticalMath(
  scene: ProjectSceneState,
  activeCameraId?: string | null
): UseOpticalMathResult {
  // 1. Calcula los análisis DORI y oclusión 2D para todas las cámaras de la escena
  const analyses = useMemo(() => {
    const map: Record<string, CameraAnalysisResult> = {};
    for (const cam of scene.cameras) {
      map[cam.id] = opticalStrategy.analyzeCamera(cam, scene.walls, scene.objects);
    }
    return map;
  }, [scene.cameras, scene.walls, scene.objects]);

  // 2. Determina la cámara activa actual
  const activeCamera = useMemo<PlacedCamera | null>(() => {
    if (activeCameraId) {
      const found = scene.cameras.find((c) => c.id === activeCameraId);
      if (found) return found;
    }
    return scene.cameras[0] ?? null;
  }, [scene.cameras, activeCameraId]);

  // 3. Obtiene el análisis específico de la cámara activa
  const activeAnalysis = useMemo<CameraAnalysisResult | null>(() => {
    if (!activeCamera) return null;
    return analyses[activeCamera.id] ?? null;
  }, [activeCamera, analyses]);

  // 4. Evalúa la telemetría DORI / PPM en vivo para los obstáculos dentro del cono horizontal
  const visibleTargetsHud = useMemo<VisibleTargetTelemetry[]>(() => {
    if (!activeCamera) return [];
    return scene.objects
      .map((o) => ({
        id: o.id,
        label: o.label,
        ...evaluateTargetTelemetry(activeCamera, o.xMeters, o.yMeters, o.heightM),
      }))
      .filter((t) => t.inHorizontalCone && t.distanceM <= activeCamera.maxReachM * 1.15)
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 3);
  }, [activeCamera, scene.objects]);

  const analyzeCamera = (cam: PlacedCamera): CameraAnalysisResult => {
    return analyses[cam.id] ?? opticalStrategy.analyzeCamera(cam, scene.walls, scene.objects);
  };

  return {
    analyses,
    activeCamera,
    activeAnalysis,
    visibleTargetsHud,
    analyzeCamera,
  };
}
