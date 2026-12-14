"""Punto de entrada de la API.

Ejecutar en desarrollo:
    uvicorn app.main:app --reload
"""

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.errores import registrar_manejadores
from app.api.v1 import categorias, productos, ventas
from app.core.config import Settings, obtener_settings


def crear_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or obtener_settings()
    app = FastAPI(
        title=settings.app_nombre,
        version=settings.app_version,
        docs_url="/docs" if settings.mostrar_docs else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.mostrar_docs else None,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origenes,
        allow_methods=["GET", "POST", "PATCH"],
        allow_headers=["Content-Type"],
    )
    registrar_manejadores(app)

    v1 = APIRouter(prefix="/api/v1")
    v1.include_router(categorias.router)
    v1.include_router(productos.router)
    v1.include_router(ventas.router)
    app.include_router(v1)

    @app.get("/salud", tags=["Sistema"], summary="Estado del servicio")
    def salud() -> dict[str, str]:
        return {"estado": "ok"}

    return app


app = crear_app()
