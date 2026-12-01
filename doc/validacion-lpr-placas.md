# Módulo Internacional de Validación e Identificación de Placas (LPR / ANPR — 4 Pilares)

Este documento explica en lenguaje natural cómo funciona el sistema profesional de ingeniería LPR / ANPR (*License Plate Recognition / Automatic Number Plate Recognition*) de **4 pilares** dentro del simulador CCTV, desde la ficha técnica de la cámara hasta la validación 2D/3D y la generación de informes PDF/DOCX.

---

## 1. Los 4 Pilares Profesionales de Validación LPR / ANPR

Un diseño LPR confiable en campo exige validar cuatro dimensiones en simultáneo para evitar que una cámara genérica o mal ubicada dé un "falso verde":

### Pilar 1 — Geometría 3D del Carril y Oclusión Real (`LprAnalysisEngine.ts` + `TargetVisibilityEvaluator.ts`)
- **Ángulo vertical de picado (`V ≤ 30°` Apto, `≤ 35°` Marginal):** determina la distancia mínima `minDistM` desde la altura de montaje hasta la placa (`0.50 m` por defecto).
- **Ángulo horizontal de incidencia (`H ≤ 30°` Apto, `≤ 35°` Marginal):** usa la rotación unificada 2D/3D (`SceneTransform3D.ts`) para evaluar la orientación real frente/trasera (`[0°, 90°]`), rechazando tomas laterales (`H ≈ 90°`).
- **Oclusión física 3D:** antes de reportar vehículos visibles en el visor 3D o en el informe PDF/DOCX, se trazan rayos 3D verificando frustum horizontal/vertical y bloqueos contra muros opacos y otros vehículos sólidos.

### Pilar 2 — Densidad de Píxeles sobre Placa y Carácter (`LprPlateStandards.ts`)
- **Ancho total sobre la placa:** mínimo **`130 px`** horizontales (Apto ANPR) o **`90 px`** (Marginal humano), descontando perspectiva por coseno del ángulo horizontal (`cos θ_H`).
- **Altura estimada por carácter:** mínimo **`18 px`** (Apto) o **`14 px`** (Marginal) calculados a partir de la altura física de la placa y la resolución vertical real del sensor. Esto protege diseños con placas muy alargadas (como las de la Unión Europea).

| Estándar de Placa | Dimensiones | Altura de Montaje por Defecto |
| :--- | :---: | :---: |
| **Colombia** | `330 × 160 mm` | `0.50 m` |
| **Mercosur** *(AR, BR, UY, PY)* | `400 × 130 mm` | `0.50 m` |
| **Norteamérica** *(EE.UU., Canadá, México)* | `305 × 152 mm` | `0.50 m` |
| **Unión Europea** | `520 × 110 mm` | `0.50 m` |
| **Personalizada** | `80–1200 × 50–600 mm` | `0.15–2.50 m` |

### Pilar 3 — Dinámica Vehicular: Escenario de Velocidad, Cuadros y Motion Blur (`LprHardwareAndMotionValidator.ts`)
En `CameraLprSection.tsx`, el ingeniero selecciona el escenario operativo y la velocidad de diseño editable (`km/h`):

| Escenario | Velocidad Típica | Shutter Máx. Recomendado | FPS Mín. Recomendados |
| :--- | :---: | :---: | :---: |
| **Acceso / Talanquera** | `0–20 km/h` *(base 20)* | `≤ 1/500 s` | `25 FPS` |
| **Vía Interna / Urbana** | `30–60 km/h` *(base 60)* | `≤ 1/1000 s` | `30 FPS` |
| **Avenida / Peaje** | `> 60 km/h` *(base 100)* | `≤ 1/2000 s` | `50 FPS` |

- **Cuadros útiles en ventana:** calcula cuánto tarda el vehículo en cruzar `windowLengthM = maxDistM - minDistM` y cuántos cuadros captura la cámara (`⌊tiempoCruce × FPS⌋`). Exige **`≥ 3 cuadros`** para `APTO` (`2` marginal; `≤ 1` incompatible/`NO_APTO`).
- **Desenfoque por movimiento (*Motion Blur*):** verifica el desplazamiento físico durante la exposición del obturador; si supera **`20 mm`** con el shutter máximo soportado por la cámara, marca riesgo crítico de *Motion Blur*.

