# ¿Qué tan rápido y estable es el Simulador CCTV? — Informe de Rendimiento

Este documento explica, en palabras sencillas y con ejemplos reales del día a día, cómo responde el **Simulador CCTV (Suite ANS)** en dos situaciones exigentes:
1. Cuando **100 o 500 personas trabajan al mismo tiempo** en proyectos distintos.
2. Cuando **un mismo proyecto se llena con cientos de objetos 3D (`.glb`)** como estanterías, carros, puertas, muebles o personas.

---

## 1. Resumen Ejecutivo: ¿Soporta 100 y 500 usuarios a la vez?

- **Con 100 usuarios trabajando al mismo tiempo: APROBADO al 100%.** Todos pudieron entrar con su cuenta, descargar modelos 3D, guardar sus planos en la base de datos, calcular cámaras y exportar informes PDF sin un solo error.
- **Con 500 usuarios trabajando al mismo tiempo: MUY ESTABLE en la web, base de datos y PDFs (100% de éxito), con un pequeño límite en el motor Python.**
  - El inicio de sesión único desde el Portal ANS (`ans-core`), la descarga de modelos 3D, el guardado de proyectos y la generación de reportes PDF funcionaron con **0 fallos**.
  - Únicamente cuando los **500 usuarios pidieron el análisis óptico de Python en el mismo segundo**, `8` de esas `500` peticiones (`1.6%`) fueron rechazadas porque el servicio Python estaba corriendo en modo de prueba con **un solo proceso** atendiendo la fila. En producción esto se resuelve levantando varios procesos de Python en paralelo.
- **Modelos 3D livianos desde el inicio:** Los **33 archivos `.glb`** del catálogo pesan en promedio **`454.1 KB`** (entre `251.2 KB` y `1,157.3 KB`, ocupando apenas **`14.63 MB`** en total en disco). Gracias a eso, cuando un ingeniero abre un proyecto con varios objetos y miniaturas, solo descarga alrededor de **`1.8 MB`** en lugar de cientos de megabytes, y el servidor pudo entregar **`901.69 MB`** en `4,000` descargas simultáneas sin caerse.

---

## 2. ¿Cómo se hicieron las pruebas y en qué equipo?

- **Computador donde se midió:** Portátil con procesador **AMD Ryzen 7 7730U** (16 hilos) y **13.84 GB de memoria RAM** (`2.48 GB` libres al momento de arrancar la prueba).
- **Condiciones reales (sin modo desarrollo):** Se probaron los servidores ya compilados y optimizados (`ans-core` para inicio de sesión, `backend-node` para proyectos/catálogos, `backend-python` en un solo proceso para óptica/PDFs y MySQL con límite por defecto de `151` conexiones).
- **Sin tocar datos reales:** Para simular a los 100 y 500 ingenieros se crearon usuarios y proyectos temporales identificados con `perf-bench-*@grupoans.local` y `[PERF-BENCH]`, y el propio script los eliminó todos automáticamente al terminar.
- **Cómo era cada proyecto de prueba:** Cada usuario trabajaba en su propio plano con **4 cámaras** (cálculo DORI, NVR y lectura de placas LPR), **6 muros** (opacos y de vidrio) y **6 objetos 3D `.glb` reales** del catálogo.

---

## 3. Resultados con 100 y 500 Usuarios al Mismo Tiempo

> **Guía rápida para leer las tablas:**
> - **Tiempo típico (`p50`):** lo que tardó la mitad de las operaciones.
> - **95% respondió en menos de (`p95`) / 99% (`p99`):** el tiempo que cubrió a casi todos los usuarios, incluso en momentos de pico.
> - **Operaciones/seg (`RPS`):** cuántas acciones por segundo pudo despachar el servidor.

### Escenario A: 100 usuarios concurrentes
- **Duración total de la prueba:** `10.33 segundos` (`2026-12-04T19:56:36.438Z` → `2026-12-04T19:56:46.773Z`).
- **Memoria RAM usada (pico / promedio):** Portal SSO `ans-core`: **`94.5 MB`** (`85.9 MB` prom.) · Servidor principal `backend-node`: **`203.8 MB`** (`175.6 MB` prom.) · Lanzador Python: **`7.6 MB`** (proceso Uvicorn independiente ~`30–35 MB`).

