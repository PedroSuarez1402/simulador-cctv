# Persistencia de Proyectos, Aislamiento de Usuarios y Uso de Almacenamiento

Este documento explica, en un lenguaje claro y práctico, cómo funciona el guardado de proyectos en el **Simulador CCTV**, por qué se tomaron ciertas decisiones en la base de datos y en el manejo de archivos, qué papel cumplen las cookies y el `localStorage`, y cómo garantizamos que los proyectos de un usuario **nunca se crucen** con los de otro.

La arquitectura actual (homologada bajo estándares SaaS empresariales en la **Fase A** de backend y **Fase B** de frontend) está diseñada para escalar y **comercializarse como servicio (SaaS) a múltiples empresas clientes**.

---

## 1. La idea general: ¿cómo se reparte la información?

En lugar de guardar todo en un solo lugar (lo cual haría la aplicación lenta o insegura), dividimos la información según su propósito:

| Dónde se guarda | Qué se guarda ahí | Para qué sirve |
| :--- | :--- | :--- |
| **Cookies del navegador** (`ans_access_token`) | El pase de identidad (token SSO firmado). | Demostrarle al servidor **quién eres** en cada petición sin que tengas que iniciar sesión a cada rato. |
| **`localStorage` del navegador** | El borrador automático de tu escena actual (cámaras, muros, plano, cambios sin guardar). | Evitar que pierdas tu trabajo si se recarga la página o se cierra el navegador antes de guardar en el servidor. |
| **Base de Datos (MySQL + Prisma)** | Usuarios (con su identidad inmutable `core_user_id`), proyectos (`version`, `organization_id`), cámaras, muros, objetos colocados y catálogos. | Persistencia permanente, consultas rápidas, control de versiones optimista y separación estricta por dueño. |
| **Archivos en disco del servidor** (`uploads/`) | Planos arquitectónicos 2D (`floorplans/`), modelos 3D pesados (`.glb` en `models/`) y miniaturas (`thumbnails/`). | Mantener la base de datos liviana y veloz, evitando inflarla con imágenes o binarios gigantes. |
| **Archivo `.json` descargable** | Copia portátil completa de un proyecto. | Permitir respaldos manuales o compartir un diseño puntual fuera de la plataforma. |

---

## 2. Decisiones en la Base de Datos (MySQL + Prisma)

El esquema de base de datos está definido en `backend-node/prisma/schema.prisma`, gestionado por `PrismaProjectRepository.ts` y `ProjectRecordMapper.ts`, y orquestado por `ProjectService.ts`.

### ¿Por qué guardamos los proyectos en tablas separadas y no en un solo bloque de texto (JSON)?

Un proyecto CCTV tiene un plano, decenas de cámaras, muros, obstáculos y objetos 3D. Elegimos un **modelo relacional normalizado** con 4 tablas conectadas:

1. **`projects`**: La ficha principal del proyecto (nombre, autor, organización, `organization_id`, `version`, notas, ruta del plano arquitectónico, escala en `px/m`, desplazamiento 3D y el `user_id` del dueño).
2. **`project_cameras`**: Cada cámara colocada en ese proyecto (posición, altura, lente, megapíxeles, configuración LPR, etc.).
3. **`project_walls`**: Cada muro o tabique de vidrio dibujado en el plano.
4. **`project_scene_objects`**: Cada objeto 3D (personas, vehículos, mobiliario) ubicado en la escena.

**¿Por qué se tomó esta decisión?**
- **Listados ultrarrápidos y ligeros:** Cuando abres *"Proyectos Guardados"* (`GET /api/projects`), el servidor **nunca descarga los planos ni el detalle de cada cámara**. Solo consulta los datos de cabecera (`id`, `name`, `version`, `organizationId`, fechas) y pide a MySQL que cuente cámaras, muros y objetos (`_count`). Eso hace que la lista responda en milisegundos.
- **Limpieza automática (`onDelete: Cascade`):** Si eliminas un proyecto, MySQL borra automáticamente todas sus cámaras, muros y objetos asociados. No queda basura huérfana.
- **Guardado seguro ("todo o nada"):** Al guardar o actualizar un proyecto, `PrismaProjectRepository.upsert()` envuelve toda la operación en una **transacción** (`prisma.$transaction`). Si algo falla a mitad del guardado, la base de datos revierte todo para que el proyecto nunca quede corrupto a medias. Además, reintenta automáticamente ante choques momentáneos de concurrencia (`P2034`).

