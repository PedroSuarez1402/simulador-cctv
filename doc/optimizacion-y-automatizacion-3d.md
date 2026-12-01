# Optimización y Automatización de Modelos 3D (.glb) y Miniaturas

Este documento explica en lenguaje claro qué hacía lenta a la aplicación al manejar modelos 3D, qué cambios se implementaron para automatizar su optimización y cómo funciona el sistema de principio a fin.

---

## 1. ¿Cuál era el problema original?

Al analizar el tráfico de red y los archivos almacenados en el servidor (`backend-node/uploads/models/`), se detectaron tres cuellos de botella principales:

1. **Modelos 3D extremadamente pesados:** Los 33 modelos `.glb` subidos sumaban **`3,897.27 MB` (casi 3.9 GB)** en disco. Varios objetos cotidianos (vehículos, estanterías, personas, muebles) pesaban entre **130 MB y 145 MB cada uno**, porque contenían cerca de **4.8 a 5.0 millones de triángulos** sin simplificar y texturas de gran tamaño.
2. **Descarga innecesaria de `.glb` para mostrar miniaturas:** Cuando un navegador abría la librería o `/catalogo` por primera vez (o cuando un modelo no tenía miniatura guardada en ese equipo), tenía que descargar el archivo `.glb` completo (~140 MB) solo para renderizar una vista previa pequeña.
3. **Retención en memoria RAM/VRAM:** Al generar esas miniaturas mediante la caché compartida del visor 3D (`GlbFlyweightCache`), las geometrías y texturas de ~140 MB quedaban retenidas en la memoria del navegador durante toda la sesión, aunque el usuario nunca arrastrara esos objetos al plano.

---

## 2. Los 3 Pilares de la Solución Automatizada

### Pilar 1 — Miniaturas estáticas persistidas en el servidor (`.webp` / `.png`)

En lugar de obligar a cada usuario a descargar modelos 3D para fabricar miniaturas en su navegador, ahora la miniatura se guarda una sola vez en el servidor como una imagen ligera (~10–15 KB):

- **Almacenamiento en disco y servicio web:** Las imágenes se validan (firma binaria WebP/PNG/JPEG, máx. 2 MB) en `backend-node/src/infrastructure/storage/ThumbnailStorageAdapter.ts` y se guardan en `backend-node/uploads/thumbnails/`. El servidor las entrega directamente como archivos estáticos en `/uploads/thumbnails` con caché HTTP de 30 días.
- **Registro en MySQL:** La tabla `scene_object_catalog` incorpora la columna `thumbnail_url` (migración `20261201010000_add_scene_object_thumbnail_url`).
- **Limpieza automática:** Si se actualiza la miniatura o se elimina un objeto del catálogo, el servidor borra del disco la imagen anterior para no acumular archivos huérfanos.
- **Migración automática (*backfill*) de objetos antiguos:** Si algún objeto ya existente todavía no tiene `thumbnail_url` en la base de datos, la primera vez que aparece en pantalla el navegador genera su imagen `.webp` y la envía silenciosamente al servidor (`PATCH /api/catalog/objects/:id/thumbnail`). A partir de ese instante queda guardada para todos los usuarios.

---

### Pilar 2 — Liberación inmediata de memoria RAM y VRAM en el navegador

Cuando el navegador necesita generar una miniatura de respaldo (o previsualizar un archivo local recién cargado), ya no deja la memoria ocupada:

- **Limpieza profunda de Three.js (`ThreeDisposeHelper.ts`):** Se creó la utilidad `disposeObject3D`, que recorre cada malla y libera de memoria tanto la geometría como todos los materiales y mapas de textura (`map`, `normalMap`, `roughnessMap`, etc.).
- **Carga efímera para miniaturas (`GlbFlyweightCache.acquireForThumbnail`):**
  - Si el modelo **ya está en memoria** porque el usuario lo colocó en el plano 3D, reutiliza esa copia sin volver a descargarlo.
  - Si **no está en escena**, lo carga en modo temporal con un `GLTFLoader` aislado, toma la foto `.webp` de 1 frame en el estudio offscreen (`GlbThumbnailGenerator.ts`) y ejecuta `disposeObject3D` + `renderer.renderLists.dispose()` inmediatamente después, dejando la memoria libre.
- **Limpieza de URLs temporales (`evict`):** Al subir un archivo `.glb` local desde `/catalogo` o reemplazarlo en el formulario, `glbFlyweightCache.evict(...)` libera el prototipo antes de revocar el `blob:`.

---

### Pilar 3 — Optimización automática de modelos `.glb` (al subir y en lote)

Para que arrastrar 15 o 20 objetos al plano sea fluido y ocupe pocos megabytes, se integró un pipeline automático de compresión en el servidor (`backend-node/src/infrastructure/storage/GlbOptimizationAdapter.ts`):

1. **Reducción inteligente de polígonos (`weld` + `MeshoptSimplifier`):** Si un modelo supera `25,000` triángulos, suelda vértices duplicados y decima la malla hasta ese objetivo manteniendo la silueta visual y el **Bounding Box** físico intactos.
2. **Compresión de texturas (`Sharp` → WebP):** Convierte y redimensiona texturas pesadas a formato `webp` (calidad `80`, máximo `1024 × 1024 px`).
3. **Limpieza y empaquetado binario (`dedup`, `prune`, `EXT_meshopt_compression`):** Elimina datos redundantes y comprime los buffers geométricos con `MeshoptEncoder`.
4. **Resguardo automático:** Los archivos ya pequeños (`< 150 KB`) no se alteran, y si por alguna razón una optimización no redujera el tamaño o fallara, el sistema conserva el archivo original sin interrumpir la carga.
5. **Lectura nativa en el frontend:** `GlbFlyweightCache.ts` registra `MeshoptDecoder` en todas las instancias de `GLTFLoader` (escena 3D principal, vista previa `/catalogo`, ventana 3D desacoplada y generador de miniaturas).