| Qué estaban haciendo los usuarios | Peticiones | Éxito | Ops/seg (`RPS`) | Tiempo típico (`p50`) | 95% en menos de (`p95`) | 99% en menos de (`p99`) | Promedio | Máximo | Datos enviados (Velocidad) | Errores |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| Entrar por primera vez (SSO + validar permisos + sincronizar usuario) | 100 | 100% (100/100) | 98.64 | 972.49 ms | 989.12 ms | 989.4 ms | 931.15 ms | 989.57 ms | 0.00 MB (0 MB/s) | Ninguno |
| Seguir navegando ya conectado (permisos en memoria rápida) | 100 | 100% (100/100) | 841.16 | 84.69 ms | 86.62 ms | 88.8 ms | 81.73 ms | 88.9 ms | 0.00 MB (0.01 MB/s) | Ninguno |
| Abrir catálogos y descargar múltiples modelos 3D `.glb` | 800 | 100% (800/800) | 237.39 | 2533.68 ms | 3183.66 ms | 3296.12 ms | 2506.1 ms | 3311.79 ms | 180.33 MB (53.51 MB/s) | Ninguno |
| Crear, consultar y guardar proyectos distintos en MySQL | 300 | 100% (300/300) | 205.88 | 435.21 ms | 851.22 ms | 863.59 ms | 429.53 ms | 869.94 ms | 1.16 MB (0.8 MB/s) | Ninguno |
| Calcular cobertura de cámaras en Python (`POST /api/simulation/analyze`) | 100 | 100% (100/100) | 71.32 | 1330.52 ms | 1380.16 ms | 1383.42 ms | 1177.69 ms | 1384.49 ms | 1.48 MB (1.05 MB/s) | Ninguno |
| Descargar 10 informes PDF exactamente a la vez | 10 | 100% (10/10) | 10.8 | 894.93 ms | 925.03 ms | 925.03 ms | 903.75 ms | 925.03 ms | 0.35 MB (0.38 MB/s) | Ninguno |
| Descargar 25 informes PDF exactamente a la vez | 25 | 100% (25/25) | 12.33 | 2010.89 ms | 2023.51 ms | 2025.31 ms | 1954.99 ms | 2025.31 ms | 0.88 MB (0.44 MB/s) | Ninguno |

### Escenario B: 500 usuarios concurrentes
- **Duración total de la prueba:** `47.57 segundos` (`2026-12-04T19:56:48.790Z` → `2026-12-04T19:57:36.357Z`).
- **Memoria RAM usada (pico / promedio):** Portal SSO `ans-core`: **`131.2 MB`** (`116.6 MB` prom.) · Servidor principal `backend-node`: **`401.5 MB`** (`315.2 MB` prom.) · Lanzador Python: **`7.6 MB`** (proceso Uvicorn independiente ~`30–35 MB`).

| Qué estaban haciendo los usuarios | Peticiones | Éxito | Ops/seg (`RPS`) | Tiempo típico (`p50`) | 95% en menos de (`p95`) | 99% en menos de (`p99`) | Promedio | Máximo | Datos enviados (Velocidad) | Errores |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| Entrar por primera vez (SSO + validar permisos + sincronizar usuario) | 500 | 100% (500/500) | 152.55 | 3044.56 ms | 3099.46 ms | 3101.52 ms | 2840.3 ms | 3102.29 ms | 0.01 MB (0 MB/s) | Ninguno |
| Seguir navegando ya conectado (permisos en memoria rápida) | 500 | 100% (500/500) | 772.66 | 466.65 ms | 502.03 ms | 505.48 ms | 429.43 ms | 506.26 ms | 0.01 MB (0.01 MB/s) | Ninguno |
| Abrir catálogos y descargar múltiples modelos 3D `.glb` | 4000 | 100% (4000/4000) | 213.73 | 14497.08 ms | 17626.05 ms | 18285.04 ms | 13995.66 ms | 18385.92 ms | 901.69 MB (48.18 MB/s) | Ninguno |
| Crear, consultar y guardar proyectos distintos en MySQL | 1500 | 100% (1500/1500) | 121.19 | 2761.4 ms | 6698.59 ms | 7188.42 ms | 3578.85 ms | 9353.79 ms | 5.81 MB (0.47 MB/s) | Ninguno |
| Calcular cobertura de cámaras en Python (`POST /api/simulation/analyze`) | 500 | 98.4% (492/500) | 56.01 | 8500.38 ms | 8844.11 ms | 8863.49 ms | 7518.88 ms | 8893.13 ms | 7.27 MB (0.81 MB/s) | 8 rechazos (`HTTP 502`) por cola llena |
| Descargar 10 informes PDF exactamente a la vez | 10 | 100% (10/10) | 9.12 | 1092.34 ms | 1095.5 ms | 1095.5 ms | 1090.13 ms | 1095.5 ms | 0.35 MB (0.32 MB/s) | Ninguno |
| Descargar 25 informes PDF exactamente a la vez | 25 | 100% (25/25) | 9.98 | 2013.6 ms | 2503.17 ms | 2503.3 ms | 1763.27 ms | 2503.3 ms | 0.88 MB (0.35 MB/s) | Ninguno |

