# Módulo Internacional de Validación e Identificación de Placas (LPR / ANPR)

Este documento explica en lenguaje natural cómo funciona el sistema de ingeniería LPR / ANPR (*License Plate Recognition / Automatic Number Plate Recognition*) dentro del simulador CCTV, desde la configuración óptica de la cámara hasta la verificación sobre vehículos 3D y la generación de informes PDF/DOCX.

---

## 1. Objetivo de Ingeniería

Antes de instalar físicamente una cámara en campo, el ingeniero necesita saber con certeza si la combinación de **altura de montaje, ángulo de visión (lente), resolución horizontal, distancia al carril y orientación del vehículo** permitirá que un software ANPR lea la matrícula de forma automática y confiable.

El simulador resuelve esto en tiempo real sin limitarse a un único formato de país: permite activar la validación LPR por cámara, elegir un estándar internacional (o dimensiones libres en milímetros) y obtener un veredicto inmediato tanto en el **plano 2D**, como en el **visor 3D POV** y en el **informe técnico PDF/Word**.

---

## 2. Estándares Internacionales Soportados

Cada país o región utiliza matrículas de tamaño físico distinto. Cuanto más angosta es la placa, más píxeles por metro exige la cámara para leer los caracteres. En `LprPlateStandards.ts` se encuentran definidos los estándares y una opción abierta:

| Estándar | Dimensiones de Placa | Altura de Montaje por Defecto |
| :--- | :---: | :---: |
| **Colombia** | `330 × 160 mm` | `0.50 m` |
| **Mercosur** *(AR, BR, UY, PY)* | `400 × 130 mm` | `0.50 m` |
| **Norteamérica** *(EE.UU., Canadá, México)* | `305 × 152 mm` | `0.50 m` |
| **Unión Europea** | `520 × 110 mm` | `0.50 m` |
| **Personalizada** | `Ancho × Alto` en mm libres (`80–1200 mm × 50–600 mm`) | Configurable (`0.15–2.50 m`) |

---

## 3. Los 3 Criterios Físicos de Validación (`LprAnalysisEngine.ts`)

Cuando una cámara tiene activa la opción **Validación LPR / Placas**, el motor matemático puro evalúa tres condiciones simultáneas:

### A. Resolución Horizontal Efectiva sobre la Placa (`plateWidthPx`)
- **Apto ANPR automático:** `≥ 130 px` horizontales cubriendo el ancho real de la matrícula.
- **Marginal (lectura humana posible):** `≥ 90 px`, pero con riesgo de fallos para motores OCR/ANPR automáticos.
- **Descuento por ángulo de perspectiva (`cos θ_H`):** si el vehículo no está completamente de frente o de espalda respecto a la cámara, el ancho aparente de la placa en la imagen se reduce proporcionalmente al coseno del ángulo horizontal de incidencia.

### B. Ángulo Vertical de Picado (`verticalAngleDeg ≤ 30°`) y Ventana Efectiva LPR
- Si la cámara está muy alta y el vehículo pasa demasiado cerca, la placa se ve aplastada desde arriba (*efecto picado*).
- El motor exige que el ángulo vertical desde la altura de la cámara (`mountHeightM`) hasta la altura de la placa (`plateHeightM`, por defecto `0.50 m`) sea **`≤ 30°`** (`≤ 35°` en rango marginal).
- A partir de ese límite calcula la **distancia mínima** (`minDistM = |H_cam - H_placa| / tan(30°)`) y, usando los `130 px` mínimos y el `HFOV` activo, calcula la **distancia máxima** (`maxDistM`).
- Esa franja **`minDistM – maxDistM`** se dibuja automáticamente sobre el plano 2D (`LprZoneCanvasOverlay.ts`) como una zona discontinua cian recortada contra muros y obstáculos reales. Si `minDistM >= maxDistM`, el panel alerta que la cámara es demasiado alta o su lente demasiado abierto para LPR.

