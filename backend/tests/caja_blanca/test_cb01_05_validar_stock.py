"""Caja blanca, módulo 1: Producto.validar_stock(), V(G) = 5 (sección 6.3.1).

Cada caso recorre un camino del conjunto base. El camino obtenido se lee de
las líneas que realmente se ejecutaron, no se supone.
"""

from decimal import Decimal

import pytest

from app.domain.entidades import Producto
from tests.caja_blanca.grafos import VALIDAR_STOCK, aristas_de, recorrer, texto

CAMINOS = [
    # id, camino esperado, activo, cantidad, resultado esperado
    ("CB-01", "N1-N2-N10", False, 1, "PRODUCTO_INACTIVO"),
    ("CB-02", "N1-N3-N4-N10", True, 0, "CANTIDAD_INVALIDA"),
    ("CB-03", "N1-N3-N5-N6-N10", True, 11, "STOCK_INSUFICIENTE"),
    ("CB-04", "N1-N3-N5-N7-N8-N10", True, 7, "DISPONIBLE_CON_ALERTA"),
    ("CB-05", "N1-N3-N5-N7-N9-N10", True, 6, "DISPONIBLE_OK"),
]


def _producto(activo: bool) -> Producto:
    return Producto("GOL-001", "Chocolate", "CAT-01", Decimal("2.50"), 10, 3, activo)


@pytest.mark.parametrize(("id_caso", "camino", "activo", "cantidad", "esperado"), CAMINOS, ids=[c[0] for c in CAMINOS])
def test_cb01_05_caminos_validar_stock(caso, id_caso, camino, activo, cantidad, esperado):
    producto = _producto(activo)
    resultado, recorrido = recorrer(VALIDAR_STOCK, producto.validar_stock, cantidad)
    caso.verificar(
        id_caso, "REQ-F03",
        f"activo={activo}, stockActual=10, stockMinimo=3, cantidad={cantidad}",
        f"{camino}; {esperado}",
        f"{texto(recorrido)}; {resultado.name}",
        camino=camino,
    )


def test_cb_validar_stock_complejidad_y_cobertura(caso):
    """V(G) por dos fórmulas y cobertura del 100 % de aristas con los 5 caminos."""
    g = VALIDAR_STOCK
    caso.verificar(
        "CB-V(G) módulo 1", "REQ-F03", f"Grafo de {g.nombre}: E = {len(g.aristas)}, N = {len(g.nodos)}, P = {len(g.decisiones)}",
        "E - N + 2 = 5; P + 1 = 5",
        f"E - N + 2 = {g.complejidad_aristas_nodos}; P + 1 = {g.complejidad_predicados}",
        camino="Todos",
    )
    cubiertas = set()
    for _, _, activo, cantidad, _ in CAMINOS:
        cubiertas |= aristas_de(recorrer(g, _producto(activo).validar_stock, cantidad)[1])
    caso.verificar(
        "CB-Cobertura módulo 1", "REQ-F03", "Unión de las aristas recorridas por CB-01 a CB-05",
        f"{len(g.aristas)}/{len(g.aristas)} aristas (100 %)",
        f"{len(cubiertas & set(g.aristas))}/{len(g.aristas)} aristas ({len(cubiertas & set(g.aristas)) * 100 // len(g.aristas)} %)",
        camino="Todos",
    )