---

## 4. Problemas que aparecieron en la primera corrida y cómo se arreglaron

En la primera prueba masiva aparecieron fallos al guardar proyectos simultáneamente; con cuatro ajustes puntuales en el servidor se eliminaron por completo:

1. **Atascos al guardar proyectos al mismo tiempo (`HTTP 500` en MySQL):**
   - **Qué pasaba:** Cada parte del servidor abría su propia fila de conexiones a MySQL (4 filas separadas) y, al crear proyectos nuevos, intentaba borrar cámaras/muros viejos que ni siquiera existían. Con mucha gente guardando a la vez, MySQL bloqueaba las tablas y devolvía errores (`23` fallos en 100 usuarios y `66` fallos en 500 usuarios).
   - **Cómo se arregló:** Se unificó la base de datos en una sola fila compartida de hasta `35` conexiones (`prismaClient.ts`), se saltó el borrado innecesario cuando un proyecto es nuevo, se evitó consultar de más la tabla de usuarios cuando el autor ya venía listo y se suavizó el nivel de bloqueo de la transacción. **Resultado: 100% de éxito al guardar en 100 y 500 usuarios.**
2. **Preguntas repetidas de permisos al Portal ANS:**
   - **Qué pasaba:** Si un mismo usuario abría varias secciones a la vez, el servidor preguntaba varias veces lo mismo al Portal (`ans-core`).
   - **Cómo se arregló:** Si ya hay una consulta de permisos en camino para ese usuario (`CorePermissionResolver.ts`), las demás esperan esa misma respuesta en lugar de repetir la llamada.
3. **Descarga más ágil de archivos `.glb` y miniaturas:**
   - **Cómo se arregló:** Se activó la marca de caché permanente (`immutable: true`) y conexiones persistentes (`keepAliveTimeout`) en `server.ts`, haciendo que la entrega de modelos 3D con 500 usuarios subiera de `175.54` a **`213.73` operaciones por segundo**.

### Comparativa Antes vs. Después (Mejoras de Servidor y Base de Datos)

| Prueba | Qué se midió | Tiempo (`p95`) Antes | Tiempo (`p95`) Después | Éxito Antes | Éxito Después | Ops/seg Antes | Ops/seg Después |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 100 usuarios | Entrar por primera vez (SSO frío) | 1240.53 ms | 989.12 ms | 100% | 100% | 78.57 | 98.64 |
| 100 usuarios | Seguir conectado (permisos en caché) | 164.76 ms | 86.62 ms | 100% | 100% | 449.61 | 841.16 |
| 100 usuarios | Catálogos y descarga `.glb` | 4144.68 ms | 3183.66 ms | 100% | 100% | 181.4 | 237.39 |
| 100 usuarios | Guardar proyectos en MySQL | 1463.16 ms | 851.22 ms | **91.7%** | **100%** | 128.19 | 205.88 |
| 100 usuarios | Análisis óptico Python | 1621.39 ms | 1380.16 ms | 100% | 100% | 60.26 | 71.32 |
| 100 usuarios | 10 PDFs simultáneos | 1212.13 ms | 925.03 ms | 100% | 100% | 8.24 | 10.8 |
| 100 usuarios | 25 PDFs simultáneos | 3178.1 ms | 2023.51 ms | 100% | 100% | 7.83 | 12.33 |
| 500 usuarios | Entrar por primera vez (SSO frío) | 4794.42 ms | 3099.46 ms | 100% | 100% | 102.19 | 152.55 |
| 500 usuarios | Seguir conectado (permisos en caché) | 654.92 ms | 502.03 ms | 100% | 100% | 567.51 | 772.66 |
| 500 usuarios | Catálogos y descarga `.glb` | 21944.98 ms | 17626.05 ms | 100% | 100% | 175.54 | 213.73 |
| 500 usuarios | Guardar proyectos en MySQL | 7750.05 ms | 6698.59 ms | **95.4%** | **100%** | 115.64 | 121.19 |
| 500 usuarios | Análisis óptico Python | 6987.12 ms | 8844.11 ms | 100% | 98.4% | 69.23 | 56.01 |
| 500 usuarios | 10 PDFs simultáneos | 996.06 ms | 1095.5 ms | 100% | 100% | 10.03 | 9.12 |
| 500 usuarios | 25 PDFs simultáneos | 2597.25 ms | 2503.17 ms | 100% | 100% | 9.61 | 9.98 |

