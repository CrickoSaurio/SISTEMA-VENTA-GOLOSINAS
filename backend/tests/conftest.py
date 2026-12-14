"""Configuración compartida de las pruebas.

- tests/caja_blanca y parte de tests/complementarias no necesitan base de datos.
- tests/caja_negra y tests/rendimiento usan una base exclusiva
  (GOLOSINAS_TEST_DATABASE_URL), que se crea desde db/01_esquema.sql y se limpia
  antes de cada prueba. Si PostgreSQL no está disponible, esas pruebas se omiten.
- Al terminar, se escriben en reportes/ las matrices de resultados de la sección 6.
"""

import csv
import json
import os
import re
from datetime import datetime
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

from tests.apoyo import REGISTRO, datos_entorno

RAIZ = Path(__file__).resolve().parents[1]


def _desde_env(clave: str) -> str | None:
    """Lee una variable del archivo .env si no está definida en el entorno."""
    archivo = RAIZ / ".env"
    if clave in os.environ or not archivo.exists():
        return os.environ.get(clave)
    for linea in archivo.read_text(encoding="utf-8").splitlines():
        nombre, _, valor = linea.partition("=")
        if nombre.strip() == clave:
            return valor.strip().strip('"').strip("'")
    return None


URL_PRUEBAS = _desde_env("GOLOSINAS_TEST_DATABASE_URL") or os.environ.get(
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
    with engine.connect() as c:
        REGISTRO.entorno["PostgreSQL"] = c.exec_driver_sql("SHOW server_version").scalar()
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


@pytest.fixture
def caso():
    """Registro de resultados para las matrices de la sección 6."""
    return REGISTRO


# --- Reportes de la sección 6 -------------------------------------------
DIR_REPORTES = RAIZ / os.environ.get("GOLOSINAS_REPORTES", "reportes")


def _tabla_md(encabezados, filas) -> str:
    limpiar = lambda v: str(v).replace("|", "\\|").replace("\n", " ")
    lineas = ["| " + " | ".join(encabezados) + " |", "|" + "---|" * len(encabezados)]
    lineas += ["| " + " | ".join(limpiar(v) for v in f) + " |" for f in filas]
    return "\n".join(lineas)


def _csv(nombre, encabezados, filas) -> None:
    with open(DIR_REPORTES / nombre, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(encabezados)
        w.writerows(filas)


def pytest_terminal_summary(terminalreporter, exitstatus, config):
    filas = REGISTRO.filas
    if not filas:
        return
    DIR_REPORTES.mkdir(exist_ok=True)
    stats = terminalreporter.stats
    resumen = {k: len(stats.get(k, [])) for k in ("passed", "failed", "error", "skipped")}

    cn = [f for f in filas if f.id.startswith("CN")]
    cb = [f for f in filas if f.id.startswith("CB")]
    rd = [f for f in filas if f.id.startswith("RD")]

    enc_cn = ["ID", "Requisito", "Entrada / Precondición", "Resultado esperado", "Resultado obtenido", "Veredicto"]
    filas_cn = [[f.id, f.requisito, f.entrada, f.esperado, f.obtenido, f.veredicto] for f in cn]
    enc_cb = ["ID", "Requisito", "Camino", "Entrada", "Resultado esperado", "Resultado obtenido", "Veredicto"]
    filas_cb = [[f.id, f.requisito, f.extra.get("camino", ""), f.entrada, f.esperado, f.obtenido, f.veredicto] for f in cb]
    enc_rd = ["ID", "Requisito", "Operación", "Criterio", "Resultado obtenido", "Veredicto"]
    filas_rd = [[f.id, f.requisito, f.entrada, f.esperado, f.obtenido, f.veredicto] for f in rd]

    entorno = {**datos_entorno(), **REGISTRO.entorno}
    partes = [
        "# Resultados de pruebas: sección 6",
        f"Ejecución: {datetime.now():%Y-%m-%d %H:%M:%S}",
        "## Entorno de ejecución",
        _tabla_md(["Elemento", "Valor"], list(entorno.items())),
        "## Resumen de pytest",
        _tabla_md(["Pasaron", "Fallaron", "Errores", "Omitidas"],
                  [[resumen["passed"], resumen["failed"], resumen["error"], resumen["skipped"]]]),
        "## Verificaciones registradas",
        _tabla_md(["Tipo", "Total", "PASA", "FALLA"], [
            [nombre, len(g), sum(f.veredicto == "PASA" for f in g), sum(f.veredicto == "FALLA" for f in g)]
            for nombre, g in (("Caja negra (CN)", cn), ("Caja blanca (CB)", cb), ("Rendimiento (RD)", rd))
        ]),
    ]
    if cn:
        partes += ["## 6.2.3 Matriz de ejecución de caja negra", _tabla_md(enc_cn, filas_cn)]
        _csv("matriz_caja_negra.csv", enc_cn, filas_cn)
    if cb:
        partes += ["## 6.3 Caminos de caja blanca", _tabla_md(enc_cb, filas_cb)]
        _csv("matriz_caja_blanca.csv", enc_cb, filas_cb)
    if rd:
        partes += ["## 6.4 Rendimiento y carga", _tabla_md(enc_rd, filas_rd)]
        _csv("matriz_rendimiento.csv", enc_rd, filas_rd)
        with open(DIR_REPORTES / "tiempos_rendimiento.json", "w", encoding="utf-8") as f:
            json.dump({x.id: x.extra for x in rd}, f, ensure_ascii=False, indent=1)
    (DIR_REPORTES / "resultados_seccion6.md").write_text("\n\n".join(partes) + "\n", encoding="utf-8")
    terminalreporter.write_sep("-", f"Matrices de la sección 6 escritas en {DIR_REPORTES}")
