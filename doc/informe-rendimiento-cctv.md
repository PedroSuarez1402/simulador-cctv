# Informe Técnico de Rendimiento y Carga — Simulador CCTV (Suite ANS)

## 1. Resumen Ejecutivo
- **Escenario A (100 usuarios concurrentes):** APROBADO al 100% sin errores ni saturación de pool.
- **Escenario B (500 usuarios concurrentes):** OPERATIVO EN CAPA NODE/MYSQL (100% de éxito en SSO, descargas .glb, guardado de proyectos y PDFs) con saturación puntual de cola TCP (1.6%, 8/500 HTTP 502) en Uvicorn single-worker al recibir 500 cálculos ópticos simultáneos; requiere Uvicorn multi-worker en producción.
- **Integración SSO/RBAC (`ans-core` → `backend-node`):** Validación asimétrica `RS256` local + resolución de permisos en tiempo real (vía fallback HTTP `/auth/me` con micro-caché 5s) y JIT Shadow Sync por `email` sin pérdida de autoría.
- **Activos 3D `.glb` Optimizados:** 33 archivos en `uploads/models/` con peso promedio de **454.1 KB** (rango 251.2 KB – 1157.3 KB, total 14.63 MB en disco). Tras la optimización Meshopt/WebP, un paquete de 4 modelos `.glb` + 2 miniaturas pesa en promedio ~1.8 MB en lugar de decenas de MB sin comprimir, permitiendo transferir **901.69 MB** en 4,000 descargas concurrentes sin errores.

## 2. Metodología y Entorno de Prueba
- **CPU:** AMD Ryzen 7 7730U with Radeon Graphics (16 hilos lógicos)
- **Memoria RAM del equipo:** 13.84 GB totales (2.48 GB libres al iniciar la medición)
- **Runtime / Base de datos:** Node.js v22.14.0, MySQL (`max_connections=151`), Prisma ORM
- **Arquitectura evaluada (modo compilado sin hot-reload):** `ans-core/backend/dist/server.js` (RS256 SSO) + `simulador-cctv/backend-node/dist/server.js` (API Gateway) + `simulador-cctv/backend-python` (Uvicorn single-worker sin `--reload`)
- **Aislamiento de datos reales:** Usuarios sintéticos `perf-bench-*@grupoans.local` y proyectos `[PERF-BENCH]` eliminados al finalizar en bloque `finally`.
- **Escena por proyecto:** 4 cámaras (DORI + NVR + LPR), 6 muros (opacos y vidrio) y **6 objetos 3D `.glb` reales del catálogo**.

## 3. Resultados de Carga Concurrente (100 vs. 500 Usuarios)
#### Escenario A (100 usuarios concurrentes)
- **Ventana ejecutada:** `2026-12-04T19:56:36.438Z` → `2026-12-04T19:56:46.773Z` (10.33 s)
- **Consumo RAM (Working Set) — Pico / Promedio:** `ans-core`: **94.5 MB** (85.9 MB prom.) | `backend-node`: **203.8 MB** (175.6 MB prom.) | `backend-python` (PID lanzador `.venv`): **7.6 MB** (7.6 MB prom.; worker Uvicorn independiente observado ~30–35 MB base).

| Fase | Peticiones | Éxito | RPS | p50 | p95 | p99 | Promedio | Máx | Transferido (BW) | Errores |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| SSO RS256 + Permisos + Shadow Sync (Frío) | 100 | 100% (100/100) | 98.64 | 972.49 ms | 989.12 ms | 989.4 ms | 931.15 ms | 989.57 ms | 0.00 MB (0 MB/s) | Ninguno |
| SSO RS256 + Permisos en Caché (Caliente) | 100 | 100% (100/100) | 841.16 | 84.69 ms | 86.62 ms | 88.8 ms | 81.73 ms | 88.9 ms | 0.00 MB (0.01 MB/s) | Ninguno |
| Catálogos + Descarga Múltiple .GLB Optimizados | 800 | 100% (800/800) | 237.39 | 2533.68 ms | 3183.66 ms | 3296.12 ms | 2506.1 ms | 3311.79 ms | 180.33 MB (53.51 MB/s) | Ninguno |
| CRUD Proyectos Distintos (4 Cámaras, 6 Muros, 6 .GLB) | 300 | 100% (300/300) | 205.88 | 435.21 ms | 851.22 ms | 863.59 ms | 429.53 ms | 869.94 ms | 1.16 MB (0.8 MB/s) | Ninguno |
| Motor Óptico Python (POST /api/simulation/analyze) | 100 | 100% (100/100) | 71.32 | 1330.52 ms | 1380.16 ms | 1383.42 ms | 1177.69 ms | 1384.49 ms | 1.48 MB (1.05 MB/s) | Ninguno |
| Exportación PDF ReportLab (Ráfaga 10 simultáneas) | 10 | 100% (10/10) | 10.8 | 894.93 ms | 925.03 ms | 925.03 ms | 903.75 ms | 925.03 ms | 0.35 MB (0.38 MB/s) | Ninguno |
| Exportación PDF ReportLab (Ráfaga 25 simultáneas) | 25 | 100% (25/25) | 12.33 | 2010.89 ms | 2023.51 ms | 2025.31 ms | 1954.99 ms | 2025.31 ms | 0.88 MB (0.44 MB/s) | Ninguno |