### El truco de los IDs compuestos para evitar choques entre proyectos

En el navegador, cuando creas cámaras o muros, es normal que se generen identificadores simples o parecidos (por ejemplo, `cam-01` o `wall-1`). Si dos proyectos o copias duplicadas usaran el mismo ID interno en MySQL, la llave primaria chocaría.

Para resolverlo sin complicar al usuario:
- Al **guardar en MySQL**, el mapeador antepone el ID del proyecto al ID de cada elemento (`${projectId}:${entityId}`, función `toScopedChildId`). Así, `cam-01` del proyecto A se guarda como `proj-aaa:cam-01`, y al **duplicar un proyecto** (`POST /api/projects/:id/duplicate`), la copia nace con su propio ID (`proj-bbb:cam-01`) en **versión `1`**.
- Al **leer desde MySQL**, el mapeador quita ese prefijo (`fromScopedChildId`), devolviendo al frontend el ID limpio original (`cam-01`).

### Identidad inmutable (`core_user_id`) en Usuarios Espejo (*JIT Shadow Sync*)

La autenticación corporativa centralizada vive en el servicio `ans-core`, que emite un identificador UUID único e inmutable (`sub`) para cada persona. Sin embargo, los proyectos viven en la base local del simulador (`ans_cctv`) enlazados a `usuarios.id` (`BigInt`).

Antes, si una empresa corregía o cambiaba el correo electrónico de un ingeniero en `ans-core`, el simulador buscaba solo por correo y terminaba creándole un usuario nuevo, dejándolo sin acceso a sus proyectos antiguos.

**Cómo funciona ahora (`ShadowUserSyncService` + `PrismaUserRepository`):**
1. La tabla `usuarios` tiene la columna única e indexada `core_user_id` donde se guarda el `sub` inmutable de `ans-core`.
2. Cuando el usuario entra, el sistema busca **primero por `core_user_id`**.
   - Si ya existe y cambió su correo o nombre en `ans-core`, actualiza esos datos localmente **conservando exactamente el mismo `id` interno (`BigInt`) y todos sus proyectos**.
3. Si no aparece por `core_user_id` pero sí existe un usuario histórico con ese correo y `core_user_id` vacío, **lo vincula automáticamente** guardando su `core_user_id` sin tocar su `id` ni sus proyectos.
4. Además, la caché en memoria (5 minutos) detecta si el correo o nombre del token cambió y fuerza la actualización inmediata en MySQL.

---

## 3. Control de Versiones Optimista y Privacidad SaaS

### ¿Qué pasa si abres el mismo proyecto en dos pestañas o computadores? (`version`, `409` y Modal de Conflicto)

Cada proyecto en `projects` tiene una columna `version` (que inicia en `1` al crear o duplicar un proyecto y sube `+1` en cada actualización). En la interfaz del frontend, la versión actual (`v1`, `v2`, etc.) se muestra de forma discreta tanto en la cabecera del proyecto (`ProjectHeaderTitle`) como en cada tarjeta de *Mis Proyectos Guardados* (`SavedProjectRowCard`).

- **Bloqueo optimista (`expectedVersion`):** Al guardar o renombrar un proyecto existente en la nube, `ProjectApiClient` envía `expectedVersion`. Dentro de la transacción, MySQL verifica que la versión siga siendo exactamente esa. Si otro dispositivo o pestaña guardó una versión más reciente, el servidor **rechaza la sobrescritura con HTTP `409 Conflict` (`code: "VERSION_CONFLICT"`)**.
- **Resolución amigable en el Frontend (`VersionConflictModal`):** En lugar de un error técnico genérico, aparece un modal comparando la versión local vs. la versión en la nube con dos salidas directas:
  1. **"Guardar mis cambios como proyecto nuevo"** (crea una copia independiente con tus ediciones actuales).
  2. **"Cargar la versión más reciente de la nube"** (reemplaza el borrador local con la versión actualizada tras confirmación explícita).
