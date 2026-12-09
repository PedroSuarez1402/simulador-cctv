# Persistencia de Proyectos, Aislamiento de Usuarios y Uso de Almacenamiento

Este documento explica, en un lenguaje claro y práctico, cómo funciona el guardado de proyectos en el **Simulador CCTV**, por qué se tomaron ciertas decisiones en la base de datos y en el manejo de archivos, qué papel cumplen las cookies y el `localStorage`, y cómo garantizamos que los proyectos de un usuario **nunca se crucen** con los de otro.

Esta arquitectura se diseñó pensando no solo en el uso interno actual, sino en dejar las bases listas para que a futuro la plataforma pueda escalar y **comercializarse como servicio (SaaS) a otras empresas**.

---

## 1. La idea general: ¿cómo se reparte la información?

En lugar de guardar todo en un solo lugar (lo cual haría la aplicación lenta o insegura), dividimos la información según su propósito:

| Dónde se guarda | Qué se guarda ahí | Para qué sirve |
| :--- | :--- | :--- |
| **Cookies del navegador** (`ans_access_token`) | El pase de identidad (token SSO firmado). | Demostrarle al servidor **quién eres** en cada petición sin que tengas que iniciar sesión a cada rato. |
| **`localStorage` del navegador** | El borrador automático de tu escena actual (cámaras, muros, plano, cambios sin guardar). | Evitar que pierdas tu trabajo si se recarga la página o se cierra el navegador antes de guardar en el servidor. |
| **Base de Datos (MySQL + Prisma)** | Usuarios, proyectos oficiales, cámaras, muros, objetos colocados y catálogos. | Persistencia permanente, consultas rápidas, integridad de datos y separación estricta por dueño. |
| **Archivos en disco del servidor** (`uploads/`) | Modelos 3D pesados (`.glb`) y sus miniaturas (`.webp`, `.png`, `.jpg`). | Evitar saturar la base de datos con archivos binarios gigantes y permitir que el navegador los cargue con caché rápida. |
| **Archivo `.json` descargable** | Copia portátil completa de un proyecto. | Permitir respaldos manuales o compartir un diseño puntual fuera de la plataforma. |

---

## 2. Decisiones en la Base de Datos (MySQL + Prisma)

El esquema de base de datos está definido en `backend-node/prisma/schema.prisma` y gestionado por `PrismaProjectRepository.ts`.

### ¿Por qué guardamos los proyectos en tablas separadas y no en un solo bloque de texto (JSON)?

Un proyecto CCTV tiene un plano, decenas de cámaras, muros, obstáculos y objetos 3D. Hubiera sido muy fácil crear una sola tabla `projects` con una columna gigante de texto JSON adentro. Sin embargo, elegimos un **modelo relacional normalizado** con 4 tablas conectadas:

1. **`projects`**: La ficha principal del proyecto (nombre, autor, organización, notas, plano arquitectónico, escala en `px/m`, desplazamiento 3D y el `user_id` del dueño).
2. **`project_cameras`**: Cada cámara colocada en ese proyecto (posición, altura, lente, megapíxeles, configuración LPR, etc.).
3. **`project_walls`**: Cada muro o tabique de vidrio dibujado en el plano.
4. **`project_scene_objects`**: Cada objeto 3D (personas, vehículos, mobiliario) ubicado en la escena.

**¿Por qué se tomó esta decisión?**
- **Listados ultrarrápidos:** Cuando abres la ventana de *"Proyectos Guardados"*, el sistema no necesita descargar los planos ni todas las coordenadas de cada proyecto. Solo consulta `projects` y le pide a MySQL que cuente cuántas cámaras, muros y objetos tiene cada uno (`_count`). Eso hace que la lista cargue en milisegundos.
- **Limpieza automática (`onDelete: Cascade`):** Si eliminas un proyecto, MySQL borra automáticamente todas sus cámaras, muros y objetos asociados. No queda basura huérfana.
- **Guardado seguro ("todo o nada"):** Al guardar o actualizar un proyecto, `PrismaProjectRepository.upsert()` envuelve toda la operación en una **transacción** (`prisma.$transaction`). Si algo falla a mitad del guardado (por ejemplo, se corta la conexión después de guardar los muros pero antes de guardar las cámaras), la base de datos revierte todo para que el proyecto nunca quede corrupto a medias. Además, incluye reintentos automáticos si hay choques momentáneos de concurrencia (`P2034`).

### El truco de los IDs compuestos para evitar choques entre proyectos

En el navegador, cuando creas cámaras o muros, es normal que se generen identificadores simples o parecidos (por ejemplo, `cam-01` o `wall-1`). Si dos usuarios o dos proyectos distintos usaran el mismo ID interno, MySQL rechazaría el guardado por llave primaria duplicada.