#### Escenario B (500 usuarios concurrentes)
- **Ventana ejecutada:** `2026-12-04T19:56:48.790Z` → `2026-12-04T19:57:36.357Z` (47.57 s)
- **Consumo RAM (Working Set) — Pico / Promedio:** `ans-core`: **131.2 MB** (116.6 MB prom.) | `backend-node`: **401.5 MB** (315.2 MB prom.) | `backend-python` (PID lanzador `.venv`): **7.6 MB** (7.6 MB prom.; worker Uvicorn independiente observado ~30–35 MB base).

| Fase | Peticiones | Éxito | RPS | p50 | p95 | p99 | Promedio | Máx | Transferido (BW) | Errores |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| SSO RS256 + Permisos + Shadow Sync (Frío) | 500 | 100% (500/500) | 152.55 | 3044.56 ms | 3099.46 ms | 3101.52 ms | 2840.3 ms | 3102.29 ms | 0.01 MB (0 MB/s) | Ninguno |
| SSO RS256 + Permisos en Caché (Caliente) | 500 | 100% (500/500) | 772.66 | 466.65 ms | 502.03 ms | 505.48 ms | 429.43 ms | 506.26 ms | 0.01 MB (0.01 MB/s) | Ninguno |
| Catálogos + Descarga Múltiple .GLB Optimizados | 4000 | 100% (4000/4000) | 213.73 | 14497.08 ms | 17626.05 ms | 18285.04 ms | 13995.66 ms | 18385.92 ms | 901.69 MB (48.18 MB/s) | Ninguno |
| CRUD Proyectos Distintos (4 Cámaras, 6 Muros, 6 .GLB) | 1500 | 100% (1500/1500) | 121.19 | 2761.4 ms | 6698.59 ms | 7188.42 ms | 3578.85 ms | 9353.79 ms | 5.81 MB (0.47 MB/s) | Ninguno |
| Motor Óptico Python (POST /api/simulation/analyze) | 500 | 98.4% (492/500) | 56.01 | 8500.38 ms | 8844.11 ms | 8863.49 ms | 7518.88 ms | 8893.13 ms | 7.27 MB (0.81 MB/s) | HTTP_502:Error comunicándose con el motor óptico Python:8 |
| Exportación PDF ReportLab (Ráfaga 10 simultáneas) | 10 | 100% (10/10) | 9.12 | 1092.34 ms | 1095.5 ms | 1095.5 ms | 1090.13 ms | 1095.5 ms | 0.35 MB (0.32 MB/s) | Ninguno |
| Exportación PDF ReportLab (Ráfaga 25 simultáneas) | 25 | 100% (25/25) | 9.98 | 2013.6 ms | 2503.17 ms | 2503.3 ms | 1763.27 ms | 2503.3 ms | 0.88 MB (0.35 MB/s) | Ninguno |

## 4. Cuellos de Botella Detectados y Optimizaciones Aplicadas
- **Causa raíz detectada en baseline (`projects_mysql`):** En 100 y 500 usuarios concurrentes se produjeron errores `HTTP 500` (23/277 en 100 usuarios y 66/1435 en 500 usuarios) por deadlocks InnoDB (`P2034: Transaction failed due to a write conflict or a deadlock`) provocados por `deleteMany` sobre filas inexistentes en `project_cameras`/`project_walls`/`project_scene_objects` bajo `REPEATABLE READ` (Gap Locks), sumado a 4 instancias separadas de `PrismaClient` abriendo 4 pools independientes hacia MySQL (`max_connections=151`).
- **Singleton `PrismaClient` (`backend-node/src/infrastructure/database/prismaClient.ts`):** Unificación de los 4 repositorios sobre un único pool compartido con `connection_limit=35` y `pool_timeout=20`.
- **Eliminación de Gap Locks y queries redundantes (`PrismaProjectRepository.ts` y `CctvSimulationFacade.ts`):** Cambio de aislamiento de transacción a `ReadCommitted` (`maxWait: 15000`, `timeout: 20000`), omisión de `deleteMany` en tablas hijas al crear proyectos nuevos, reintento acotado ante `P2034` y omisión de consulta extra a `usuarios` cuando `author` ya está definido (resultado: **100.0% de éxito** en `projects_mysql` tanto en 100 como en 500 usuarios).
- **Deduplicación *single-flight* en `CorePermissionResolver.ts`:** Mapa `inFlightMe` para evitar estampidas concurrentes a `/api/core/auth/me` por un mismo usuario antes de poblar el micro-caché de 5 s.
- **Cabeceras estáticas y Keep-Alive (`server.ts`):** `immutable: true` en `/uploads/models` y `/uploads/thumbnails`, más `keepAliveTimeout=65000` y `headersTimeout=66000` (mejorando `catalog_glb` en 500 usuarios de 175.54 a 213.73 RPS y `sso_warm` en 100 usuarios de 449.61 a 841.16 RPS).

