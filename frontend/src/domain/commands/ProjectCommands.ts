/**
 * Patrón de Comportamiento: Command (refactoring.guru/design-patterns/command)
 * Encapsula las mutaciones de la escena (creación por arrastrar y soltar, movimiento de elementos,
 * calibración de escala, trazado de muros y actualización de propiedades) como objetos reversibles
 * con soporte completo para historial de Deshacer (Undo) y Rehacer (Redo).
 */
import { ProjectSceneState } from "../types";

export interface SceneCommand {
  readonly label: string;
  execute(prev: ProjectSceneState): ProjectSceneState;
  undo(current: ProjectSceneState): ProjectSceneState;
}

export class SnapshotMutationCommand implements SceneCommand {
  private beforeSnapshot: ProjectSceneState | null = null;

  constructor(
    public readonly label: string,
    private readonly mutator: (draft: ProjectSceneState) => ProjectSceneState,
    explicitBefore?: ProjectSceneState
  ) {
    if (explicitBefore) {
      this.beforeSnapshot = structuredClone(explicitBefore);
    }
  }

  public execute(prev: ProjectSceneState): ProjectSceneState {
    if (!this.beforeSnapshot) {
      this.beforeSnapshot = structuredClone(prev);
    }
    return this.mutator(structuredClone(prev));
  }

  public undo(_current: ProjectSceneState): ProjectSceneState {
    if (!this.beforeSnapshot) {
      return _current;
    }
    return structuredClone(this.beforeSnapshot);
  }
}

export class CommandHistoryManager {
  private undoStack: SceneCommand[] = [];
  private redoStack: SceneCommand[] = [];
  private readonly maxDepth = 60;

  public executeCommand(
    cmd: SceneCommand,
    currentState: ProjectSceneState
  ): ProjectSceneState {
    const nextState = cmd.execute(currentState);
    this.undoStack.push(cmd);
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    return nextState;
  }

  public undo(currentState: ProjectSceneState): ProjectSceneState | null {
    const cmd = this.undoStack.pop();
    if (!cmd) return null;
    this.redoStack.push(cmd);
    return cmd.undo(currentState);
  }

  public redo(currentState: ProjectSceneState): ProjectSceneState | null {
    const cmd = this.redoStack.pop();
    if (!cmd) return null;
    const next = cmd.execute(currentState);
    this.undoStack.push(cmd);
    return next;
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
