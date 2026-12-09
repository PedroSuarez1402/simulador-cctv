export class ProjectAccessError extends Error {
  constructor(
    public readonly statusCode: 404 = 404,
    message = "Proyecto no encontrado."
  ) {
    super(message);
    this.name = "ProjectAccessError";
  }
}

export class ProjectVersionConflictError extends Error {
  public readonly statusCode = 409;
  public readonly code = "VERSION_CONFLICT";

  constructor(
    public readonly currentVersion: number,
    public readonly expectedVersion: number,
    message?: string
  ) {
    super(
      message ||
        `Conflicto de versión: el proyecto fue modificado en otra sesión (versión actual ${currentVersion}, versión esperada ${expectedVersion}).`
    );
    this.name = "ProjectVersionConflictError";
  }
}