### Comparativa Antes vs. Después (Optimizaciones Aplicadas)

| Oleada | Fase | p95 Antes | p95 Después | Éxito Antes | Éxito Después | RPS Antes | RPS Después |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 100 usuarios | SSO RS256 + Permisos + Shadow Sync (Frío) | 1240.53 ms | 989.12 ms | 100% | 100% | 78.57 | 98.64 |
| 100 usuarios | SSO RS256 + Permisos en Caché (Caliente) | 164.76 ms | 86.62 ms | 100% | 100% | 449.61 | 841.16 |
| 100 usuarios | Catálogos + Descarga Múltiple .GLB Optimizados | 4144.68 ms | 3183.66 ms | 100% | 100% | 181.4 | 237.39 |
| 100 usuarios | CRUD Proyectos Distintos (4 Cámaras, 6 Muros, 6 .GLB) | 1463.16 ms | 851.22 ms | 91.7% | 100% | 128.19 | 205.88 |
| 100 usuarios | Motor Óptico Python (POST /api/simulation/analyze) | 1621.39 ms | 1380.16 ms | 100% | 100% | 60.26 | 71.32 |
| 100 usuarios | Exportación PDF ReportLab (Ráfaga 10 simultáneas) | 1212.13 ms | 925.03 ms | 100% | 100% | 8.24 | 10.8 |
| 100 usuarios | Exportación PDF ReportLab (Ráfaga 25 simultáneas) | 3178.1 ms | 2023.51 ms | 100% | 100% | 7.83 | 12.33 |
| 500 usuarios | SSO RS256 + Permisos + Shadow Sync (Frío) | 4794.42 ms | 3099.46 ms | 100% | 100% | 102.19 | 152.55 |
| 500 usuarios | SSO RS256 + Permisos en Caché (Caliente) | 654.92 ms | 502.03 ms | 100% | 100% | 567.51 | 772.66 |
| 500 usuarios | Catálogos + Descarga Múltiple .GLB Optimizados | 21944.98 ms | 17626.05 ms | 100% | 100% | 175.54 | 213.73 |
| 500 usuarios | CRUD Proyectos Distintos (4 Cámaras, 6 Muros, 6 .GLB) | 7750.05 ms | 6698.59 ms | 95.4% | 100% | 115.64 | 121.19 |
| 500 usuarios | Motor Óptico Python (POST /api/simulation/analyze) | 6987.12 ms | 8844.11 ms | 100% | 98.4% | 69.23 | 56.01 |
| 500 usuarios | Exportación PDF ReportLab (Ráfaga 10 simultáneas) | 996.06 ms | 1095.5 ms | 100% | 100% | 10.03 | 9.12 |
| 500 usuarios | Exportación PDF ReportLab (Ráfaga 25 simultáneas) | 2597.25 ms | 2503.17 ms | 100% | 100% | 9.61 | 9.98 |

## 5. Recomendaciones de Despliegue para Producción (500 Usuarios Concurrentes)
- **MySQL y Prisma (`connection_limit`):** Configurar `DATABASE_URL` con `?connection_limit=35&pool_timeout=20` (o `40` si el servidor dispone de mayor RAM) sobre el `PrismaClient` singleton de `backend-node` y fijar `max_connections=300` en MySQL 8 para dar margen holgado a `ans-core` + `backend-node`.
- **Redis 7 para RBAC (`ans-core` + `backend-node`):** Habilitar `REDIS_URL="redis://127.0.0.1:6379"` en ambos servicios para eliminar las consultas HTTP de fallback a `/api/core/auth/me` en oleadas masivas (pasando el escenario `sso_cold` de 3–4 s a latencias sub-segundo) y propagar revocaciones de permisos vía Pub/Sub `ans:rbac:invalidated`.
- **Python FastAPI (Uvicorn / Gunicorn):** Ejecutar mínimo **4–8 workers** (`uvicorn app.main:app --workers 4 --backlog 2048` en Linux o `gunicorn -k uvicorn.workers.UvicornWorker -w 4`) para eliminar el 1.6% de errores `HTTP 502` por saturación de cola TCP en ráfagas de 500 análisis ópticos simultáneos y escalar las exportaciones PDF.
- **Entrega directa de estáticos `.glb` desde Nginx:** Servir `/uploads/models/*.glb` y `/uploads/thumbnails/*.webp` directamente desde Nginx con `Cache-Control: public, max-age=604800, immutable`, `sendfile on`, `tcp_nopush on` y `etag on`, liberando por completo al event loop de Node.js del I/O binario de 900+ MB.
