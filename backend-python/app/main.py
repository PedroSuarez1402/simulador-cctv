"""
Punto de Entrada del Microservicio Python FastAPI de Simulador CCTV (Puerto 8001).
Proporciona cálculo óptico DORI según IEC 62676-4, geometría de puntos ciegos por raycast 2D,
rasterización de planos PDF y generación de informes técnicos en PDF y Word (.docx).
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core import register_exception_handlers, settings
from app.presentation.routes import router
from app.presentation.routes.simulation_routes import router as simulation_router

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=settings.APP_DESCRIPTION,
    debug=settings.DEBUG,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

app.include_router(router)
app.include_router(simulation_router, prefix="/api", tags=["cctv-optics-compat"])


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=False)
