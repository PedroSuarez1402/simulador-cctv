# Módulo Internacional de Validación e Identificación de Placas (LPR / ANPR — 4 Pilares)

Este documento explica en lenguaje natural cómo funciona el sistema profesional de ingeniería LPR / ANPR (*License Plate Recognition / Automatic Number Plate Recognition*) de **4 pilares** dentro del simulador CCTV, desde la ficha técnica de la cámara y su reemplazo en sitio hasta la validación 2D/3D y la generación de informes PDF/DOCX.

---

## 1. Los 4 Pilares Profesionales de Validación LPR / ANPR

Un diseño LPR confiable en campo exige validar cuatro dimensiones en simultáneo para evitar que una cámara genérica o mal ubicada dé un "falso verde":

### Pilar 1 — Geometría 3D del Carril, Rotación Unificada y Oclusión Real
- **Rotación 2D/3D unificada (`SceneTransform3D.ts` y `SceneObjects2DRenderer.ts`):** el ángulo `rotationDeg` rota el rectángulo 2D (`widthM` × `depthM`) y la malla `.glb` en Three.js exactamente en el mismo sentido y sobre el mismo eje longitudinal. En el plano 2D, los vehículos muestran una marca frontal (parachoques y *chevron* sutil) para identificar de inmediato hacia dónde apuntan las placas.
- **Ángulo vertical de picado (`V ≤ 30°` Apto, `≤ 35°` Marginal):** determina la distancia mínima `minDistM` desde la altura de montaje hasta la placa (`0.50 m` por defecto).
- **Ángulo horizontal de incidencia (`H ≤ 30°` Apto, `≤ 35°` Marginal):** calcula el ángulo real entre la línea de visión cámara $\rightarrow$ vehículo y el eje longitudinal del vehículo (evaluando frente `0°` y trasera `180°` en el rango `[0°, 90°]`), rechazando tomas laterales (`H ≈ 90°`).
- **Oclusión física 3D (`TargetVisibilityEvaluator.ts`):** antes de reportar vehículos visibles en el visor 3D, en la evaluación LPR o en el informe PDF/DOCX, se trazan rayos 3D de 6 puntos verificando frustum horizontal/vertical y bloqueos contra muros opacos (`wallType !== "vidrio"`) y otros objetos/vehículos sólidos (`heightM ≥ 0.35 m`).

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
- **Observaciones de Datasheet (degrada `APTO` óptico a `MARGINAL`):** lente gran angular (`< 5 mm`, aunque la cámara tenga 16 MP), FPS por debajo del escenario, y en operación **Día y Noche**: sensor pequeño (`< 1/1.8"`), ausencia de **HLC** (encandilamiento de faros), **WDR < 120 dB**, **IR < distancia máxima LPR**, o ausencia de **Smart IR** (quemado blanco en placas retrorreflectivas).
- **Modo de analítica:** distingue si el reconocimiento ocurre en borde (**ANPR Edge en cámara**) o requiere servidor (**VMS / NVR Externo**).

---

## 2. Cambio Rápido de Cámara desde la Ficha Técnica (Sin Perder Ubicación)

Cuando una cámara ya instalada y apuntada en el plano no cumple los requisitos LPR (por ejemplo, tiene lente gran angular de `2.8 mm` o carece de HLC/Smart IR), no es necesario borrarla y volver a ubicarla:

1. En el panel **Propiedades → Ficha**, se abre el modal corporativo `CameraSpecsModal.tsx`.
2. En la cabecera superior (**Cambiar equipo**), el ingeniero elige otro modelo del catálogo y visualiza **en vivo** su vista previa completa (incluidas las capacidades **Video / LPR (Datasheet)**: `FPS Máx.`, `Obturador`, `HLC`, `Smart IR` y `Analítica LPR`).
3. Al hacer clic en **Confirmar cambio**, `CameraModelSwapper.ts` sustituye los parámetros ópticos y de hardware mediante el patrón **Command** (reversible con `Ctrl+Z` / `Ctrl+Y`), **preservando intactos**:
   - Posición exacta en el plano (`xMeters`, `yMeters`) y altura de montaje (`mountHeightM`).
   - Orientación (`panDeg`, `tiltDeg`), etiqueta (`name`) y color.
   - Configuración LPR del carril (`lprEnabled`, estándar de placa, altura de placa, escenario de velocidad e iluminación Día/Noche).

---

## 3. Visor 2D Limpio y Visor 3D POV Despejado

- **Plano 2D sin colisión de conos ni sombras cruzadas (`CameraMarkers.tsx` y `CanvasLayersPopover.tsx`):**
  - Cada cono DORI se recorta estrictamente por su polígono de visibilidad (`visibilityPolygonM`) contra muros opacos y nunca borra los conos de cámaras vecinas.
  - La capa **`Sombras de oclusión`** inicia desactivada por defecto; al activarla, muestra exclusivamente el área sombreada de la cámara seleccionada (recortada al plano) sin invadir otras habitaciones.
  - La capa **`Zonas LPR`** (`LprZoneCanvasOverlay.tsx`) dibuja en cian el tramo efectivo `[minDistM, maxDistM]` donde la cámara cumple simultáneamente geometría y resolución de placa.