- **Duplicación en un clic:** Desde *Mis Proyectos Guardados*, el botón **Duplicar** llama a `POST /api/projects/:id/duplicate` para generar variantes de diseño independientes (que nacen en `v1` y comparten de forma segura el mismo plano en disco).

### Privacidad ante accesos cruzados (`404` uniforme) y Ventana 3D Desacoplada

El aislamiento ocurre en **tres frentes**:

1. **En el Backend (la barrera de seguridad real):**
   - Todas las rutas de proyectos (`/api/projects`, `/api/projects/:id`, `/api/projects/:id/duplicate`) pasan primero por `requireAuth`, que verifica criptográficamente (RS256) la cookie `ans_access_token` contra `ans-core` para resolver el `req.user.id` real en el servidor. **Nunca se confía en un `userId` enviado por el navegador.**
   - Al listar (`GET /api/projects`), MySQL filtra estrictamente `where: { userId }`.
   - Al leer, editar, duplicar o eliminar un proyecto por ID, `ProjectService` verifica quién es el dueño real (`findOwnerById`). Si el proyecto **no existe, no tiene dueño o pertenece a otro usuario**, responde de forma uniforme con **HTTP `404` ("Proyecto no encontrado.")**. Nunca devuelve `403`, evitando confirmar a terceros que un identificador existe en la base de datos.

2. **En el Navegador (`localStorage` anclado al identificador SSO):**
   - `useProjectStorage.ts` guarda los borradores locales bajo el prefijo inmutable `cctv_sso_${userId}_...` (incluyendo la versión del proyecto guardado `saved_project_version_v3` y manteniendo lectura retrocompatible del prefijo previo `cctv_u${userId}_...`), evitando que dos cuentas en el mismo navegador se crucen o sobrescriban.

3. **En la Ventana 3D Desacoplada (`/detached-3d` y `CrossWindowSyncBus`):**
   - `CrossWindowSyncBus` abre un canal `BroadcastChannel` y clave de respaldo exclusivos por usuario (`app_workspace_sync_sso_${userId}`), rechazando mensajes de cualquier otra cuenta.
   - La ventana `/detached-3d` valida su propia sesión SSO con `AuthProvider`. Si el usuario cierra sesión o cambia de cuenta en el Portal SSO (`AuthContext` revalida al enfocar la pestaña y emite `SESSION_CLEARED`), la ventana principal cierra o reinicia su estado y la ventana 3D desacoplada limpia inmediatamente su escena en memoria.

---

## 4. ¿Por qué los planos, modelos 3D y miniaturas se guardan en Archivos y no en Base de Datos?

### Planos Arquitectónicos 2D en Disco (`backend-node/uploads/floorplans/`)

Antes, los planos 2D se guardaban en MySQL como largas cadenas Base64 (`LongText`). A medida que entran más clientes, eso infla la base de datos, consume RAM innecesaria y vuelve lentos los respaldos.

**Cómo funciona ahora (`FloorplanStorageAdapter`):**
- **Validación binaria real (*magic bytes*):** Al recibir un plano Base64 (`data:image/...`), el adaptador decodifica el binario (máximo `50 MB`) y verifica su firma real de cabecera para aceptar únicamente imágenes válidas **PNG, JPEG o WebP**.
- **Transición transparente:** El adaptador guarda el archivo físico en `backend-node/uploads/floorplans/` y en MySQL se almacena **solo la ruta corta** (`/uploads/floorplans/nombre-unico.png`). Si al actualizar un proyecto llega esa ruta (o su URL completa), el adaptador la conserva sin reescribir ni duplicar archivos en disco.
- **Entrega rápida y compatible con Canvas 2D / WebGL 3D (CORS):** Express sirve `/uploads/floorplans` como archivo estático con caché HTTP de 30 días (`immutable`) y cabeceras `Cross-Origin-Resource-Policy: cross-origin` + `Vary: Origin`. En el frontend, tanto el visor 2D (`Canvas2DViewport` / `Canvas2DCaptureHelper`) como la textura del piso en Three.js (`EnvironmentMesh`) cargan las URLs de `/uploads/floorplans/...` usando `crossOrigin = "anonymous"` (a través de `FloorplanAssetUtils.ts`), evitando bloqueos de seguridad (*tainted canvas*) al generar capturas para informes PDF/DOCX.
- **Limpieza segura con conteo de referencias:** Si un proyecto cambia de plano o se elimina, `ProjectService` consulta en MySQL cuántos proyectos siguen apuntando a esa ruta (`countByFloorPlanUrl`). **Solo borra el archivo del disco si ningún otro proyecto (por ejemplo, una copia duplicada) lo está usando.** Si falla la transacción en MySQL al guardar, también revierte el archivo recién escrito para no dejar basura.
- **Migración idempotente (`npm run migrate:floorplans`):** El script `migrateFloorplansToDisk.ts` recorre los proyectos históricos en MySQL que todavía tenían planos Base64, los pasa a disco y reemplaza la columna por la ruta corta sin perder ninguna imagen.

