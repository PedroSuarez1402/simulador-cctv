/**
 * Structural Pattern: Decorator (refactoring.guru/design-patterns/decorator)
 * Wraps the Three.js WebGL camera POV rendering pipeline to simulate real-world CCTV sensor
 * resolution degradation (megapixel-proportional pixelation & optical softness) and IR Night Mode.
 */
import * as THREE from "three";

export interface SensorRenderState {
  effectivePixelRatio: number;
  imageRenderingCss: "auto" | "pixelated";
  sensorBadgeText: string;
}

export class ResolutionDegradationDecorator {
  /**
   * Computes an accurate WebGL pixelRatio reduction that visually simulates sensor resolution
   * limits: a 1-2 MP wide-angle camera renders noticeably softer/more pixelated at distance than
   * an 8 MP (4K) or 12 MP sensor, especially when digital-zoomed or enabled in 'Real Resolution' mode.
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
