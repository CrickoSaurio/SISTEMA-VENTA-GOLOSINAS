"""Validación estricta de los datos de entrada."""

from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.schemas.categoria import CategoriaCrear
from app.schemas.producto import EstadoProductoActualizar, ProductoCrear
from app.schemas.venta import DetalleCrear

VALIDO = {
    "idProducto": "gol-001",
    "nombre": "  Chocolate  ",
    "idCategoria": "cat-01",
    "precioUnitario": 2.5,
    "stockActual": 10,
    "stockMinimo": 2,
}


def test_producto_valido_normaliza():
    p = ProductoCrear.model_validate(VALIDO)
    assert (p.id_producto, p.id_categoria, p.nombre, p.precio_unitario) == (
        "GOL-001", "CAT-01", "Chocolate", Decimal("2.5"))


@pytest.mark.parametrize(
    ("campo", "valor"),
    [
        ("precioUnitario", 0),
        ("precioUnitario", -1),
        ("precioUnitario", 1.234),
        ("precioUnitario", True),
        ("precioUnitario", "abc"),
        ("precioUnitario", "1e3"),
        ("precioUnitario", "NaN"),
        ("stockActual", -1),
        ("stockActual", 1.5),
        ("stockActual", "10"),
        ("stockMinimo", True),
        ("nombre", "   "),
        ("nombre", "a" * 101),
        ("nombre", "Choco\x00late"),
        ("idProducto", "GOL 001"),
        ("idProducto", "GOL-001'; DROP TABLE producto;--"),
        ("idProducto", "--"),
        ("idCategoria", ""),
    ],
)
def test_producto_rechaza(campo, valor):
    with pytest.raises(ValidationError):
        ProductoCrear.model_validate({**VALIDO, campo: valor})


def test_producto_rechaza_campos_extra_y_snake_case():
    with pytest.raises(ValidationError):
        ProductoCrear.model_validate({**VALIDO, "activo": False})
    with pytest.raises(ValidationError):
        ProductoCrear.model_validate({**{k: v for k, v in VALIDO.items() if k != "idProducto"}, "id_producto": "GOL-1"})


def test_precio_como_texto_numerico_se_acepta():
    assert ProductoCrear.model_validate({**VALIDO, "precioUnitario": "12.50"}).precio_unitario == Decimal("12.50")


def test_categoria_defaults_y_bool_estricto():
    c = CategoriaCrear.model_validate({"idCategoria": "cat-09", "nombre": "Turrones"})
    assert (c.id_categoria, c.requiere_refrigeracion, c.descripcion) == ("CAT-09", False, None)
    with pytest.raises(ValidationError):
        CategoriaCrear.model_validate({"idCategoria": "CAT-09", "nombre": "X", "requiereRefrigeracion": "true"})


@pytest.mark.parametrize("valor", [0, -3, 100_001, 1.0, "2", None])
def test_detalle_cantidad_invalida(valor):
    with pytest.raises(ValidationError):
        DetalleCrear.model_validate({"idProducto": "GOL-001", "cantidad": valor})


@pytest.mark.parametrize("valor", [1, 0, "false", None])
def test_estado_solo_acepta_booleanos(valor):
    with pytest.raises(ValidationError):
        EstadoProductoActualizar.model_validate({"activo": valor})
