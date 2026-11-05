"""
Simulador CCTV — Python FastAPI Microservice Entry Point (Port 8001).
Provides optical IEC 62676-4 DORI computation, 2D raycast blind-spot geometry,
PDF floorplan rasterization, and PDF / Word (.docx) engineering report generation.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.presentation.routes import router

app = FastAPI(
    title="Simulador CCTV — Optical & Report Engine",
    version="1.0.0",
    description="Clean-room optical simulation, 2D blind-spot raycaster, and PDF/DOCX report builder.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8001, reload=False)
