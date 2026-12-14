"""Conexión a PostgreSQL con SQLAlchemy 2.0 (driver psycopg 3).

Todas las consultas pasan por el ORM o por expresiones de SQLAlchemy con
parámetros enlazados; nunca se arma SQL concatenando texto del usuario.
"""

from collections.abc import Iterator

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, obtener_settings
from app.db.modelos import ESQUEMA


def crear_engine(settings: Settings) -> Engine:
    return create_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        connect_args={
            # search_path fijo y tiempo máximo por consulta (REQ-NF02)
            "options": (
                f"-c search_path={ESQUEMA} "
                f"-c statement_timeout={settings.db_timeout_consulta_ms}"
            ),
        },
    )


_engine: Engine | None = None
_SessionLocal: sessionmaker[Session] | None = None


def obtener_sessionmaker() -> sessionmaker[Session]:
    global _engine, _SessionLocal
    if _SessionLocal is None:
        _engine = crear_engine(obtener_settings())
        _SessionLocal = sessionmaker(bind=_engine, autoflush=False, expire_on_commit=False)
    return _SessionLocal


def obtener_sesion() -> Iterator[Session]:
    """Dependencia de FastAPI: una sesión por petición, siempre cerrada al final."""
    sesion = obtener_sessionmaker()()
    try:
        yield sesion
    finally:
        sesion.close()
