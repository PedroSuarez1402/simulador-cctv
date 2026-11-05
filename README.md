# Simulador CCTV — Diseño Óptico 2D/3D, Zonas DORI y Reportes Profesionales

Aplicación de ingeniería de videovigilancia desarrollada bajo arquitectura de **Microservicios** por capas y patrones de diseño de software (**Refactoring.guru**).

---

## 🏛️ Arquitectura de Microservicios

1. **Frontend (`frontend/` — Puerto `3000`)**:
   - **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS**.
   - Lienzo interactivo 2D con carga de planos (PDF o imágenes), calibración de escala métrica, arrastrar y soltar (Drag & Drop), dibujo de muros y divisiones de vidrio, cálculo de zonas **DORI (IEC/EN 62676-4)** y oclusión de sombras en tiempo real.
   - Motor **Three.js + `GLTFLoader`** con modelos 3D (`.glb`), vista de perspectiva real **POV 3D** por cámara con altura, inclinación (*tilt*) y simulación de resolución según megapíxeles.

2. **Backend Gateway & Persistencia (`backend-node/` — Puerto `4000`)**:
   - **Node.js + Express + TypeScript + Prisma ORM 6 + MySQL**.
   - **Base de Datos Relacional (`simulador-cctv`)**: Persistencia 100% normalizada (Enfoque B sin tipos JSON) en MySQL con integridad referencial (`ON DELETE CASCADE`), migraciones automáticas y seeders de catálogo.
   - Preparado para autenticación corporativa con **Google OAuth 2.0** / Workspace ANS (`usuarios`).

3. **Motor Óptico y de Exportación (`backend-python/` — Puerto `8001`)**:
   - **Python 3.12 + FastAPI + ReportLab + python-docx + pypdfium2 + Pillow**.
   - Microservicio para cálculos analíticos de óptica rectilínea, raycasting 2D (*Strategy*), rasterización de planos PDF y generación de informes ejecutivos en **PDF** y **Word (`.docx`)** (*Builder*).

---

## ⚙️ Requisitos Previos

- **Node.js** >= 20.x
- **Python** >= 3.10 (recomendado 3.12)
- **MySQL / MariaDB** (ej. mediante Laragon o servicio local en el puerto 3306)

---

## 🚀 Puesta en Marcha (Paso a Paso para Desarrolladores)

### 1. Variables de Entorno
Copia los archivos de ejemplo en cada servicio:

```bash
# Backend Node.js
cp backend-node/.env.example backend-node/.env

# Frontend Next.js
cp frontend/.env.example frontend/.env.local
```

En `backend-node/.env`, asegúrate de configurar tu cadena de conexión a MySQL:
```env
DATABASE_URL="mysql://usuario:password@127.0.0.1:3306/simulador-cctv"
PORT=4000
PYTHON_ENGINE_URL="http://127.0.0.1:8001/api/v1"
```

### 2. Base de Datos: Migraciones y Seeders (Prisma ORM)
Desde la raíz del proyecto o dentro de `backend-node/`:

```bash
cd backend-node

# 1. Instalar dependencias si es la primera vez
npm install

# 2. Ejecutar las migraciones (crea la base de datos y todas las tablas)
npm run db:deploy

# 3. Poblar el catálogo base de cámaras CCTV
npm run db:seed
```

*(Opcional: ejecuta `npm run db:studio` para abrir el panel visual web de Prisma y explorar las tablas de MySQL en el navegador).*

### 3. Ejecución de los Microservicios (Windows PowerShell)

Desde la raíz del proyecto:
```powershell
.\start-all.ps1
```

O inicia cada servicio por separado:
* **Python:** `cd backend-python && uvicorn app.main:app --host 127.0.0.1 --port 8001`
* **Node.js:** `cd backend-node && npm run dev`
* **Next.js:** `cd frontend && npm run dev`

Luego abre tu navegador en **`http://localhost:3000`**.