### Modelos 3D (`.glb`) y Miniaturas en Disco (`uploads/models/` y `uploads/thumbnails/`)

- **Modelos 3D (`.glb`, hasta `250 MB`):** `GlbAssetStorageAdapter` los guarda como binarios puros en `backend-node/uploads/models/` validando la cabecera `glTF`, evitando el inflado +33% del Base64 y los límites de `max_allowed_packet` en MySQL. Express los sirve con caché de 7 días.
- **Miniaturas (`.webp`, `.png`, `.jpg`, hasta `2 MB`):** `ThumbnailStorageAdapter` las guarda en `backend-node/uploads/thumbnails/` validando sus *magic bytes*, permitiendo navegar catálogos sin descargar los modelos `.glb` completos. Express las sirve con caché de 30 días.

### Exportación e Importación `.json`

El usuario puede descargar su escena como archivo `.json` (`useProjectExportActions.ts`) para respaldos manuales o compartir plantillas. Si el proyecto activo usa un plano almacenado por URL en `/uploads/floorplans/...`, el exportador descarga esa imagen vía CORS y la incrusta automáticamente como DataURL dentro de la copia exportada (sin alterar el estado en memoria), logrando un archivo `.json` 100% autocontenido. Al importar un `.json`, se limpian el `id`, `version`, `savedProjectId` y `savedProjectVersion` previos para que nazca como un proyecto nuevo bajo la cuenta del usuario actual.

---

## 5. El papel exacto de las Cookies y el `localStorage`

- **Cookies (`ans_access_token` `HttpOnly`):** Son la **llave de identidad y seguridad**. Las emite `ans-core` al iniciar sesión y viajan automáticamente en cada petición con `credentials: "include"`. Al ser `HttpOnly`, JavaScript no puede leerlas ni robarlas (protección contra XSS).
- **`localStorage`:** Es el **borrador de trabajo rápido en el navegador**. Guarda automáticamente la escena cada `250 ms` (con *debounce*) mientras el ingeniero dibuja, evitando saturar MySQL en cada movimiento del mouse y protegiendo los cambios sin guardar ante cierres accidentales.

---

## 6. Preparación a futuro: etapa Multi-Tenant (venta a otras empresas)

Con los cambios aplicados, el backend ya cuenta con:
1. **Identidad inmutable (`core_user_id`)** resistente a cambios de correo.
2. **Base de datos ligera y rápida** (planos, `.glb` y miniaturas fuera de MySQL, listados solo con conteos).
3. **Concurrencia segura (`version` + `409 VERSION_CONFLICT`)** y **privacidad SaaS (`404` uniforme)**.
4. **Semilla Multi-Tenant (`projects.organization_id` indexada):** Lista para que, al activar empresas clientes en `ans-core`, cada proyecto quede agrupado por organización y las reglas de acceso/catálogos puedan aislarse por empresa completa además de por usuario.
5. **Adaptadores de almacenamiento desacoplados:** `FloorplanStorageAdapter`, `GlbAssetStorageAdapter` y `ThumbnailStorageAdapter` encapsulan la lectura y escritura en disco, facilitando migrar en el futuro a almacenamiento de objetos en la nube (como AWS S3 o Cloudflare R2) tocando únicamente esos adaptadores.
