"""Caja negra: búsqueda de productos (REQ-F02). CN-08 a CN-10."""

import pytest

from tests.apoyo import API, crear_categoria, crear_producto, http

pytestmark = pytest.mark.integracion


@pytest.fixture
def catalogo(cliente):
    crear_categoria(cliente, "CAT-01", "Chocolates")
    crear_categoria(cliente, "CAT-02", "Gomitas")
    crear_producto(cliente, "GOL-001", nombre="Chocolate Breick")
    crear_producto(cliente, "GOL-002", nombre="Bombón de maní")
    crear_producto(cliente, "GOL-003", nombre="Gomitas de chocolate", categoria="CAT-02")
    crear_producto(cliente, "GOL-004", nombre="Ositos frutales", categoria="CAT-02")
    cliente.patch(f"{API}/productos/GOL-002/estado", json={"activo": False})
    return cliente


def _codigos(r) -> str:
    return ", ".join(p["idProducto"] for p in r.json()["items"]) or "ninguno"


def test_cn08_busqueda_por_codigo(catalogo, caso):
    for codigo in ("GOL-004", "gol-004"):
        r = catalogo.get(f"{API}/productos/{codigo}")
        caso.verificar("CN-08", "REQ-F02", f"Buscar el código {codigo}",
                       "HTTP 200; GOL-004 Ositos frutales", f"{http(r)}; {r.json().get('idProducto')} {r.json().get('nombre')}")
    r = catalogo.get(f"{API}/productos/GOL-999")
    caso.verificar("CN-08", "REQ-F02", "Buscar el código GOL-999 (no existe)", "HTTP 404 PRODUCTO_NO_ENCONTRADO", http(r))


@pytest.mark.parametrize(("criterio", "esperado", "motivo"), [
    ("choco", "GOL-001, GOL-002, GOL-003", "por nombre o por la categoría Chocolates; GOL-002 está inactivo"),
    ("BOMB", "GOL-002", "en mayúsculas; el producto inactivo también aparece"),
    ("gomitas", "GOL-003, GOL-004", "GOL-003 coincide por nombre y por categoría y aparece una sola vez"),
])
def test_cn09_busqueda_parcial(catalogo, caso, criterio, esperado, motivo):
    r = catalogo.get(f"{API}/productos", params={"criterio": criterio})
    caso.verificar("CN-09", "REQ-F02", f"Criterio «{criterio}» ({motivo})",
                   f"HTTP 200; {esperado}", f"{http(r)}; {_codigos(r)}")


@pytest.mark.parametrize(("criterio", "esperado"), [
    ("", "HTTP 422 DATO_INVALIDO"),
    ("   ", "HTTP 422 DATO_INVALIDO"),
    ("caramelo", "HTTP 200; ninguno"),
    ("%", "HTTP 200; ninguno"),
])
def test_cn10_criterio_vacio_y_sin_coincidencias(catalogo, caso, criterio, esperado):
    r = catalogo.get(f"{API}/productos", params={"criterio": criterio})
    obtenido = http(r) + (f"; {_codigos(r)}" if r.status_code == 200 else "")
    caso.verificar("CN-10", "REQ-F02", f"Criterio «{criterio}»", esperado, obtenido)