### C. Ángulo Horizontal de Incidencia (`horizontalAngleDeg ≤ 30°`) y Unificación 2D/3D
- Las matrículas están montadas en los **extremos longitudinales (frente y trasera)** del vehículo, nunca en sus costados laterales.
- Para garantizar coherencia milimétrica entre lo que el ingeniero gira en el plano 2D y lo que observa en Three.js, `SceneTransform3D.ts` centraliza una convención única de rotación (`toCanvasRotationRad`, `toThreeRotationYRad` y `resolveObjectLongitudinalAxis2D`) que además contempla modelos cuyas dimensiones tengan el ancho mayor que el fondo.
- En el plano 2D (`SceneObjects2DRenderer.ts`), cada vehículo muestra una barra y un chevrón sutil en su extremo frontal corto para identificar de un vistazo hacia dónde apunta la matrícula.
- `evaluateVehicleLpr` proyecta el rayo cámara → vehículo sobre ese eje longitudinal evaluando tanto la placa frontal (`0°`) como la trasera (`180°`) en el rango `[0°, 90°]`:
  - **De frente o por detrás:** `H ≈ 0°` → **LPR Apto** (si cumple píxeles y ángulo vertical).
  - **De costado lateral:** `H ≈ 90°` → `plateWidthPx ≈ 0 px` → **LPR No Apto** con diagnóstico explícito (`"Ángulo horizontal XX° (máx. 30°)"`).

---

## 4. Visibilidad Real y Oclusión 3D (`TargetVisibilityEvaluator.ts`)

En escenarios arquitectónicos con múltiples habitaciones, pasillos y otros automóviles estacionados, estar dentro del cono geométrico de la cámara no significa que la cámara realmente vea el vehículo:

- Antes de listar objetivos visibles en el visor **POV 3D** (`Viewport3DFrameHelper.ts`) o incluir vehículos en el **informe PDF/Word** (`buildProjectLprReportSummary`), `isTargetVisibleFromCamera` traza rayos 3D desde la lente hacia 6 puntos de muestreo (centro y perímetro) del objeto evaluado.
- Se verifican tanto el **frustum horizontal y vertical** de la cámara como las intersecciones contra **muros opacos** (`wallType !== "vidrio"`) y **otros volúmenes 3D sólidos** (por ejemplo, otro carro parado delante bloqueando el paso visual), comparando en cada cruce la altura real del rayo visual frente a la altura del obstáculo (`blocker.heightM >= rayHeightAtT`).
- Así se eliminan por completo los falsos positivos de muebles detrás de paredes o vehículos/personas tapados físicamente por otro vehículo.

---

## 5. Flujo Completo de Extremo a Extremo

```mermaid
flowchart LR
    A["Propiedades de Cámara (CameraLprSection)"] --> B["Estándar + Altura de placa (LprPlateStandards)"]
    B --> C["Cálculo de Zona LPR (LprAnalysisEngine)"]
    C --> D["Franja cian recortada en Plano 2D (LprZoneCanvasOverlay)"]
    C --> E["Filtro de oclusión 3D real (TargetVisibilityEvaluator)"]
    E --> F["Listado desplegable + Veredicto POV 3D (Viewport3DHud)"]
    E --> G["Resumen en Backend + Tabla PDF/DOCX (lpr_report_section.py)"]
```

### Archivos Clave del Módulo

| Capa | Archivo | Responsabilidad |
| :--- | :--- | :--- |
| **Dominio** | `frontend/src/domain/optics/LprPlateStandards.ts` | Estándares internacionales, umbrales (`130 px`, `30°`) y configuración resuelta |
| **Dominio** | `frontend/src/domain/optics/LprAnalysisEngine.ts` | Cálculo de ventana efectiva LPR, veredicto por vehículo y resumen para reporte |
| **Dominio** | `frontend/src/domain/optics/TargetVisibilityEvaluator.ts` | Verificación de frustum 3D y oclusión contra muros y objetos sólidos |
| **Dominio** | `frontend/src/domain/geometry/SceneTransform3D.ts` | Unificación exacta de rotación 2D/3D y eje longitudinal del vehículo |
| **Presentación 2D** | `frontend/src/presentation/components/2d-workspace/LprZoneCanvasOverlay.ts` | Dibujo de zona efectiva LPR sobre el plano 2D con recorte de oclusión |
| **Presentación 2D** | `frontend/src/presentation/components/2d-workspace/SceneObjects2DRenderer.ts` | Huella 2D e indicador visual frontal de matrícula en vehículos |
| **Presentación UI/3D** | `frontend/src/presentation/components/workspace-layout/CameraLprSection.tsx` | Controles de activación, estándar internacional y alertas ópticas |
| **Presentación UI/3D** | `frontend/src/presentation/components/3d-workspace/Viewport3DHud.tsx` | Panel desplegable de detecciones visibles y dictamen LPR bajo el visor 3D |
| **Reportes Python** | `backend-python/app/domain/builders/lpr_report_section.py` | Renderizado automático de la tabla de validación LPR en informes PDF y DOCX |