---

## 5. ¿Qué pasa cuando un mismo proyecto tiene demasiados objetos 3D (`.glb`)?

En las pruebas de 100 y 500 usuarios cada plano tenía 6 objetos 3D. Pero, **¿qué pasa si un ingeniero diseña un supermercado, parqueadero o aeropuerto con 200 o 500 objetos `.glb` en un solo proyecto** (estanterías, carros, cajeros, personas, racks)?

Antes de optimizar esta parte, mover una sola cámara o arrastrar una silla en un plano tan grande hacía que la pantalla se sintiera lenta o con tirones. Para evitarlo, se aplicaron **5 mejoras prácticas**:

### 1. Mover una cámara o un carro ya no reconstruye todo el mundo 3D
- **Ejemplo en la app:** Imagina que tienes un parqueadero con **300 carros 3D** y mueves **1 cámara** o corres **1 carro** medio metro en el plano 2D.
- **Antes:** El visor 3D borraba por completo todo el escenario (piso, muros, cámaras y los 300 carros) y volvía a armar los 300 modelos desde cero cada vez que movías el mouse.
- **Ahora:** El escenario 3D está dividido en tres carpetas separadas: *Entorno (plano y muros)*, *Cámaras* y *Objetos 3D* (`useThreeScene.ts`, `GLBObjects.tsx`, `Viewport3DPov.tsx`). Si mueves una cámara, los 300 carros ni se tocan; si mueves un carro, solo se actualizan las coordenadas de ese carro en concreto; y si agregas varios objetos nuevos, se cargan en paralelo al mismo tiempo.

### 2. Se eliminó el doble dibujo de la vista 3D
- **Ejemplo en la app:** Cuando ves la vista en primera persona (POV) de una cámara mirando hacia el patio de comidas.
- **Antes:** Había dos motores de animación corriendo al mismo tiempo (`useThreeScene.ts` y `Viewport3DPov.tsx`), dibujando exactamente la misma escena 3D **dos veces por cada cuadro**.
- **Ahora:** Quedó un único ciclo de dibujo. La tarjeta gráfica hace la mitad del trabajo para mostrar exactamente lo mismo.

### 3. Medir cada modelo 3D una sola vez, no 300 veces
- **Ejemplo en la app:** Colocas 100 estanterías idénticas en un almacén.
- **Antes:** Aunque las 100 estanterías usaban el mismo archivo `.glb`, al crear cada copia el navegador volvía a recorrer todos sus triángulos (hasta 25,000 por pieza) para centrarla y apoyarla en el suelo.
- **Ahora:** La pieza se mide **una sola vez** cuando entra en memoria (`GlbFlyweightCache.ts`) y todas las copias aprovechan esa misma alineación sin volver a contar triángulos.

### 4. Sombras inteligentes cuando el plano está muy lleno
- **Ejemplo en la app:** Un proyecto normal de oficina con 15 muebles frente a una bodega logística con 250 estibas y estanterías.
- **Antes:** Cada objeto 3D calculaba sombra en tiempo real, obligando a la tarjeta gráfica a dibujar cada escena dos veces (una para las sombras y otra para la imagen).
- **Ahora:** Si el proyecto tiene **hasta 80 objetos 3D**, todos proyectan sombras normalmente; si supera los **80 objetos**, las sombras de los objetos 3D se apagan automáticamente (los muros siguen conservando sus sombras) para que la cámara 3D se siga moviendo con total suavidad.