---

## 3. ¿Cómo funciona automáticamente el flujo completo?

```mermaid
flowchart LR
    A["Ingeniero sube .glb en /catalogo"] --> B["Frontend genera miniatura .webp (~10 KB) desde archivo local y libera RAM"]
    A --> C["Backend recibe binario .glb"]
    C --> D["GlbOptimizationAdapter: <=25k tris + WebP <=1024px + Meshopt"]
    D --> E["Guarda .glb optimizado (~0.4 MB) en uploads/models/"]
    B --> F["Guarda miniatura .webp en uploads/thumbnails/"]
    E & F --> G["MySQL guarda glb_url + thumbnail_url"]
    G --> H["Simulador y /catalogo cargan solo miniaturas .webp al navegar"]
    H --> I["Solo al arrastrar al plano se descarga el .glb optimizado (~0.4 MB)"]
```

### En resumen, para el usuario final:
- **Al abrir el simulador o `/catalogo`:** La lista de objetos carga **solo imágenes `.webp` de ~10 KB** de manera diferida (`loading="lazy"`). No se descarga ningún `.glb`.
- **Al subir un modelo nuevo en `/catalogo`:** Todo ocurre sin pasos manuales: el servidor comprime automáticamente el `.glb` (avisando en pantalla el ahorro obtenido, por ejemplo `138.6 MB → 0.44 MB`), guarda la miniatura `.webp` y limpia la memoria del navegador.
- **Al colocar objetos en el plano:** El visor 3D POV únicamente descarga e instancia los modelos presentes en la escena, ya comprimidos con Meshopt y texturas WebP.

---

## 4. Resultados Reales Medidos en el Proyecto

Durante la ejecución del script en lote sobre los **33 modelos `.glb`** que ya existían en `backend-node/uploads/models/`:

| Métrica | Antes | Después | Reducción |
| :--- | :---: | :---: | :---: |
| **Peso total en disco (33 modelos)** | `3,897.27 MB` (~3.9 GB) | **`14.63 MB`** | **`-99.6%`** |
| **Triángulos por modelo pesado** | `~4,700,000 – 4,987,000` | **`~25,000`** | **`~99.5%`** |

### Ejemplos concretos verificados:
- `avion-1796053027919-06e1eb.glb`: `134.38 MB` → **`0.32 MB`** (`-99.8%`, `4,901,016` → `25,000` triángulos)
- `toyota-hilux-1796053610960-033c99.glb`: `138.57 MB` → **`0.44 MB`** (`-99.7%`, `4,976,098` → `25,000` triángulos; Bounding Box conservado con desviación `< 0.0004` unidades)
- `carrito-de-supermercado-1796070221365-991392.glb`: `140.53 MB` → **`0.87 MB`** (`-99.4%`)
- `estante-central-supermercado-1796069803644-9f5f90.glb`: `139.71 MB` → **`0.55 MB`** (`-99.6%`)
- `sedan-blanco-con-placa-1796052089153-306d9d.glb`: `131.25 MB` → **`0.39 MB`** (`-99.7%`)

---

## 5. Mapa de Archivos y Comandos de Mantenimiento

### Archivos clave en `backend-node/`
- `prisma/schema.prisma` y `prisma/migrations/20261201010000_add_scene_object_thumbnail_url/migration.sql` — Campo `thumbnail_url` en MySQL.
- `src/infrastructure/storage/ThumbnailStorageAdapter.ts` — Validación y guardado de miniaturas `.webp`/`.png`/`.jpg` en disco.
- `src/infrastructure/storage/GlbOptimizationAdapter.ts` — Motor automático de decimación (`MeshoptSimplifier`), WebP (`Sharp`) y compresión (`MeshoptEncoder`).
- `src/presentation/controllers/CatalogController.ts`, `src/presentation/routes/apiRouter.ts`, `src/application/facades/CctvSimulationFacade.ts` y `src/server.ts` — Endpoints de subida/backfill y servicio estático `/uploads/thumbnails`.
- `src/scripts/optimizeExistingGlbs.ts` — Script CLI para optimizar modelos `.glb` ya guardados en disco.

### Archivos clave en `frontend/`
- `src/infrastructure/three/ThreeDisposeHelper.ts` — Liberación recursiva de geometrías, materiales y texturas en Three.js.
- `src/infrastructure/three/GlbFlyweightCache.ts` — Caché Flyweight con `MeshoptDecoder`, `acquireForThumbnail` y `evict`.
- `src/infrastructure/three/GlbThumbnailGenerator.ts` — Estudio offscreen con cola FIFO, limpieza de RAM/VRAM y backfill automático.
- `src/presentation/components/catalog-page/Object3DCatalogTab.tsx`, `Object3DCatalogForm.tsx`, `Object3DThumbnailCard.tsx` y `src/presentation/components/workspace-layout/LibraryObjectRow.tsx` — Subida de miniaturas, evicción de `blob:` y consumo directo de `thumbnailUrl`.

### Comando de mantenimiento en lote
Si en algún momento se copian manualmente archivos `.glb` sin pasar por la interfaz web, se pueden optimizar todos en lote ejecutando:

```bash
npm --workspace backend-node run optimize:glbs
```
