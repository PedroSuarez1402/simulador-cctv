/**
 * Capa de Presentación - Espacio 2D: OrthogonalSnapper
 * Responsabilidad Única (SRP): Calcular el ajuste ortogonal (horizontal/vertical)
 * magnético automático y forzado por la tecla Shift al dibujar o manipular muros arquitectónicos.
 */

export interface SnapResult {
  xM: number;
  yM: number;
  isSnapped: boolean;
  snappedAxis: "horizontal" | "vertical" | null;
  angleDeg: number;
}

export class OrthogonalSnapper {
  /**
   * Umbral angular en grados para el snapping magnético automático (±7.5°).
   */
  public static readonly DEFAULT_MAGNETIC_THRESHOLD_DEG = 7.5;

  /**
   * Ajusta un punto (currentX, currentY) relativo a un punto base (originX, originY).
   * - Si isShiftPressed es true: bloquea estrictamente al eje ortogonal más cercano (0°, 90°, 180°, 270°).
   * - Si isShiftPressed es false: aplica snapping magnético automático si el ángulo está dentro del umbral (±7.5°).
   * - En cualquier otro caso: retorna las coordenadas libres.
   */
  public static snap(
    originX: number,
    originY: number,
    currentX: number,
    currentY: number,
    isShiftPressed: boolean,
    magneticThresholdDeg: number = this.DEFAULT_MAGNETIC_THRESHOLD_DEG
  ): SnapResult {
    const dx = currentX - originX;
    const dy = currentY - originY;
    const dist = Math.hypot(dx, dy);

    // Si la distancia es insignificante (< 5 cm), no modificar coordenadas
    if (dist < 0.05) {
      return {
        xM: currentX,
        yM: currentY,
        isSnapped: false,
        snappedAxis: null,
        angleDeg: 0,
      };
    }

    const rad = Math.atan2(dy, dx);
    let deg = (rad * 180) / Math.PI;
    if (deg < 0) deg += 360;

    // Diferencia angular mínima con el eje horizontal (0°, 180° o 360°)
    const diffH = Math.min(
      Math.abs(deg - 0),
      Math.abs(deg - 180),
      Math.abs(deg - 360)
    );

    // Diferencia angular mínima con el eje vertical (90° o 270°)
    const diffV = Math.min(
      Math.abs(deg - 90),
      Math.abs(deg - 270)
    );

    // 1. Bloqueo estricto por tecla Shift (forzar 0°, 90°, 180°, 270°)
    if (isShiftPressed) {
      if (diffH <= diffV) {
        // Bloqueo horizontal: Y se fija al origen, X sigue el cursor
        return {
          xM: Number(currentX.toFixed(2)),
          yM: Number(originY.toFixed(2)),
          isSnapped: true,
          snappedAxis: "horizontal",
          angleDeg: deg <= 90 || deg >= 270 ? 0 : 180,
        };
      } else {
        // Bloqueo vertical: X se fija al origen, Y sigue el cursor
        return {
          xM: Number(originX.toFixed(2)),
          yM: Number(currentY.toFixed(2)),
          isSnapped: true,
          snappedAxis: "vertical",
          angleDeg: deg <= 180 ? 90 : 270,
        };
      }
    }

    // 2. Snapping magnético automático por proximidad angular
    if (diffH <= magneticThresholdDeg) {
      return {
        xM: Number(currentX.toFixed(2)),
        yM: Number(originY.toFixed(2)),
        isSnapped: true,
        snappedAxis: "horizontal",
        angleDeg: deg <= 90 || deg >= 270 ? 0 : 180,
      };
    }

    if (diffV <= magneticThresholdDeg) {
      return {
        xM: Number(originX.toFixed(2)),
        yM: Number(currentY.toFixed(2)),
        isSnapped: true,
        snappedAxis: "vertical",
        angleDeg: deg <= 180 ? 90 : 270,
      };
    }

    // 3. Trazado libre sin snapping
    return {
      xM: Number(currentX.toFixed(2)),
      yM: Number(currentY.toFixed(2)),
      isSnapped: false,
      snappedAxis: null,
      angleDeg: Math.round(deg),
    };
  }
}
