"""Pruebas unitarias de Producto. Complementa las pruebas de caja blanca."""

from decimal import Decimal

import pytest

from app.domain.entidades import Producto
from app.domain.enums import EstadoStock
from app.domain.excepciones import DatoInvalidoError


def producto(stock=10, minimo=3, activo=True) -> Producto:
    return Producto("gol-001", "Chocolate", "cat-01", Decimal("2.50"), stock, minimo, activo)







# --- Valores frontera de la cantidad (stock 10, mínimo 3) ---------------
@pytest.mark.parametrize(
    ("cantidad", "esperado"),
    [
        (-1, EstadoStock.CANTIDAD_INVALIDA),
        (0, EstadoStock.CANTIDAD_INVALIDA),
        (1, EstadoStock.DISPONIBLE_OK),
        (6, EstadoStock.DISPONIBLE_OK),           # quedan 4 > 3
        (7, EstadoStock.DISPONIBLE_CON_ALERTA),   # quedan 3 = mínimo
        (10, EstadoStock.DISPONIBLE_CON_ALERTA),  # quedan 0
        (11, EstadoStock.STOCK_INSUFICIENTE),
    ],
)
def test_frontera_cantidad(cantidad, esperado):
    assert producto().validar_stock(cantidad) is esperado


def test_inactivo_se_evalua_antes_que_la_cantidad():
    assert producto(activo=False).validar_stock(0) is EstadoStock.PRODUCTO_INACTIVO


# --- Datos del producto (RN-05, RN-10) ----------------------------------
def test_normaliza_codigos_a_mayusculas():
    p = producto()
    assert (p.id_producto, p.id_categoria) == ("GOL-001", "CAT-01")


@pytest.mark.parametrize(
    "kwargs",
    [
        {"nombre": "   "},
        {"precio_unitario": Decimal("0")},
        {"precio_unitario": Decimal("-1")},
        {"precio_unitario": Decimal("1.234")},
        {"stock_actual": -1},
        {"stock_minimo": -1},
    ],
)
def test_rechaza_datos_invalidos(kwargs):
    datos = dict(id_producto="GOL-001", nombre="Chocolate", id_categoria="CAT-01",
                 precio_unitario=Decimal("2.50"), stock_actual=1, stock_minimo=0)
    datos.update(kwargs)
    with pytest.raises(DatoInvalidoError):
        Producto(**datos)


def test_reponer_y_actualizar_precio():
    p = producto(stock=5)
    p.reponer_stock(10)
    p.actualizar_precio(Decimal("3.75"))
    assert (p.stock_actual, p.precio_unitario) == (15, Decimal("3.75"))
    with pytest.raises(DatoInvalidoError):
        p.reponer_stock(0)
    with pytest.raises(DatoInvalidoError):
        p.actualizar_precio(Decimal("0"))


def test_descontar_stock_no_modifica_si_no_alcanza():
    p = producto(stock=3)
    assert p.descontar_stock(4) is False
    assert p.stock_actual == 3
    assert p.descontar_stock(3) is True
    assert p.stock_actual == 0