Para resolverlo sin complicar el frontend:
- Al **guardar en MySQL**, el repositorio antepone el ID del proyecto al ID de cada elemento (`${projectId}:${entityId}`, función `toScopedChildId`). Así, `cam-01` del proyecto A se guarda como `proj-aaa:cam-01`, y `cam-01` del proyecto B como `proj-bbb:cam-01`.
- Al **leer desde MySQL**, el repositorio quita ese prefijo (`fromScopedChildId`), devolviendo al frontend el ID limpio original (`cam-01`).

### Usuarios espejo (*JIT Shadow Sync*)

La autenticación corporativa centralizada vive en el servicio `ans-core`, pero los proyectos viven en la base local del simulador (`ans_cctv`). Para que las llaves foráneas (`projects.user_id -> usuarios.id`) nunca fallen:
- Cada vez que un usuario entra con su sesión válida, `ShadowUserSyncService` verifica (con una caché en memoria de 5 minutos para no sobrecargar la base) que exista su registro espejo en la tabla `usuarios`, vinculándolo por su `email` y manteniendo siempre su mismo `id` numérico (`BigInt`).

---

## 3. ¿Cómo evitamos que los proyectos se crucen entre usuarios?

El aislamiento ocurre en **dos capas**: una en el servidor (la barrera de seguridad real) y otra en el navegador (la barrera de experiencia de usuario).

### Capa 1: Seguridad real en el Backend (el servidor nunca confía en el navegador)

Un error común en aplicaciones web es enviar el `userId` desde el frontend en el cuerpo de la petición. Cualquier persona con conocimientos técnicos podría modificar ese número en su navegador y ver proyectos ajenos. **Nosotros no hacemos eso.**

1. **Identificación criptográfica (`authMiddleware.ts`):**
   Todas las rutas de proyectos (`GET`, `POST`, `PUT`, `DELETE` en `/api/projects`) pasan primero por `requireAuth`. Este middleware lee la cookie `ans_access_token`, valida su firma criptográfica RS256 contra `ans-core`, y determina en el propio servidor quién es el usuario (`req.user.id`).
2. **Listado filtrado (`listProjectsForUser`):**
   Cuando pides tus proyectos, `ProjectController` pasa `req.user.id` y el repositorio ejecuta `where: { userId }`. Es físicamente imposible que la consulta devuelva proyectos de otra persona.
3. **Verificación de propiedad en lectura, edición y borrado:**
   Antes de abrir (`getProjectForUser`), sobrescribir (`saveProjectForUser`) o eliminar (`deleteProjectForUser`) un proyecto por su ID, `CctvSimulationFacade` consulta primero quién es el dueño real en MySQL (`findOwnerById`).
   - Si el proyecto no existe → responde **404 (No encontrado)**.
   - Si el `userId` del proyecto es nulo o **no coincide** con el `req.user.id` del usuario autenticado → responde inmediatamente **403 (Acceso denegado)**.

### Capa 2: Aislamiento en el Navegador (`localStorage` por usuario)

Si dos ingenieros distintos usan el mismo computador o navegador (cerrando sesión uno y entrando el otro), sus borradores locales tampoco deben mezclarse.

En `useProjectStorage.ts`, todas las claves guardadas en `localStorage` llevan el prefijo único del usuario (`cctv_u${userId}_...`):
- `cctv_u<id>_active_project_state_v3` (escena en curso)
- `cctv_u<id>_active_pov_camera_id_v3` (cámara 3D seleccionada)
- `cctv_u<id>_project_has_started_v3` (si ya inició el espacio de trabajo)
- `cctv_u<id>_project_has_unsaved_changes_v3` (si tiene cambios pendientes)
- `cctv_u<id>_saved_project_id_v3` (ID del proyecto en MySQL que está editando)

De esta forma, cuando cambia el `userId` activo, `useWorkspacePersistence.ts` carga únicamente el espacio de trabajo correspondiente a ese usuario.

---

## 4. ¿Por qué unas cosas se guardan en Base de Datos y otras en Archivos?

### Modelos 3D (`.glb`) y Miniaturas en Disco (`backend-node/uploads/`)

En el simulador se pueden subir objetos 3D personalizados (`.glb`) que llegan a pesar hasta **250 MB**.
Si intentáramos meter esos archivos dentro de MySQL (convertidos a texto Base64):
- El tamaño aumentaría un **33% extra** por la codificación Base64.
- Se saturaría la memoria del servidor y se alcanzarían los límites de paquete de MySQL (`max_allowed_packet`).
- Cada vez que alguien abriera el catálogo, el navegador tendría que descargar cientos de megabytes solo para mostrar la lista de objetos.

