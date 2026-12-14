"""Rendimiento y carga (REQ-NF01, REQ-NF02). RD-01 a RD-06.

Cada operación se repite REPETICIONES veces con un catálogo de 500 productos.
Antes de medir se hace una llamada de calentamiento que no se cuenta (abre
la conexión a la base). El tiempo se mide con time.perf_counter() alrededor de
la llamada a la API, que se ejecuta en el mismo proceso (sin red).
"""

import os
import random
import time
from datetime import datetime
from decimal import Decimal

import pytest
from sqlalchemy import text

from app.domain.entidades import Producto, Venta
from tests.apoyo import API, agregar, cargar_productos_sql, crear_categoria, http, nueva_venta

pytestmark = [pytest.mark.integracion, pytest.mark.rendimiento]

REPETICIONES = int(os.environ.get("GOLOSINAS_REPETICIONES", "30"))
CODIGOS = [f"P-{i:03d}" for i in range(1, 501)]


def medir(funcion) -> tuple[float, object]:
    inicio = time.perf_counter()
    resultado = funcion()
    return (time.perf_counter() - inicio) * 1000, resultado


@pytest.fixture
def catalogo_500(cliente, sesiones):
    crear_categoria(cliente)
    cargar_productos_sql(sesiones, 500)
    return cliente


def test_rd01_cargar_500_productos_sin_perdida(cliente, caso):
    crear_categoria(cliente)
    enviados, tiempos = {}, []
    for i in range(1, 501):
        datos = {"idProducto": f"GOL-{i:03d}", "nombre": f"Golosina número {i}", "idCategoria": "CAT-01",
                 "precioUnitario": f"{i % 97 + 0.5:.2f}", "stockActual": i, "stockMinimo": i % 10}
        ms, r = medir(lambda: cliente.post(f"{API}/productos", json=datos))
        assert r.status_code == 201, r.text
        tiempos.append(ms)
        enviados[datos["idProducto"]] = datos

    recuperados = []
    for pagina in range(1, 6):
        recuperados += cliente.get(f"{API}/productos", params={"pagina": pagina, "tamano": 100}).json()["items"]
    iguales = sum(
        1 for p in recuperados
        if (e := enviados.get(p["idProducto"])) and p["nombre"] == e["nombre"]
        and Decimal(str(p["precioUnitario"])) == Decimal(e["precioUnitario"])
        and p["stockActual"] == e["stockActual"] and p["stockMinimo"] == e["stockMinimo"]
    )
    capacidad = cliente.get(f"{API}/productos/capacidad").json()
    caso.verificar(
        "RD-01", "REQ-NF01", "Registrar 500 productos por la API y recuperarlos en 5 páginas de 100",
        "500 registrados; 500 recuperados idénticos; capacidad 500/500",
        f"{len(enviados)} registrados; {iguales} recuperados idénticos; "
        f"capacidad {capacidad['total']}/{capacidad['maximo']}",
    )
    caso.rendimiento("RD-01 (carga)", "REQ-NF01, REQ-NF02", "Registro de cada uno de los 500 productos", tiempos)


def test_rd02_registro_con_499_cargados(cliente, sesiones, caso):
    crear_categoria(cliente)
    cargar_productos_sql(sesiones, 499)
    datos = {"idProducto": "GOL-RD02", "nombre": "Producto de medición", "idCategoria": "CAT-01",
             "precioUnitario": "1.50", "stockActual": 10, "stockMinimo": 2}

    def borrar():
        with sesiones() as s:
            s.execute(text("DELETE FROM golosinas.producto WHERE id_producto = 'GOL-RD02'"))
            s.commit()

    assert cliente.post(f"{API}/productos", json=datos).status_code == 201  # calentamiento
    borrar()
    tiempos = []
    for _ in range(REPETICIONES):
        ms, r = medir(lambda: cliente.post(f"{API}/productos", json=datos))
        assert r.status_code == 201, r.text
        tiempos.append(ms)
        borrar()
    caso.rendimiento("RD-02", "REQ-NF02", "Registrar el producto 500 con 499 cargados", tiempos)


def test_rd03_busquedas_con_500_productos(catalogo_500, caso):
    azar = random.Random(2026)
    catalogo_500.get(f"{API}/productos/P-001")  # calentamiento
    tiempos = []
    for _ in range(REPETICIONES):
        codigo = azar.choice(CODIGOS)
        ms, r = medir(lambda: catalogo_500.get(f"{API}/productos/{codigo}"))
        assert r.status_code == 200, r.text
        tiempos.append(ms)
    caso.rendimiento("RD-03 (código)", "REQ-NF02", "Buscar por código exacto entre 500 productos", tiempos)

    tiempos = []
    for _ in range(REPETICIONES):
        criterio = f"producto {azar.randint(1, 4)}"
        ms, r = medir(lambda: catalogo_500.get(f"{API}/productos", params={"criterio": criterio, "tamano": 100}))
        assert r.status_code == 200 and r.json()["total"] >= 100, r.text
        tiempos.append(ms)
    caso.rendimiento("RD-03 (nombre)", "REQ-NF02",
                     "Buscar por coincidencia parcial del nombre entre 500 productos (más de 100 resultados)", tiempos)


def test_rd04_validacion_de_stock(catalogo_500, caso):
    azar = random.Random(4)
    agregar(catalogo_500, nueva_venta(catalogo_500), "P-001", 1)  # calentamiento
    tiempos = []
    for _ in range(REPETICIONES):
        id_venta = nueva_venta(catalogo_500)
        codigo = azar.choice(CODIGOS)
        ms, r = medir(lambda: agregar(catalogo_500, id_venta, codigo, 1))
        assert r.status_code == 200, http(r)
        tiempos.append(ms)
    caso.rendimiento("RD-04", "REQ-NF02", "Agregar un producto a la venta (incluye validarStock)", tiempos)


def test_rd05_calculo_del_total_de_50_lineas(caso):
    venta = Venta("VEN-000001", datetime(2026, 12, 14, 10, 0))
    for i in range(1, 51):
        producto = Producto(f"P-{i:03d}", f"Producto {i}", "CAT-01", Decimal(f"{i}.75"), 1000, 0)
        venta.agregar_detalle(producto, i % 5 + 1)
    venta.calcular_total_venta()  # calentamiento
    tiempos = [medir(venta.calcular_total_venta)[0] for _ in range(REPETICIONES)]
    caso.rendimiento("RD-05", "REQ-NF02", "calcularTotalVenta() de una venta de 50 líneas", tiempos)


def test_rd06_confirmacion_de_50_lineas(catalogo_500, caso):
    def venta_de_50_lineas(inicio: int) -> str:
        id_venta = nueva_venta(catalogo_500)
        for codigo in CODIGOS[inicio:inicio + 50]:
            assert agregar(catalogo_500, id_venta, codigo, 2).status_code == 200
        return id_venta

    catalogo_500.post(f"{API}/ventas/{venta_de_50_lineas(0)}/confirmar")  # calentamiento
    tiempos = []
    for n in range(REPETICIONES):
        id_venta = venta_de_50_lineas((n * 50) % 450)
        ms, r = medir(lambda: catalogo_500.post(f"{API}/ventas/{id_venta}/confirmar"))
        assert r.status_code == 200 and r.json()["estado"] == "COMPLETADA", http(r)
        tiempos.append(ms)
    caso.rendimiento("RD-06", "REQ-NF02", "Confirmar una venta de 50 líneas (revalida y descuenta stock)", tiempos)
