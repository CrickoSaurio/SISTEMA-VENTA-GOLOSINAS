"""Grafos de flujo de control (CFG) de los dos módulos de McCabe, y su recorrido real.

Los nodos coinciden con los comentarios # N1..N9 del código en app/domain/entidades.py.
`recorrer()` ejecuta el método y devuelve el camino que realmente siguió,
leyendo qué líneas se ejecutaron.
"""

from __future__ import annotations

import inspect
import re
import sys
from dataclasses import dataclass


@dataclass(frozen=True)
class Grafo:
    nombre: str
    nodos: tuple[str, ...]
    aristas: tuple[tuple[str, str], ...]
    decisiones: tuple[str, ...]
    salida: str | None  # nodo de salida que no corresponde a una línea de código

    @property
    def complejidad_aristas_nodos(self) -> int:
        """V(G) = E - N + 2P, con P = 1 componente conexo."""
        return len(self.aristas) - len(self.nodos) + 2

    @property
    def complejidad_predicados(self) -> int:
        """V(G) = P + 1, con P = número de nodos predicado (decisiones)."""
        return len(self.decisiones) + 1


VALIDAR_STOCK = Grafo(
    nombre="Producto.validar_stock()",
    nodos=tuple(f"N{i}" for i in range(1, 11)),
    aristas=(
        ("N1", "N2"), ("N1", "N3"), ("N2", "N10"),
        ("N3", "N4"), ("N3", "N5"), ("N4", "N10"),
        ("N5", "N6"), ("N5", "N7"), ("N6", "N10"),
        ("N7", "N8"), ("N7", "N9"), ("N8", "N10"), ("N9", "N10"),
    ),
    decisiones=("N1", "N3", "N5", "N7"),
    salida="N10",
)

CALCULAR_TOTAL = Grafo(
    nombre="Venta.calcular_total_venta()",
    nodos=tuple(f"N{i}" for i in range(1, 10)),
    aristas=(
        ("N1", "N2"), ("N2", "N3"), ("N3", "N2"), ("N2", "N4"),
        ("N4", "N5"), ("N4", "N6"), ("N6", "N7"), ("N6", "N8"),
        ("N5", "N9"), ("N7", "N9"), ("N8", "N9"),
    ),
    decisiones=("N2", "N4", "N6"),
    salida=None,
)


# --- Recorrido real ------------------------------------------------------
def _nodos_por_linea(funcion) -> dict[int, str]:
    lineas, inicio = inspect.getsourcelines(funcion)
    mapa = {}
    for desplazamiento, linea in enumerate(lineas):
        m = re.search(r"#\s*(N\d+)\s*$", linea)
        if m:
            mapa[inicio + desplazamiento] = m.group(1)
    return mapa


def _lineas_ejecutadas(metodo, args) -> tuple[object, list[int]]:
    codigo = metodo.__func__.__code__
    lineas: list[int] = []
    monitoring = getattr(sys, "monitoring", None)

    if monitoring is not None:  # Python 3.12+: convive con el medidor de cobertura
        herramienta = next(i for i in (3, 4) if monitoring.get_tool(i) is None)
        monitoring.use_tool_id(herramienta, "camino-mccabe")
        try:
            monitoring.register_callback(
                herramienta, monitoring.events.LINE,
                lambda code, numero: lineas.append(numero) if code is codigo else None,
            )
            monitoring.set_local_events(herramienta, codigo, monitoring.events.LINE)
            resultado = metodo(*args)
        finally:
            monitoring.set_local_events(herramienta, codigo, 0)
            monitoring.register_callback(herramienta, monitoring.events.LINE, None)
            monitoring.free_tool_id(herramienta)
        return resultado, lineas

    anterior = sys.gettrace()  # Python 3.11: encadena el trazador existente

    def global_(frame, evento, arg):
        local_anterior = anterior(frame, evento, arg) if anterior else None
        if frame.f_code is not codigo:
            return local_anterior

        def local(frame, evento, arg):
            nonlocal local_anterior
            if evento == "line":
                lineas.append(frame.f_lineno)
            if local_anterior:
                local_anterior = local_anterior(frame, evento, arg)
            return local

        return local

    sys.settrace(global_)
    try:
        resultado = metodo(*args)
    finally:
        sys.settrace(anterior)
    return resultado, lineas


def recorrer(grafo: Grafo, metodo, *args) -> tuple[object, list[str]]:
    """Ejecuta el método y devuelve (resultado, camino de nodos recorrido)."""
    resultado, lineas = _lineas_ejecutadas(metodo, args)
    mapa = _nodos_por_linea(metodo.__func__)
    camino: list[str] = []
    for numero in lineas:
        nodo = mapa.get(numero)
        if nodo and (not camino or camino[-1] != nodo):
            camino.append(nodo)
    if grafo.salida:
        camino.append(grafo.salida)
    return resultado, camino


def texto(camino: list[str]) -> str:
    return "-".join(camino)


def aristas_de(camino: list[str]) -> set[tuple[str, str]]:
    return set(zip(camino, camino[1:]))
