"""Configuración compartida de las pruebas.

Las pruebas unitarias (tests/unit) no necesitan base de datos.
Las de integración (tests/integration) crean una base exclusiva
GOLOSINAS_TEST_DATABASE_URL, cargan db/01_esquema.sql y la limpian antes
de cada prueba. Si PostgreSQL no está disponible, se omiten.
"""

import os
import re
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

RAIZ = Path(__file__).resolve().parents[1]
URL_PRUEBAS = os.environ.get(
    "GOLOSINAS_TEST_DATABASE_URL",
    "postgresql+psycopg://postgres:postgres@localhost:5432/golosinas_test",
)


def _dsn(url: str, base: str | None = None) -> str:
    u = make_url(url)
    if base:
        u = u.set(database=base)
    return u.set(drivername="postgresql").render_as_string(hide_password=False)


@pytest.fixture(scope="session")
def engine_pruebas():
    nombre_bd = make_url(URL_PRUEBAS).database
    if not re.fullmatch(r"[a-z_][a-z0-9_]*_test", nombre_bd or ""):
        pytest.exit("GOLOSINAS_TEST_DATABASE_URL debe apuntar a una base cuyo nombre termine en _test")
    try:
        with psycopg.connect(_dsn(URL_PRUEBAS, "postgres"), autocommit=True, connect_timeout=3) as admin:
            admin.execute(f'DROP DATABASE IF EXISTS "{nombre_bd}" WITH (FORCE)')
            admin.execute(f'CREATE DATABASE "{nombre_bd}" ENCODING \'UTF8\' TEMPLATE template0')
    except psycopg.OperationalError as e:
        pytest.skip(f"PostgreSQL no disponible para pruebas de integración: {e}")

    esquema = (RAIZ / "db" / "01_esquema.sql").read_text(encoding="utf-8")
    with psycopg.connect(_dsn(URL_PRUEBAS), autocommit=True) as conexion:
        conexion.execute(esquema)

    engine = create_engine(
        URL_PRUEBAS,
        connect_args={"options": "-c search_path=golosinas -c statement_timeout=2000"},
    )
    yield engine
    engine.dispose()


@pytest.fixture
def sesiones(engine_pruebas) -> sessionmaker[Session]:
    with engine_pruebas.begin() as c:
        c.exec_driver_sql(
            "TRUNCATE golosinas.detalle_venta, golosinas.venta, golosinas.producto, "
            "golosinas.categoria RESTART IDENTITY CASCADE; "
            "ALTER SEQUENCE golosinas.seq_venta RESTART WITH 1;"
        )
    return sessionmaker(bind=engine_pruebas, autoflush=False, expire_on_commit=False)


@pytest.fixture
def cliente(sesiones) -> Iterator[TestClient]:
    from app.db.session import obtener_sesion
    from app.main import crear_app

    app = crear_app()

    def _sesion_pruebas():
        s = sesiones()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[obtener_sesion] = _sesion_pruebas
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c