### 5. Cada cámara solo revisa lo que tiene enfrente (en 2D, en la lista 3D y en Python)
- **Ejemplo en la app:** Tienes **500 objetos** repartidos por todo un centro comercial y **8 cámaras**. Una cámara en la puerta norte alcanza `25 metros` y apunta hacia el norte.
- **Antes:** Al arrastrar esa cámara en el plano 2D, para calcular su sombra ciega (los rayos rojos/verdes DORI) y la lista de objetivos visibles en el visor 3D, el sistema revisaba **los 500 objetos del centro comercial**, incluso los carros que estaban a `100 metros` o detrás de la cámara. Además, la lista de objetivos del visor 3D volvía a reunir todos los muros y objetos una y otra vez por cada objeto revisado.
- **Ahora (`SpatialCulling2D.ts`, `OpticalStrategy.ts`, `TargetVisibilityEvaluator.ts`, `visibility_strategy.py`):**
  1. Primero cada cámara descarta en un instante todo lo que queda **fuera de su alcance o fuera de su ángulo de visión**.
  2. Luego ordena los pocos obstáculos que sí quedaron enfrente para calcular las sombras ciegas sin revisar objetos lejanos.
  3. Al pintar los objetos en 2D (`SceneObjects2DRenderer.ts`), el color de cada tipo se consulta de forma directa en una tabla rápida en lugar de buscarlo en una lista uno por uno.

### Tiempos reales medidos después de estas mejoras
Se midió cuánto tarda la aplicación en recalcular **8 cámaras completas a la vez** (zonas DORI, sombras ciegas 2D y lista de objetivos visibles del visor 3D) según la cantidad de objetos 3D en el mismo plano:

| Cantidad de objetos `.glb` en un solo proyecto | Tiempo total cálculo óptico (8 cámaras) | Lista de objetivos visibles en 3D (HUD) | Sensación en pantalla (meta < `16.6 ms` para 60 FPS) |
| :---: | :---: | :---: | :--- |
| **50 objetos** | **`4.54 ms`** | **`0.70 ms`** | Instantáneo (60 FPS fluidos) |
| **200 objetos** | **`8.20 ms`** | **`2.04 ms`** | Muy fluido (60 FPS) |
| **500 objetos** | **`7.87 ms`** | **`0.81 ms`** | Muy fluido (incluso con 500 objetos sigue por debajo de `9 ms`) |

- Además, en el motor **Python** se agregó una prueba automática con **300 obstáculos `.glb` y 4 cámaras** (`test_dense_scene_300_glb_obstacles_performance_and_occlusion`), que se completó en menos de **`0.5 segundos`** (las 24 pruebas del motor Python pasaron sin fallos en `4.18 s`).

---

## 6. Recomendaciones para el Servidor de Producción (500 Usuarios)

Para que el sistema funcione en oficina/nube con 500 ingenieros sin esos 8 rechazos puntuales en Python y con login casi instantáneo:

1. **Activar Redis 7 para permisos (`ans-core` y `backend-node`):** Configurar `REDIS_URL="redis://127.0.0.1:6379"`. Así el Simulador lee los permisos en memoria compartida sin tener que preguntarle por HTTP a `ans-core` cuando entran cientos de personas al tiempo.
2. **Darle varios procesos al motor Python (`Uvicorn` / `Gunicorn`):** En lugar de 1 solo proceso, arrancar de **4 a 8 workers** (por ejemplo `uvicorn app.main:app --workers 4 --backlog 2048` en Linux o `gunicorn -k uvicorn.workers.UvicornWorker -w 4`) para atender sin rechazos ráfagas de 500 cálculos ópticos y exportaciones PDF simultáneas.
3. **Ajustar conexiones de MySQL y Prisma:** Mantener `DATABASE_URL` con `?connection_limit=35&pool_timeout=20` (o `40` si el servidor tiene buena RAM) y configurar `max_connections=300` en MySQL 8 para que `ans-core` y `simulador-cctv` tengan margen de sobra.
4. **Entregar los `.glb` y miniaturas directamente con Nginx:** Configurar Nginx para servir `/uploads/models/*.glb` y `/uploads/thumbnails/*.webp` directo desde disco (con caché de 7 días), quitándole a Node.js el peso de enviar cientos de megabytes de archivos binarios.