**La solución implementada:**
- **Archivos binarios puros en disco:** `GlbAssetStorageAdapter` guarda los `.glb` directamente en `backend-node/uploads/models/` (validando previamente que los primeros 4 bytes correspondan a la cabecera binaria real `glTF`).
- **Miniaturas ligeras en disco:** `ThumbnailStorageAdapter` guarda capturas estáticas (`.webp`, `.png`, `.jpg`, máximo 2 MB, validando sus *magic bytes*) en `backend-node/uploads/thumbnails/`.
- **Entrega rápida con caché:** Express sirve ambas carpetas como archivos estáticos (`/uploads/models` con caché de 7 días y `/uploads/thumbnails` con caché de 30 días).
- **En MySQL solo vive la dirección:** Las tablas `scene_object_catalog` y `project_scene_objects` guardan únicamente la ruta/URL (`glbUrl` y `thumbnailUrl`), manteniendo la base de datos ligera y rápida.

### Planos Arquitectónicos y Exportación JSON

- **Planos 2D (`floorPlanDataUrl`):** Se almacenan dentro de la columna `floor_plan_data_url` (`LongText`) de la tabla `projects` (con un límite de transferencia HTTP de `60 MB` configurado en Express). Se decidió mantener el plano dentro del registro del proyecto para que el proyecto sea autocontenido en la base de datos y fácil de respaldar o migrar sin perder la imagen base.
- **Exportación/Importación `.json`:** El usuario puede descargar su escena como archivo `.json` (`handleExportJson`) para guardarla en su PC o enviarla a un colega. Al importar un `.json` (`loadProjectFromJsonFile`), el sistema limpia el `savedProjectId` (`null`) para que, si el receptor decide guardarlo en la nube, se cree como un proyecto nuevo e independiente bajo su propio usuario, sin intentar sobrescribir el proyecto original de quien lo exportó.

---

## 5. El papel exacto de las Cookies y el `localStorage`

Es muy común confundir ambos mecanismos, pero en esta aplicación tienen roles totalmente distintos:

### Cookies (`ans_access_token`) → Seguridad e Identidad
- **Qué son aquí:** Una cookie `HttpOnly` emitida por el portal SSO (`ans-core`).
- **Por qué `HttpOnly`:** Significa que **el código JavaScript del navegador no puede leerla ni manipularla**. Esto protege la sesión contra robos mediante scripts maliciosos (ataques XSS).
- **Cómo actúan:** El navegador la envía automáticamente en segundo plano en cada llamada al servidor gracias a `credentials: "include"` (configurado en `AuthClient.ts` y `CctvApiFacade.ts`). Si la cookie falta, expiró o fue alterada, el backend rechaza la operación con error `401`.

### `localStorage` → Comodidad y Resiliencia (Borrador Local)
- **Qué es aquí:** Un almacenamiento rápido dentro del navegador del usuario.
- **Por qué se usa si ya existe MySQL:** Trabajar en un plano 2D/3D implica decenas de movimientos por minuto (mover una cámara, ajustar un muro, cambiar un ángulo). Enviar una petición a MySQL en cada milímetro que mueves el mouse saturaría el servidor.
- **Cómo actúa:** Mientras trabajas, `useProjectStorage.ts` guarda silenciosamente tu escena en `localStorage` cada **250 milisegundos** (usando *debounce* para no frenar el navegador). Si cierras la pestaña sin querer o se va la luz, al volver verás tu borrador intacto exactamente donde lo dejaste, y el botón de guardado te recordará si tienes cambios pendientes por subir a MySQL (`hasUnsavedChanges`).

---

## 6. Preparación a futuro: venta a otras empresas (Multi-Tenant)

Gracias a las decisiones anteriores, la aplicación ya resuelve el aislamiento estricto **por usuario** y separa correctamente los datos pesados (archivos en disco) de los datos transaccionales (MySQL).

Cuando se decida dar el paso comercial de **vender el sistema a múltiples empresas externas** bajo una misma instalación en la nube (arquitectura *Multi-Tenant*), el camino natural sobre esta base será:

1. **Agregar una entidad `Company` / `Tenant` (`organizationId`):** Asociar cada `Usuario` y cada `Project` a un `tenant_id` (empresa cliente).
2. **Filtro obligatorio por empresa en el Backend:** Así como hoy `CctvSimulationFacade` valida `owner.userId === userId`, se añadirá la validación `owner.tenantId === req.user.tenantId` (permitiendo además que un administrador de una empresa vea o colabore en proyectos de su propia empresa, pero **jamás** en los de otra empresa).
3. **Catálogos aislados o compartidos:** Decidir si el catálogo de cámaras y modelos 3D (`camera_catalog`, `scene_object_catalog`) tendrá una base global compartida para todos los clientes más ítems privados por `tenant_id`.
4. **Almacenamiento en la nube (S3 / Object Storage):** Para los archivos `.glb` y miniaturas en `uploads/`, los adaptadores (`GlbAssetStorageAdapter` y `ThumbnailStorageAdapter`) ya están aislados tras el patrón *Adapter*, por lo que cambiar el guardado en disco local por un bucket en la nube (como AWS S3 o Cloudflare R2 con carpetas por empresa) requerirá modificar únicamente esos adaptadores sin tocar el resto de la aplicación.