- **Visor POV 3D despejado (`Viewport3DHud.tsx`, `Viewport3DTargetsPanel.tsx`, `Viewport3DPov.tsx`):**
  - Barra compacta en una sola fila (`POV`, `3D Global`, `Cam:`) y barra telemétrica de alto contraste sobre el canvas WebGL para dejar la imagen del vehículo y su placa **100 % libre de superposiciones**.
  - Panel inferior colapsable **`Objetos visibles (N)`** con insignias de estado LPR (`LPR Apto / Marginal / No Apto`), píxeles en placa (`Ancho×Alto px`), ángulos `V`/`H` y motivos de diagnóstico.

---

## 4. Flujo Completo de Extremo a Extremo

```mermaid
flowchart LR
    A["Catálogo (/catalogo): Datasheet + FPS + Shutter + HLC + Smart IR"] --> B["Propiedades / Ficha Técnica: Estándar + Velocidad + Día/Noche + Cambio de Equipo"]
    B --> C["Motor 4 Pilares (LprAnalysisEngine + LprHardwareAndMotionValidator)"]
    C --> D["Plano 2D (LprZoneCanvasOverlay + CameraMarkers): Franja LPR y conos sin colisión"]
    C --> E["Oclusión 3D (TargetVisibilityEvaluator) + Tarjeta Diagnóstico + Visor POV"]
    E --> F["Persistencia MySQL + Reporte PDF/DOCX (lpr_report_section.py)"]
```

---

## 5. Archivos Clave del Módulo

| Capa | Archivo | Responsabilidad |
| :--- | :--- | :--- |
| **Base de Datos** | [schema.prisma](file:///c:/laragon/www/simulador-cctv/backend-node/prisma/schema.prisma) | Columnas de velocidad/iluminación y datasheet LPR (`maxFps`, `minShutterDenominator`, `supportsHlc`, `supportsSmartIr`, `lprProcessingMode`) |
| **Dominio** | [LprPlateStandards.ts](file:///c:/laragon/www/simulador-cctv/frontend/src/domain/optics/LprPlateStandards.ts) | Estándares de placa, escenarios de velocidad y umbrales (`130 px`, `18 px car.`, `3 cuadros`, `20 mm` blur) |
| **Dominio** | [LprHardwareAndMotionValidator.ts](file:///c:/laragon/www/simulador-cctv/frontend/src/domain/optics/LprHardwareAndMotionValidator.ts) | Validación de tránsito, cuadros capturados, shutter/blur y compatibilidad hardware día/noche |
| **Dominio** | [LprAnalysisEngine.ts](file:///c:/laragon/www/simulador-cctv/frontend/src/domain/optics/LprAnalysisEngine.ts) | Orquestación de los 4 pilares, veredicto por vehículo visible y resumen para informe |
| **Dominio** | [CameraModelSwapper.ts](file:///c:/laragon/www/simulador-cctv/frontend/src/domain/optics/CameraModelSwapper.ts) | Parche puro de reemplazo de modelo preservando posición, montaje y configuración LPR |
| **Dominio** | [TargetVisibilityEvaluator.ts](file:///c:/laragon/www/simulador-cctv/frontend/src/domain/optics/TargetVisibilityEvaluator.ts) | Visibilidad real 3D y oclusión contra muros opacos y otros vehículos |
| **Dominio** | [SceneTransform3D.ts](file:///c:/laragon/www/simulador-cctv/frontend/src/domain/geometry/SceneTransform3D.ts) | Unificación de rotación 2D/3D y eje longitudinal para vehículos |
| **Presentación 2D** | [CameraMarkers.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/2d-workspace/CameraMarkers.tsx) y [CanvasLayersPopover.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/2d-workspace/CanvasLayersPopover.tsx) | Conos DORI aislados por muros y capa opcional de sombras de oclusión |
| **Presentación UI** | [CameraLprSection.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/workspace-layout/CameraLprSection.tsx) y [CameraLprDiagnosticsCard.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/workspace-layout/CameraLprDiagnosticsCard.tsx) | Configuración LPR y diagnóstico ejecutivo en vivo de los 4 pilares |
| **Presentación UI** | [CameraSpecsModal.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/workspace-layout/CameraSpecsModal.tsx) y [CameraSpecsDetailCards.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/workspace-layout/CameraSpecsDetailCards.tsx) | Ficha técnica con vista previa de capacidades LPR y cambio de modelo en sitio |
| **Presentación 3D** | [Viewport3DHud.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/3d-workspace/Viewport3DHud.tsx) y [Viewport3DTargetsPanel.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/3d-workspace/Viewport3DTargetsPanel.tsx) | HUD externo de alto contraste y lista colapsable de detecciones LPR |
| **Catálogo UI** | [CameraCatalogLprSpecsFields.tsx](file:///c:/laragon/www/simulador-cctv/frontend/src/presentation/components/catalog-page/CameraCatalogLprSpecsFields.tsx) | Edición de FPS, obturador mínimo, HLC, Smart IR y analítica ANPR Edge/VMS |
| **Reportes Python** | [lpr_report_section.py](file:///c:/laragon/www/simulador-cctv/backend-python/app/domain/builders/lpr_report_section.py) | Sección LPR de 4 pilares en informes PDF y DOCX |
