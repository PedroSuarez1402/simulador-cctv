/**
 * Patrón Estructural: Decorator (refactoring.guru/design-patterns/decorator)
 * Envuelve el pipeline de renderizado POV de cámaras Three.js WebGL para simular la degradación
 * de resolución real de sensores CCTV (pixelación proporcional a megapíxeles y suavidad óptica) y modo nocturno IR.
 */
import * as THREE from "three";

export interface SensorRenderState {
  effectivePixelRatio: number;
  imageRenderingCss: "auto" | "pixelated";
  sensorBadgeText: string;
}

export class ResolutionDegradationDecorator {
  /**
   * Calcula una reducción precisa de pixelRatio en WebGL que simula visualmente los límites
   * de resolución del sensor: una cámara gran angular de 1-2 MP se renderiza notablemente más suave o
   * pixelada a la distancia en comparación con un sensor de 8 MP (4K) o 12 MP.
   */
  public static applyToRenderer(
    renderer: THREE.WebGLRenderer,
    megapixels: number,
    simulateDegradation: boolean,
    digitalZoomFactor = 1.0
  ): SensorRenderState {
    const baseDpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    if (!simulateDegradation) {
      renderer.setPixelRatio(baseDpr);
      return {
        effectivePixelRatio: baseDpr,
        imageRenderingCss: "auto",
        sensorBadgeText: `${megapixels} MP (Nativo)`,
      };
    }

    // Normalized against 8MP (4K = 1.0x reference); lower MP + higher digital zoom degrade pixel density
    const mpFactor = Math.sqrt(Math.max(0.3, megapixels) / 8.0);
    const zoomPenalty = 1.0 / Math.max(1.0, digitalZoomFactor * 0.85);
    const effectiveRatio = Math.max(0.18, Math.min(baseDpr, baseDpr * mpFactor * zoomPenalty));
    renderer.setPixelRatio(effectiveRatio);

    return {
      effectivePixelRatio: Number(effectiveRatio.toFixed(2)),
      imageRenderingCss: effectiveRatio < 0.72 ? "pixelated" : "auto",
      sensorBadgeText: `${megapixels} MP (Sim. Sensor ${(effectiveRatio * 100).toFixed(0)}%)`,
    };
  }
}
