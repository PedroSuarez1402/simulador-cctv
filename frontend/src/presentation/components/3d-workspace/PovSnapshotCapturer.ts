/**
 * Capa de Presentación - Espacio 3D: PovSnapshotCapturer
 * Responsabilidad Única (SRP): Capturar de forma masiva los renders WebGL POV
 * de todas las cámaras del proyecto respetando la geometría óptica por categoría
 * (máscara circular hemisférica en Fisheye, tira panorámica 32:9 en Multisensor,
 * rectilínea en el resto) y estampar un membrete limpio sin redundancia para PDF/Word.
 */
import * as THREE from "three";
import {
  CameraAnalysisResult,
  CameraCatalogItem,
  GlobalOffset3D,
  PlacedCamera,
} from "@/domain/types";
import {
  formatCameraDisplayName,
  resolvePlacedCameraSpecs,
} from "@/domain/optics/CameraMetadataResolver";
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

const HEADER_HEIGHT_PX = 38;
const CORPORATE_DARK_BG = "#0b1220";

function drawHeaderBar(
  sctx: CanvasRenderingContext2D,
  width: number,
  titleText: string,
  modeBadge: string | null
): void {
  sctx.fillStyle = "rgba(15, 23, 42, 0.90)";
  sctx.fillRect(0, 0, width, HEADER_HEIGHT_PX);

  sctx.fillStyle = "#38bdf8";
  sctx.font = "bold 14px sans-serif";
  sctx.textBaseline = "middle";
  sctx.fillText(titleText, 14, HEADER_HEIGHT_PX / 2);

  if (modeBadge) {
    sctx.font = "bold 11px sans-serif";
    const tw = sctx.measureText(modeBadge).width;
    const pillW = tw + 18;
    const pillH = 22;
    const px = width - pillW - 14;
    const py = (HEADER_HEIGHT_PX - pillH) / 2;
    sctx.fillStyle = "rgba(0, 91, 170, 0.85)";
    sctx.beginPath();
    sctx.roundRect(px, py, pillW, pillH, 6);
    sctx.fill();
    sctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
    sctx.lineWidth = 1;
    sctx.stroke();

    sctx.fillStyle = "#e0f2fe";
    sctx.fillText(modeBadge, px + 9, HEADER_HEIGHT_PX / 2);
  }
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

    for (const cam of cameras) {
      for (const [cid, rig] of cameraMeshesMap.entries()) {
        rig.visible = cid !== cam.id;
      }

      const camAnalysis = analyses[cam.id];
      const specs = resolvePlacedCameraSpecs(cam, catalog);
      const isFisheye = specs.category === "fisheye";
      const isMultisensor = specs.category === "multisensor";

      // Ajustar tamaño y relación de aspecto del renderer según categoría física
      if (isFisheye) {
        const sq = Math.max(360, height - HEADER_HEIGHT_PX);
        povCam.aspect = 1.0;
        renderer.setSize(sq, sq, false);
      } else if (isMultisensor) {
        const panoH = Math.round(width / (32 / 9));
        povCam.aspect = width / Math.max(1, panoH);
        renderer.setSize(width, panoH, false);
      } else {
        povCam.aspect = width / height;
        renderer.setSize(width, height, false);
      }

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
        sctx.fillStyle = CORPORATE_DARK_BG;
        sctx.fillRect(0, 0, width, height);

        if (isFisheye) {
          const availH = height - HEADER_HEIGHT_PX;
          const radius = Math.floor(Math.min(width, availH) * 0.465);
          const cx = Math.round(width / 2);
          const cy = Math.round(HEADER_HEIGHT_PX + availH / 2);

          sctx.save();
          sctx.beginPath();
          sctx.arc(cx, cy, radius, 0, Math.PI * 2);
          sctx.closePath();
          sctx.clip();

          sctx.drawImage(
            renderer.domElement,
            cx - radius,
            cy - radius,
            radius * 2,
            radius * 2
          );

          // Viñeta hemisférica sutil hacia el borde de la lente
          const vignette = sctx.createRadialGradient(
            cx,
            cy,
            radius * 0.56,
            cx,
            cy,
            radius
          );
          vignette.addColorStop(0, "rgba(2, 6, 23, 0)");
          vignette.addColorStop(0.8, "rgba(2, 6, 23, 0.35)");
          vignette.addColorStop(1, "rgba(2, 6, 23, 0.82)");
          sctx.fillStyle = vignette;
          sctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
          sctx.restore();

          // Aro corporativo limpio de la lente circular
          sctx.save();
          sctx.beginPath();
          sctx.arc(cx, cy, radius, 0, Math.PI * 2);
          sctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
          sctx.lineWidth = 2.5;
          sctx.stroke();
          sctx.restore();
        } else if (isMultisensor) {
          const availH = height - HEADER_HEIGHT_PX;
          const panoH = Math.min(availH - 24, Math.round(width / (32 / 9)));
          const py = Math.round(HEADER_HEIGHT_PX + (availH - panoH) / 2);
          sctx.drawImage(renderer.domElement, 0, py, width, panoH);
          sctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
          sctx.lineWidth = 1.5;
          sctx.strokeRect(0, py, width, panoH);
        } else {
          sctx.drawImage(renderer.domElement, 0, 0, width, height);
        }

        const displayName = formatCameraDisplayName(specs.brand, specs.model);
        const headerTitle = `${cam.name} — ${displayName} • ${specs.categoryLabel}`;
        const modeBadge = isFisheye
          ? "Modo Fisheye 360°/180°"
          : isMultisensor
            ? "Vista Panorámica Multisensor"
            : null;
        drawHeaderBar(sctx, width, headerTitle, modeBadge);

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
