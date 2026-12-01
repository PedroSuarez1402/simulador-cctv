/**
 * Capa de Presentación - Espacio 3D: Viewport3DFrameHelper
 * Responsabilidad Única (SRP): Calcular los objetivos DORI/LPR visibles en el cono
 * de la cámara activa y el estilo de encuadre CSS según categoría óptica (fisheye,
 * multisensor, rectilínea o vista global).
 */
import type React from "react";
import {
  CameraCatalogItem,
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  SceneObjectCatalogItem,
} from "@/domain/types";
import { ResolvedCameraSpecs } from "@/domain/optics/CameraMetadataResolver";
import {
  evaluateVehicleLpr,
  isVehicleSceneObject,
} from "@/domain/optics/LprAnalysisEngine";
import { evaluateTargetTelemetry } from "@/domain/optics/OpticalStrategy";
import { isTargetVisibleFromCamera } from "@/domain/optics/TargetVisibilityEvaluator";
import type { VisibleTargetHudItem } from "./Viewport3DHud";

export function buildVisibleTargetsHud(
  activeCamera: PlacedCamera | null,
  objects: PlacedSceneObject[],
  walls: PlacedWall[],
  catalog?: CameraCatalogItem[],
  objectsCatalog?: SceneObjectCatalogItem[]
): VisibleTargetHudItem[] {
  if (!activeCamera) return [];
  const lprActive = Boolean(activeCamera.lprEnabled);

  const items = objects
    .filter((o) => isTargetVisibleFromCamera(activeCamera, o, walls, objects, catalog))
    .map((o) => {
      const telemetry = evaluateTargetTelemetry(
        activeCamera,
        o.xMeters,
        o.yMeters,
        o.heightM,
        catalog
      );
      const lprEvaluation =
        lprActive && isVehicleSceneObject(o, objectsCatalog)
          ? evaluateVehicleLpr(activeCamera, o, catalog)
          : null;
      return {
        id: o.id,
        label: o.label,
        ...telemetry,
        lprEvaluation,
      };
    });

  items.sort((a, b) => {
    if (lprActive && Boolean(a.lprEvaluation) !== Boolean(b.lprEvaluation)) {
      return a.lprEvaluation ? -1 : 1;
    }
    return a.distanceM - b.distanceM;
  });

  return items.slice(0, 12);
}

export function computeViewportFrameStyle(
  viewMode: "pov" | "orbit",
  activeSpecs: ResolvedCameraSpecs | null,
  pixelatedCss: "auto" | "pixelated"
): React.CSSProperties {
  if (viewMode === "orbit") {
    return { width: "100%", height: "100%", imageRendering: pixelatedCss };
  }

  if (activeSpecs?.category === "fisheye") {
    return {
      width: "min(92cqw, 92cqh)",
      height: "min(92cqw, 92cqh)",
      imageRendering: pixelatedCss,
    };
  }

  if (activeSpecs?.category === "multisensor") {
    return {
      width: "min(98cqw, calc(98cqh * 3.5556))",
      height: "min(98cqh, calc(98cqw / 3.5556))",
      imageRendering: pixelatedCss,
    };
  }

  const rectilinearAr = Math.max(0.5, Math.min(3.0, activeSpecs?.aspectRatio ?? 16 / 9));
  return {
    width: `min(100cqw, calc(100cqh * ${rectilinearAr.toFixed(4)}))`,
    height: `min(100cqh, calc(100cqw / ${rectilinearAr.toFixed(4)}))`,
    imageRendering: pixelatedCss,
  };
}
