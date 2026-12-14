"""Caja blanca, módulo 2: Venta.calcular_total_venta(), V(G) = 4 (sección 6.3.2).

Cada caso recorre un camino del conjunto base. El camino obtenido se lee de
las líneas que realmente se ejecutaron, no se supone.
"""

from datetime import datetime
from decimal import Decimal

import pytest

from app.domain.entidades import Producto, Venta
from tests.caja_blanca.grafos import CALCULAR_TOTAL, aristas_de, recorrer, texto

AHORA = datetime(2026, 12, 14, 10, 0)

CAMINOS = [
    # id, camino esperado, precio de la única línea (None = venta sin líneas), resultado esperado
    ("CB-06", "N1-N2-N4-N6-N8-N9", None, "subtotal 0.00; 0 %; descuento 0.00; total 0.00"),
    ("CB-07", "N1-N2-N3-N2-N4-N6-N8-N9", "1500.00", "subtotal 1500.00; 0 %; descuento 0.00; total 1500.00"),
    ("CB-08", "N1-N2-N3-N2-N4-N6-N7-N9", "2450.00", "subtotal 2450.00; 3 %; descuento 73.50; total 2376.50"),
    ("CB-09", "N1-N2-N3-N2-N4-N5-N9", "5600.00", "subtotal 5600.00; 6 %; descuento 336.00; total 5264.00"),
]


def _venta(precio: str | None) -> Venta:
    venta = Venta("VEN-000001", AHORA)
    if precio is not None:
        venta.agregar_detalle(Producto("GOL-001", "Caja surtida", "CAT-01", Decimal(precio), 100, 0), 1)
    return venta


def _describir(v: Venta) -> str:
    return (f"subtotal {v.subtotal}; {int(v.porcentaje_descuento * 100)} %; "
            f"descuento {v.descuento_aplicado}; total {v.total_final}")


@pytest.mark.parametrize(("id_caso", "camino", "precio", "esperado"), CAMINOS, ids=[c[0] for c in CAMINOS])
def test_cb06_09_caminos_calcular_total(caso, id_caso, camino, precio, esperado):
    venta = _venta(precio)
    _, recorrido = recorrer(CALCULAR_TOTAL, venta.calcular_total_venta)
    entrada = "Venta sin líneas" if precio is None else f"1 línea: 1 unidad a Bs {precio}"
    caso.verificar(
        id_caso, "REQ-F04", entrada,
        f"{camino}; {esperado}",
        f"{texto(recorrido)}; {_describir(venta)}",
        camino=camino,
    )


def test_cb_calcular_total_complejidad_y_cobertura(caso):
    """V(G) por dos fórmulas y cobertura del 100 % de aristas con los 4 caminos."""
    g = CALCULAR_TOTAL
    caso.verificar(
        "CB-V(G) módulo 2", "REQ-F04", f"Grafo de {g.nombre}: E = {len(g.aristas)}, N = {len(g.nodos)}, P = {len(g.decisiones)}",
        "E - N + 2 = 4; P + 1 = 4",
        f"E - N + 2 = {g.complejidad_aristas_nodos}; P + 1 = {g.complejidad_predicados}",
        camino="Todos",
    )
    cubiertas = set()
    for _, _, precio, _ in CAMINOS:
        cubiertas |= aristas_de(recorrer(g, _venta(precio).calcular_total_venta)[1])
    total = len(g.aristas)
    hechas = len(cubiertas & set(g.aristas))
    caso.verificar(
        "CB-Cobertura módulo 2", "REQ-F04", "Unión de las aristas recorridas por CB-06 a CB-09",
        f"{total}/{total} aristas (100 %)", f"{hechas}/{total} aristas ({hechas * 100 // total} %)",
        camino="Todos",
    )


def test_cb_bucle_con_varias_lineas(caso):
    """El bucle (N2-N3) se repite una vez por línea; el camino sigue siendo del conjunto base."""
    venta = Venta("VEN-000001", AHORA)
    for i, precio in enumerate(("0.35", "1.20", "2.50"), start=1):
        venta.agregar_detalle(Producto(f"GOL-00{i}", f"Golosina {i}", "CAT-01", Decimal(precio), 100, 0), 3)
    _, recorrido = recorrer(CALCULAR_TOTAL, venta.calcular_total_venta)
    caso.verificar(
        "CB-07 (3 líneas)", "REQ-F04", "3 líneas de 3 unidades a Bs 0.35, 1.20 y 2.50",
        "N1-N2-N3-N2-N3-N2-N3-N2-N4-N6-N8-N9; subtotal 12.15; 0 %; descuento 0.00; total 12.15",
        f"{texto(recorrido)}; {_describir(venta)}",
        camino="N1-N2-N3-N2-N4-N6-N8-N9",
    )
