/**
 * Capa de Presentación - Espacio 3D: PovSnapshotCapturer
 * Responsabilidad Única (SRP): Capturar de forma masiva los renders WebGL POV
 * de todas las cámaras del proyecto y estampar su membrete técnico en Canvas 2D
 * para la generación de informes PDF y Word.
 */
import * as THREE from "three";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  GlobalOffset3D,
  PlacedCamera,
} from "@/domain/types";
import { resolvePlacedCameraSpecs } from "@/domain/optics/CameraMetadataResolver";
import { ResolutionDegradationDecorator } from "@/infrastructure/three/ResolutionDecorator";
import { ThreeSceneContext } from "@/presentation/hooks/useThreeScene";
import { CameraManager3D } from "./CameraManager3D";

export interface CaptureAllPovsOptions {
  ctx: ThreeSceneContext;
  cameras: PlacedCamera[];
  catalog?: CameraCatalogItem[];
  analyses: Record<string, CameraAnalysisResult>;
  worldOffset: GlobalOffset3D;
  width?: number;
  height?: number;
}

export class PovSnapshotCapturer {
  public static captureAll(opts: CaptureAllPovsOptions): Record<string, string> {
    const {
      ctx,
      cameras,
      catalog,
      analyses,
      worldOffset,
      width = 960,
      height = 540,
    } = opts;
    const { renderer, scene: tScene, povCam, cameraMeshesMap } = ctx;

    const prevSize = new THREE.Vector2();
    renderer.getSize(prevSize);
    const prevAspect = povCam.aspect;

    const outMap: Record<string, string> = {};
    const stampCanvas = document.createElement("canvas");
    stampCanvas.width = width;
    stampCanvas.height = height;
    const sctx = stampCanvas.getContext("2d");

    povCam.aspect = width / height;
    renderer.setSize(width, height, false);

    for (const cam of cameras) {
      for (const [cid, rig] of cameraMeshesMap.entries()) {
        rig.visible = cid !== cam.id;
      }

      const camAnalysis = analyses[cam.id];
      const specs = resolvePlacedCameraSpecs(cam, catalog);
      ResolutionDegradationDecorator.applyToRenderer(
        renderer,
        cam.megapixels,
        true,
        1.0
      );
      CameraManager3D.syncPovCameraTransform({
        povCam,
        camera: cam,
        vfovDeg: camAnalysis?.vfovDeg ?? 52,
        digitalZoomFactor: 1.0,
        worldOffset,
        category: specs.category,
      });
      renderer.render(tScene, povCam);

      if (sctx) {
        sctx.imageSmoothingEnabled = cam.megapixels >= 4;
        sctx.clearRect(0, 0, width, height);
        sctx.drawImage(renderer.domElement, 0, 0, width, height);

        // Estampa del membrete de ingeniería
        sctx.fillStyle = "rgba(15, 23, 42, 0.82)";
        sctx.fillRect(0, 0, width, 36);
        sctx.fillStyle = "#38bdf8";
        sctx.font = "bold 14px sans-serif";
        sctx.fillText(
          `${cam.name} — ${specs.brand} ${specs.model} • ${specs.categoryLabel} (${cam.megapixels} MP | ${cam.focalLengthMm} mm)`,
          14,
          23
        );
        sctx.fillStyle = "#e2e8f0";
        sctx.font = "12px sans-serif";
        sctx.fillText(
          `Altura: ${cam.mountHeightM.toFixed(1)}m | Tilt: ${cam.tiltDeg}° | HFOV: ${(camAnalysis?.hfovDeg ?? 0).toFixed(1)}° | Ciego: ${(camAnalysis?.deadZoneM ?? 0).toFixed(2)}m`,
          width - 430,
          23
        );

        outMap[cam.id] = stampCanvas.toDataURL("image/png");
      } else {
        outMap[cam.id] = renderer.domElement.toDataURL("image/png");
      }
    }

    // Restaurar dimensiones previas del viewport interactivo
    povCam.aspect = prevAspect;
    povCam.updateProjectionMatrix();
    renderer.setSize(prevSize.x, prevSize.y, false);

    return outMap;
  }
}
