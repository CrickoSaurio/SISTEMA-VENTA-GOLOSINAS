"""Caja negra: ventas y cálculo del total (REQ-F03, REQ-F04). CN-11 a CN-17."""

import json
import re
from decimal import Decimal

import pytest

from tests.apoyo import API, agregar, crear_categoria, crear_producto, http, http_estado_stock, nueva_venta

pytestmark = pytest.mark.integracion


def _venta(cliente, id_venta) -> dict:
    return json.loads(cliente.get(f"{API}/ventas/{id_venta}").text, parse_float=Decimal)


def _dinero(valor: Decimal) -> str:
    """Monto con 2 decimales; si la API devolvió más decimales, se muestra tal cual."""
    return f"{valor:.2f}" if valor == valor.quantize(Decimal("0.01")) else str(valor)


def _totales(v: dict) -> str:
    return (f"subtotal {_dinero(v['subtotal'])}; {int(v['porcentajeDescuento'] * 100)} %; "
            f"descuento {_dinero(v['descuentoAplicado'])}; total {_dinero(v['totalFinal'])}")


def _stock(cliente, codigo="GOL-001") -> int:
    return cliente.get(f"{API}/productos/{codigo}").json()["stockActual"]


# --- CN-11: resultados de validarStock al agregar (RN-03, RN-08, RN-11) ---
@pytest.mark.parametrize(("entrada", "producto", "cantidad", "esperado"), [
    ("Cantidad -1", "GOL-001", -1, "HTTP 422 VALIDACION"),
    ("Cantidad 0", "GOL-001", 0, "HTTP 422 VALIDACION"),
    ("Cantidad 1", "GOL-001", 1, "HTTP 200; DISPONIBLE_OK"),
    ("Cantidad 6 (quedan 4 > mínimo 3)", "GOL-001", 6, "HTTP 200; DISPONIBLE_OK"),
    ("Cantidad 7 (quedan 3 = mínimo)", "GOL-001", 7, "HTTP 200; DISPONIBLE_CON_ALERTA"),
    ("Cantidad 10 (igual al stock)", "GOL-001", 10, "HTTP 200; DISPONIBLE_CON_ALERTA"),
    ("Cantidad 11 (stock + 1)", "GOL-001", 11, "HTTP 409 STOCK_NO_DISPONIBLE (RN-08); STOCK_INSUFICIENTE"),
    ("Producto inactivo, cantidad 1", "GOL-002", 1, "HTTP 409 STOCK_NO_DISPONIBLE (RN-11); PRODUCTO_INACTIVO"),
])
def test_cn11_validacion_de_stock_al_agregar(cliente, caso, entrada, producto, cantidad, esperado):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", stock=10, minimo=3)
    crear_producto(cliente, "GOL-002", stock=10, minimo=3)
    cliente.patch(f"{API}/productos/GOL-002/estado", json={"activo": False})
    r = agregar(cliente, nueva_venta(cliente), producto, cantidad)
    caso.verificar("CN-11", "REQ-F03", f"Stock 10, mínimo 3. {entrada}", esperado, http_estado_stock(r))


def test_cn11_cantidad_acumulada(cliente, caso):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", stock=10, minimo=3)
    id_venta = nueva_venta(cliente)
    agregar(cliente, id_venta, "GOL-001", 6)
    r = agregar(cliente, id_venta, "GOL-001", 5)
    caso.verificar("CN-11", "REQ-F03", "Stock 10. Agregar 6 y luego 5 del mismo producto (acumulado 11)",
                   "HTTP 409 STOCK_NO_DISPONIBLE (RN-08); STOCK_INSUFICIENTE", http_estado_stock(r))


# --- CN-12: producto repetido y precio congelado (RN-02) ----------------
def test_cn12_producto_repetido_conserva_precio(cliente, caso):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", precio="2.00", stock=50, minimo=0)
    id_venta = nueva_venta(cliente)
    agregar(cliente, id_venta, "GOL-001", 3)
    cliente.patch(f"{API}/productos/GOL-001/precio", json={"nuevoPrecio": "5.00"})
    r = agregar(cliente, id_venta, "GOL-001", 2)
    lineas = r.json()["venta"]["detalles"]
    caso.verificar(
        "CN-12", "REQ-F03", "Agregar 3 a Bs 2.00, cambiar el precio a 5.00 y agregar 2 más",
        "HTTP 200; 1 línea; cantidad 5; precio 2.00; subtotal 10.00",
        f"{http(r)}; {len(lineas)} línea; cantidad {lineas[0]['cantidad']}; "
        f"precio {lineas[0]['precioAplicado']:.2f}; subtotal {lineas[0]['subtotalLinea']:.2f}",
    )


# --- CN-13: tabla de decisión de la confirmación (RN-06) ----------------
def test_cn13_confirmar_venta(cliente, caso):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", stock=5, minimo=0)

    sin_lineas = nueva_venta(cliente)
    r = cliente.post(f"{API}/ventas/{sin_lineas}/confirmar")
    caso.verificar("CN-13", "REQ-F03", "Regla 1: venta sin líneas",
                   "HTTP 409 VENTA_SIN_LINEAS (RN-06); PENDIENTE; stock 5",
                   f"{http(r)}; {_venta(cliente, sin_lineas)['estado']}; stock {_stock(cliente)}")

    a, b = nueva_venta(cliente), nueva_venta(cliente)
    agregar(cliente, a, "GOL-001", 4)
    agregar(cliente, b, "GOL-001", 3)
    r = cliente.post(f"{API}/ventas/{b}/confirmar")
    caso.verificar("CN-13", "REQ-F03", "Regla 3: 3 unidades con stock 5",
                   "HTTP 200; COMPLETADA; stock 2",
                   f"{http(r)}; {_venta(cliente, b)['estado']}; stock {_stock(cliente)}")

    r = cliente.post(f"{API}/ventas/{a}/confirmar")
    caso.verificar("CN-13", "REQ-F03", "Regla 2: 4 unidades, pero otra venta dejó el stock en 2",
                   "HTTP 409 STOCK_INSUFICIENTE_AL_CONFIRMAR (RN-06); PENDIENTE; stock 2",
                   f"{http(r)}; {_venta(cliente, a)['estado']}; stock {_stock(cliente)}")


