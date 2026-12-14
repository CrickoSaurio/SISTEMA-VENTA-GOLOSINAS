"""Pruebas unitarias de Venta. Incluye los caminos básicos de calcular_total_venta() (V(G) = 4)."""

from datetime import datetime
from decimal import Decimal

import pytest

from app.domain.entidades import Producto, Venta
from app.domain.enums import EstadoStock, EstadoVenta
from app.domain.excepciones import (
    EstadoVentaInvalidoError,
    StockInsuficienteAlConfirmarError,
    VentaSinLineasError,
)

AHORA = datetime(2026, 12, 14, 10, 0)


def producto(codigo="GOL-001", precio="1.00", stock=100_000, minimo=0, activo=True) -> Producto:
    return Producto(codigo, f"Producto {codigo}", "CAT-01", Decimal(precio), stock, minimo, activo)


def venta_con_subtotal(monto: str) -> Venta:
    v = Venta("VEN-000001", AHORA)
    v.agregar_detalle(producto(precio=monto), 1)
    return v


# --- Caminos básicos de calcular_total_venta() --------------------------
def test_cb06_sin_lineas():
    v = Venta("VEN-000001", AHORA)
    assert v.calcular_total_venta() == Decimal("0.00")
    assert v.porcentaje_descuento == Decimal("0.00")


def test_cb07_hasta_2000_sin_descuento():
    v = venta_con_subtotal("1500.00")
    assert (v.porcentaje_descuento, v.descuento_aplicado, v.total_final) == (
        Decimal("0.00"), Decimal("0.00"), Decimal("1500.00"))


def test_cb08_mayor_que_2000_tres_por_ciento():
    v = venta_con_subtotal("2450.00")
    assert (v.porcentaje_descuento, v.descuento_aplicado, v.total_final) == (
        Decimal("0.03"), Decimal("73.50"), Decimal("2376.50"))


def test_cb09_mayor_que_5000_seis_por_ciento():
    v = venta_con_subtotal("5600.00")
    assert (v.porcentaje_descuento, v.descuento_aplicado, v.total_final) == (
        Decimal("0.06"), Decimal("336.00"), Decimal("5264.00"))


@pytest.mark.parametrize(
    ("subtotal", "porcentaje", "total"),
    [
        ("2000.00", "0.00", "2000.00"),
        ("2000.01", "0.03", "1940.01"),
        ("5000.00", "0.03", "4850.00"),
        ("5000.01", "0.06", "4700.01"),
    ],
)
def test_fronteras_de_descuento(subtotal, porcentaje, total):
    v = venta_con_subtotal(subtotal)
    assert (v.porcentaje_descuento, v.total_final) == (Decimal(porcentaje), Decimal(total))


def test_redondeo_mitad_hacia_arriba():
    # 2100.50 x 0.03 = 63.015 -> 63.02
    v = venta_con_subtotal("2100.50")
    assert v.descuento_aplicado == Decimal("63.02")
    assert v.total_final == Decimal("2037.48")


# --- agregar_detalle (RN-02, RN-07, RN-08) ------------------------------
def test_producto_repetido_suma_cantidad_y_conserva_precio():
    p = producto(precio="2.00", stock=50, minimo=0)
    v = Venta("VEN-000001", AHORA)
    v.agregar_detalle(p, 3)
    p.actualizar_precio(Decimal("5.00"))
    v.agregar_detalle(p, 2)
    assert len(v.detalles) == 1
    linea = v.detalles[0]
    assert (linea.cantidad, linea.precio_aplicado, linea.subtotal_linea) == (5, Decimal("2.00"), Decimal("10.00"))


def test_valida_cantidad_acumulada():
    p = producto(stock=5, minimo=0)
    v = Venta("VEN-000001", AHORA)
    assert v.agregar_detalle(p, 3) is EstadoStock.DISPONIBLE_OK
    assert v.agregar_detalle(p, 3) is EstadoStock.STOCK_INSUFICIENTE
    assert v.detalles[0].cantidad == 3


def test_resultado_rechazado_no_modifica_la_venta():
    v = Venta("VEN-000001", AHORA)
    assert v.agregar_detalle(producto(activo=False), 1) is EstadoStock.PRODUCTO_INACTIVO
    assert v.detalles == [] and v.total_final == Decimal("0.00")


def test_no_agrega_en_venta_completada():
    v = venta_con_subtotal("10.00")
    v.confirmar_venta(AHORA)
    with pytest.raises(EstadoVentaInvalidoError):
        v.agregar_detalle(producto("GOL-002"), 1)


# --- confirmar_venta (RN-06) --------------------------------------------
def test_confirmar_sin_lineas():
    with pytest.raises(VentaSinLineasError):
        Venta("VEN-000001", AHORA).confirmar_venta(AHORA)


def test_confirmar_revalida_y_no_descuenta_si_falla():
    p1, p2 = producto("GOL-001", stock=10), producto("GOL-002", stock=10)
    v = Venta("VEN-000001", AHORA)
    v.agregar_detalle(p1, 4)
    v.agregar_detalle(p2, 8)
    p2.stock_actual = 5  # otra venta consumió stock antes de confirmar
    with pytest.raises(StockInsuficienteAlConfirmarError) as e:
        v.confirmar_venta(AHORA)
    assert e.value.detalles[0]["idProducto"] == "GOL-002"
    assert (p1.stock_actual, p2.stock_actual, v.estado) == (10, 5, EstadoVenta.PENDIENTE)


def test_confirmar_descuenta_stock():
    p = producto(stock=10)
    v = Venta("VEN-000001", AHORA)
    v.agregar_detalle(p, 4)
    assert v.confirmar_venta(AHORA) is True
    assert (p.stock_actual, v.estado, v.fecha_confirmacion) == (6, EstadoVenta.COMPLETADA, AHORA)


# --- anular_venta (RN-07) -----------------------------------------------
def test_anular_pendiente_no_modifica_stock():
    p = producto(stock=10)
    v = Venta("VEN-000001", AHORA)
    v.agregar_detalle(p, 4)
    assert v.anular_venta(AHORA) is True
    assert (p.stock_actual, v.estado) == (10, EstadoVenta.ANULADA)


def test_anular_completada_repone_stock():
    p = producto(stock=10)
    v = Venta("VEN-000001", AHORA)
    v.agregar_detalle(p, 4)
    v.confirmar_venta(AHORA)
    assert v.anular_venta(AHORA) is True
    assert p.stock_actual == 10


def test_anular_dos_veces():
    v = Venta("VEN-000001", AHORA)
    v.anular_venta(AHORA)
    assert v.anular_venta(AHORA) is False
    with pytest.raises(EstadoVentaInvalidoError):
        v.confirmar_venta(AHORA)