### Pilar 4 — Validación del Datasheet Hardware Día y Noche (`LprHardwareAndMotionValidator.ts`)
En `/catalogo` (`CameraCatalogLprSpecsFields.tsx`) y en MySQL se almacenan las capacidades reales del equipo para evitar falsos verdes en modo **`Día y Noche`** o **`Solo Día`**:
- **Incompatibilidad directa (`NO_APTO`):** cámaras `Fisheye` (distorsión hemisférica), ventana insuficiente (`≤ 1` cuadro) o obturador insuficiente (*Motion Blur* > `20 mm`).
- **Observaciones de Datasheet (degrada `APTO` óptico a `MARGINAL`):** lente gran angular (`< 5 mm`), FPS por debajo del escenario, y en operación **Día y Noche**: sensor pequeño (`< 1/1.8"`), ausencia de **HLC** (encandilamiento de faros), **WDR < 120 dB**, **IR < distancia máxima LPR**, o ausencia de **Smart IR** (quemado blanco en placas retrorreflectivas).
- **Modo de analítica:** distingue si el reconocimiento ocurre en borde (**ANPR Edge en cámara**) o requiere servidor (**VMS / NVR Externo**).

---

## 2. Flujo Completo de Extremo a Extremo

```mermaid
flowchart LR
    A["Catálogo (/catalogo): Datasheet + FPS + Shutter + HLC + Smart IR"] --> B["Propiedades Cámara (CameraLprSection): Estándar + Velocidad + Día/Noche"]
    B --> C["Motor 4 Pilares (LprAnalysisEngine + LprHardwareAndMotionValidator)"]
    C --> D["Plano 2D (LprZoneCanvasOverlay): Franja efectiva cian recortada"]
    C --> E["Oclusión 3D (TargetVisibilityEvaluator) + Tarjeta Diagnóstico + Visor POV"]
    E --> F["Persistencia MySQL + Reporte PDF/DOCX (lpr_report_section.py)"]
```

---

## 3. Archivos Clave del Módulo

| Capa | Archivo | Responsabilidad |
| :--- | :--- | :--- |
| **Base de Datos** | `backend-node/prisma/schema.prisma` | Columnas de velocidad/iluminación y datasheet LPR (`maxFps`, `minShutterDenominator`, `supportsHlc`, `supportsSmartIr`, `lprProcessingMode`) |
| **Dominio** | `frontend/src/domain/optics/LprPlateStandards.ts` | Estándares de placa, escenarios de velocidad y umbrales (`130 px`, `18 px car.`, `3 cuadros`, `20 mm` blur) |
| **Dominio** | `frontend/src/domain/optics/LprHardwareAndMotionValidator.ts` | Validación de tránsito, cuadros capturados, shutter/blur y compatibilidad hardware día/noche |
| **Dominio** | `frontend/src/domain/optics/LprAnalysisEngine.ts` | Orquestación de los 4 pilares, veredicto por vehículo visible y resumen para informe |
| **Dominio** | `frontend/src/domain/optics/TargetVisibilityEvaluator.ts` | Visibilidad real 3D y oclusión contra muros opacos y otros vehículos |
| **Presentación UI** | `frontend/src/presentation/components/workspace-layout/CameraLprSection.tsx` y `CameraLprDiagnosticsCard.tsx` | Configuración LPR y diagnóstico ejecutivo en vivo de los 4 pilares |
| **Catálogo UI** | `frontend/src/presentation/components/catalog-page/CameraCatalogLprSpecsFields.tsx` | Edición de FPS, obturador mínimo, HLC, Smart IR y analítica ANPR Edge/VMS |
| **Reportes Python** | `backend-python/app/domain/builders/lpr_report_section.py` | Sección LPR de 4 pilares en informes PDF y DOCX |