# --- CN-14: transición de estados de la venta (RN-07) -------------------
def test_cn14_transiciones_de_estado(cliente, caso):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", stock=10, minimo=0)

    def paso(id_venta, accion, entrada, esperado):
        r = cliente.post(f"{API}/ventas/{id_venta}/{accion}")
        caso.verificar("CN-14", "REQ-F03", entrada, esperado,
                       f"{http(r)}; {_venta(cliente, id_venta)['estado']}; stock {_stock(cliente)}")

    pendiente = nueva_venta(cliente)
    agregar(cliente, pendiente, "GOL-001", 4)
    paso(pendiente, "anular", "PENDIENTE --anular--> (4 unidades sin confirmar)", "HTTP 200; ANULADA; stock 10")

    completada = nueva_venta(cliente)
    agregar(cliente, completada, "GOL-001", 4)
    paso(completada, "confirmar", "PENDIENTE --confirmar--> (4 unidades)", "HTTP 200; COMPLETADA; stock 6")
    paso(completada, "confirmar", "COMPLETADA --confirmar-->", "HTTP 409 ESTADO_VENTA_INVALIDO (RN-07); COMPLETADA; stock 6")
    r = agregar(cliente, completada, "GOL-001", 1)
    caso.verificar("CN-14", "REQ-F03", "COMPLETADA --agregar producto-->",
                   "HTTP 409 ESTADO_VENTA_INVALIDO (RN-07); COMPLETADA; stock 6",
                   f"{http(r)}; {_venta(cliente, completada)['estado']}; stock {_stock(cliente)}")
    paso(completada, "anular", "COMPLETADA --anular-->", "HTTP 200; ANULADA; stock 10")
    paso(completada, "anular", "ANULADA --anular-->", "HTTP 409 ESTADO_VENTA_INVALIDO (RN-07); ANULADA; stock 10")
    paso(completada, "confirmar", "ANULADA --confirmar-->", "HTTP 409 ESTADO_VENTA_INVALIDO (RN-07); ANULADA; stock 10")


# --- CN-15: fronteras del descuento (RN-04) ------------------------------
@pytest.mark.parametrize(("precio", "esperado"), [
    ("2000.00", "subtotal 2000.00; 0 %; descuento 0.00; total 2000.00"),
    ("2000.01", "subtotal 2000.01; 3 %; descuento 60.00; total 1940.01"),
    ("5000.00", "subtotal 5000.00; 3 %; descuento 150.00; total 4850.00"),
    ("5000.01", "subtotal 5000.01; 6 %; descuento 300.00; total 4700.01"),
])
def test_cn15_fronteras_del_descuento(cliente, caso, precio, esperado):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", precio=precio, stock=5, minimo=0)
    id_venta = nueva_venta(cliente)
    agregar(cliente, id_venta, "GOL-001", 1)
    caso.verificar("CN-15", "REQ-F04", f"Subtotal Bs {precio} (1 unidad)", esperado, _totales(_venta(cliente, id_venta)))


# --- CN-16: redondeo a dos decimales (RN-09) -----------------------------
@pytest.mark.parametrize(("precio", "cantidad", "esperado", "motivo"), [
    ("400.30", 5, "subtotal 2001.50; 3 %; descuento 60.05; total 1941.45", "2001.50 x 0.03 = 60.045 se redondea hacia arriba"),
    ("0.10", 3, "subtotal 0.30; 0 %; descuento 0.00; total 0.30", "3 x 0.10 da 0.30 exacto (en double sería 0.30000000000000004)"),
    ("0.35", 7, "subtotal 2.45; 0 %; descuento 0.00; total 2.45", "7 x 0.35 = 2.45 exacto"),
])
def test_cn16_redondeo(cliente, caso, precio, cantidad, esperado, motivo):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", precio=precio, stock=100, minimo=0)
    id_venta = nueva_venta(cliente)
    agregar(cliente, id_venta, "GOL-001", cantidad)
    caso.verificar("CN-16", "REQ-F04", f"{cantidad} x Bs {precio}: {motivo}", esperado, _totales(_venta(cliente, id_venta)))


# --- CN-17: códigos de venta únicos (RN-05) ------------------------------
def test_cn17_codigos_de_venta_unicos(cliente, caso):
    codigos = [nueva_venta(cliente) for _ in range(3)]
    formato = all(re.fullmatch(r"VEN-\d{6}", c) for c in codigos)
    caso.verificar("CN-17", "REQ-F03", "Iniciar 3 ventas seguidas",
                   "VEN-000001, VEN-000002, VEN-000003; únicos; formato VEN-######",
                   f"{', '.join(codigos)}; {'únicos' if len(set(codigos)) == 3 else 'repetidos'}; "
                   f"{'formato VEN-######' if formato else 'formato incorrecto'}")
