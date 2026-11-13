/**
 * Capa de Dominio: Portapapeles y Clonación de Entidades (Patrón Prototype).
 * Responsabilidad Única (SRP): Clonar de forma inmutable muros/figuras geométricas
 * (line, rect, cyl, poly), cámaras y objetos 3D para operaciones Ctrl+C / Ctrl+V
 * y duplicación directa sin acoplamiento a React ni al DOM.
 */
import {
  PlacedCamera,
  PlacedSceneObject,
  PlacedWall,
  ProjectSceneState,
} from "../types";
import { roundMetric, translateWallShape } from "../geometry/WallShapeGeometry";

export type SelectableEntityKind = "camera" | "wall" | "object";

export interface SelectableEntityRef {
  kind: SelectableEntityKind;
  id: string;
}

export type ClipboardEntitySnapshot =
  | { kind: "wall"; wall: PlacedWall }
  | { kind: "camera"; camera: PlacedCamera }
  | { kind: "object"; object: PlacedSceneObject };

export interface PastedEntityResult {
  kind: SelectableEntityKind;
  id: string;
  label: string;
  applyToDraft: (draft: ProjectSceneState) => void;
}

function deepCloneWall(wall: PlacedWall): PlacedWall {
  return {
    ...wall,
    geometry: wall.geometry
      ? {
          ...wall.geometry,
          points: wall.geometry.points
            ? wall.geometry.points.map(([x, y]) => [x, y] as [number, number])
            : undefined,
        }
      : undefined,
  };
}

function createCopyId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${Date.now().toString(36).slice(-4)}${rand}`;
}

/**
 * Crea una instantánea aislada en memoria de la entidad seleccionada.
 */
export function cloneEntityToClipboard(
  scene: ProjectSceneState,
  selected: SelectableEntityRef | null
): ClipboardEntitySnapshot | null {
  if (!selected) return null;

  if (selected.kind === "wall") {
    const wall = scene.walls.find((w) => w.id === selected.id);
    return wall ? { kind: "wall", wall: deepCloneWall(wall) } : null;
  }

  if (selected.kind === "camera") {
    const camera = scene.cameras.find((c) => c.id === selected.id);
    return camera ? { kind: "camera", camera: { ...camera } } : null;
  }

  const obj = scene.objects.find((o) => o.id === selected.id);
  return obj ? { kind: "object", object: { ...obj } } : null;
}

const WALL_LABELS: Record<NonNullable<PlacedWall["shape_type"]>, string> = {
  line: "Muro",
  rect: "Rectángulo",
  cyl: "Cilindro",
  poly: "Prisma/Polígono",
};

/**
 * Instancia una nueva copia desplazada progresivamente (0.5 m por pegado)
 * lista para ejecutarse dentro de un SnapshotMutationCommand.
 */
export function instantiateClipboardPaste(
  snapshot: ClipboardEntitySnapshot,
  pasteCount = 1
): PastedEntityResult {
  const stepM = roundMetric(Math.max(1, pasteCount) * 0.5);

  if (snapshot.kind === "wall") {
    const newId = createCopyId("wall");
    const cloned = translateWallShape(deepCloneWall(snapshot.wall), stepM, stepM);
    cloned.id = newId;
    const shapeKey = cloned.shape_type ?? "line";
    const label = WALL_LABELS[shapeKey] ?? "Cerramiento";

    return {
      kind: "wall",
      id: newId,
      label,
      applyToDraft: (draft) => {
        draft.walls.push(cloned);
      },
    };
  }

  if (snapshot.kind === "camera") {
    const newId = createCopyId("cam");
    const suffix = pasteCount > 1 ? `-Copia${pasteCount}` : "-Copia";
    const cloned: PlacedCamera = {
      ...snapshot.camera,
      id: newId,
      name: `${snapshot.camera.name}${suffix}`,
      xMeters: roundMetric(snapshot.camera.xMeters + stepM),
      yMeters: roundMetric(snapshot.camera.yMeters + stepM),
    };

    return {
      kind: "camera",
      id: newId,
      label: cloned.name,
      applyToDraft: (draft) => {
        draft.cameras.push(cloned);
      },
    };
  }

  const newId = createCopyId("obj");
  const cloned: PlacedSceneObject = {
    ...snapshot.object,
    id: newId,
    xMeters: roundMetric(snapshot.object.xMeters + stepM),
    yMeters: roundMetric(snapshot.object.yMeters + stepM),
  };

  return {
    kind: "object",
    id: newId,
    label: cloned.label,
    applyToDraft: (draft) => {
      draft.objects.push(cloned);
    },
  };
}
