/**
 * Patrones Creacionales: Factory Method y Prototype
 *  - Factory Method (refactoring.guru/design-patterns/factory-method): Crea entidades de escena normalizadas
 *    (PlacedCamera a partir de CameraCatalogItem, PlacedSceneObject mapeado a modelos .glb optimizados, PlacedWall).
 *  - Prototype (refactoring.guru/design-patterns/prototype): Clona cámaras/objetos existentes con coordenadas
 *    desplazadas, preservando los parámetros ópticos calibrados.
 */
import crypto from "crypto";
import { CameraCatalogItem, parseLensSpecification } from "../entities/CameraCatalogItem";
import { PlacedCamera, PlacedSceneObject } from "../entities/ProjectModel";

const GLB_PRESETS: Record<
  Exclude<PlacedSceneObject["type"], "custom_glb">,
  { label: string; glbUrl: string; widthM: number; depthM: number; heightM: number; blocksVision: boolean }
> = {
  person: {
    label: "Persona (Objetivo 1.75m)",
    glbUrl: "/models/person.glb",
    widthM: 0.55,
    depthM: 0.4,
    heightM: 1.75,
    blocksVision: false,
  },
  vehicle_sedan: {
    label: "Vehículo Sedán",
    glbUrl: "/models/vehicle_sedan.glb",
    widthM: 1.85,
    depthM: 4.5,
    heightM: 1.48,
    blocksVision: true,
  },
  vehicle_van: {
    label: "Furgoneta / Camioneta",
    glbUrl: "/models/vehicle_van.glb",
    widthM: 2.05,
    depthM: 5.2,
    heightM: 2.25,
    blocksVision: true,
  },
  desk_workstation: {
    label: "Puesto de Trabajo",
    glbUrl: "/models/desk_workstation.glb",
    widthM: 1.4,
    depthM: 0.75,
    heightM: 1.15,
    blocksVision: false,
  },
  server_rack: {
    label: "Rack de Servidores 42U",
    glbUrl: "/models/server_rack.glb",
    widthM: 0.8,
    depthM: 1.0,
    heightM: 2.05,
    blocksVision: true,
  },
  turnstile: {
    label: "Torniquete de Acceso",
    glbUrl: "/models/turnstile.glb",
    widthM: 0.35,
    depthM: 1.2,
    heightM: 1.02,
    blocksVision: false,
  },
  tree_foliage: {
    label: "Árbol / Follaje Exterior",
    glbUrl: "/models/tree_foliage.glb",
    widthM: 2.4,
    depthM: 2.4,
    heightM: 3.6,
    blocksVision: true,
  },
  door_frame: {
    label: "Puerta Arquitectónica",
    glbUrl: "/models/door_frame.glb",
    widthM: 0.95,
    depthM: 0.18,
    heightM: 2.1,
    blocksVision: true,
  },
};

export class SceneEntityFactory {
  public static createCameraFromCatalog(
    spec: CameraCatalogItem,
    xMeters: number,
    yMeters: number,
    sequenceIndex: number
  ): PlacedCamera {
    const parsedLens = parseLensSpecification(spec.lensSpec);
    return {
      id: `cam-${crypto.randomUUID().slice(0, 8)}`,
      catalogId: spec.id,
      name: `CAM-${String(sequenceIndex).padStart(2, "0")}`,
      brand: spec.brand,
      model: spec.model,
      xMeters,
      yMeters,
      mountHeightM: 3.0,
      panDeg: 0,
      tiltDeg: 16,
      focalLengthMm: parsedLens.defaultFocalMm,
      lensSpec: spec.lensSpec,
      sensorWidthMm: spec.sensorWidthMm,
      sensorHeightMm: spec.sensorHeightMm,
      megapixels: spec.megapixels,
      resolutionWidthPx: spec.resolutionWidthPx,
      resolutionHeightPx: spec.resolutionHeightPx,
      officialHfovDeg: spec.officialHfovDeg ?? null,
      officialVfovDeg: spec.officialVfovDeg ?? null,
      irRangeM: spec.irRangeM,
      maxFps: spec.maxFps ?? null,
      minShutterDenominator: spec.minShutterDenominator ?? null,
      supportsHlc: spec.supportsHlc ?? null,
      supportsSmartIr: spec.supportsSmartIr ?? null,
      lprProcessingMode: spec.lprProcessingMode ?? null,
      maxReachM: spec.defaultReachM,
      colorHex: "#0ea5e9",
    };
  }

  public static cloneCameraPrototype(source: PlacedCamera, dx = 1.5, dy = 1.5): PlacedCamera {
    return {
      ...source,
      id: `cam-${crypto.randomUUID().slice(0, 8)}`,
      name: `${source.name}-Copia`,
      xMeters: Number((source.xMeters + dx).toFixed(2)),
      yMeters: Number((source.yMeters + dy).toFixed(2)),
    };
  }

  public static createGlbObject(
    type: Exclude<PlacedSceneObject["type"], "custom_glb">,
    xMeters: number,
    yMeters: number
  ): PlacedSceneObject {
    const preset = GLB_PRESETS[type];
    return {
      id: `obj-${crypto.randomUUID().slice(0, 8)}`,
      type,
      label: preset.label,
      glbUrl: preset.glbUrl,
      xMeters,
      yMeters,
      widthM: preset.widthM,
      depthM: preset.depthM,
      heightM: preset.heightM,
      rotationDeg: 0,
      blocksVision: preset.blocksVision,
    };
  }
}
