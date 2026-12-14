"""Apoyo para las pruebas de la sección 6.

- `Registro` guarda una fila por verificación (ID, requisito, entrada, resultado
  esperado, resultado obtenido y veredicto). Al terminar la ejecución,
  conftest.py escribe con esas filas las matrices de reportes/.
- Funciones para preparar datos por la API o directamente en la base.
"""

from __future__ import annotations

import math
import os
import platform
import statistics
import sys
from dataclasses import dataclass, field

from sqlalchemy import text

API = "/api/v1"
LIMITE_MS = 2000.0


# --- Registro de resultados ---------------------------------------------
@dataclass
class Fila:
    id: str
    requisito: str
    entrada: str
    esperado: str
    obtenido: str
    veredicto: str
    extra: dict = field(default_factory=dict)


@dataclass
class Registro:
    filas: list[Fila] = field(default_factory=list)
    entorno: dict = field(default_factory=dict)

    def verificar(self, id: str, requisito: str, entrada: str, esperado: str, obtenido: str, **extra) -> None:
        """Registra la fila y falla la prueba si el resultado obtenido no es el esperado."""
        veredicto = "PASA" if obtenido == esperado else "FALLA"
        self.filas.append(Fila(id, requisito, entrada, esperado, obtenido, veredicto, extra))
        assert obtenido == esperado, f"{id} ({entrada}): se esperaba «{esperado}» y se obtuvo «{obtenido}»"

    def rendimiento(self, id: str, requisito: str, operacion: str, muestras_ms: list[float],
                    limite_ms: float = LIMITE_MS) -> None:
        """Registra una medición de rendimiento: promedio, percentil 95 y máximo."""
        prom = statistics.fmean(muestras_ms)
        p95 = percentil(muestras_ms, 95)
        maximo = max(muestras_ms)
        veredicto = "PASA" if maximo < limite_ms else "FALLA"
        self.filas.append(Fila(
            id, requisito, f"{operacion} ({len(muestras_ms)} repeticiones)",
            f"Máximo < {limite_ms:.0f} ms",
            f"Prom. {prom:.2f} ms; p95 {p95:.2f} ms; máx. {maximo:.2f} ms",
            veredicto,
            {"n": len(muestras_ms), "promedio": prom, "p95": p95, "maximo": maximo,
             "minimo": min(muestras_ms), "muestras": muestras_ms},
        ))
        assert maximo < limite_ms, f"{id}: el tiempo máximo ({maximo:.2f} ms) supera {limite_ms:.0f} ms"


REGISTRO = Registro()


def percentil(valores: list[float], p: float) -> float:
    """Percentil por rango más cercano."""
    orden = sorted(valores)
    k = max(1, math.ceil(p / 100 * len(orden)))
    return orden[k - 1]


# --- Descripción de respuestas ------------------------------------------
def http(r) -> str:
    """'HTTP 201' si salió bien; 'HTTP 409 CODIGO (regla)' si la API devolvió un error."""
    if r.status_code < 400:
        return f"HTTP {r.status_code}"
    error = r.json().get("error", {})
    regla = f" ({error['regla']})" if error.get("regla") else ""
    return f"HTTP {r.status_code} {error.get('codigo')}{regla}"


def http_estado_stock(r) -> str:
    """Resultado de agregar una línea: código HTTP y estado de stock devuelto."""
    cuerpo = r.json()
    if r.status_code < 400:
        return f"HTTP {r.status_code}; {cuerpo['estadoStock']}"
    detalles = cuerpo["error"].get("detalles") or {}
    estado = detalles.get("estadoStock") if isinstance(detalles, dict) else None
    return http(r) + (f"; {estado}" if estado else "")


# --- Preparación de datos -----------------------------------------------
def crear_categoria(cliente, codigo="CAT-01", nombre="Chocolates"):
    r = cliente.post(f"{API}/categorias", json={"idCategoria": codigo, "nombre": nombre})
    assert r.status_code == 201, r.text
    return r.json()


def crear_producto(cliente, codigo="GOL-001", precio="2.50", stock=10, minimo=3, categoria="CAT-01", nombre=None):
    r = cliente.post(f"{API}/productos", json={
        "idProducto": codigo, "nombre": nombre or f"Golosina {codigo}", "idCategoria": categoria,
        "precioUnitario": precio, "stockActual": stock, "stockMinimo": minimo,
    })
    assert r.status_code == 201, r.text
    return r.json()


def nueva_venta(cliente) -> str:
    r = cliente.post(f"{API}/ventas")
    assert r.status_code == 201, r.text
    return r.json()["idVenta"]


def agregar(cliente, id_venta, codigo, cantidad):
    return cliente.post(f"{API}/ventas/{id_venta}/detalles", json={"idProducto": codigo, "cantidad": cantidad})


def cargar_productos_sql(sesiones, cantidad: int, categoria="CAT-01", prefijo="P", stock=100_000) -> None:
    """Carga productos directamente en la base (más rápido que la API) para preparar escenarios."""
    if cantidad <= 0:
        return
    with sesiones() as s:
        s.execute(text(
            "INSERT INTO golosinas.producto (id_producto, nombre, id_categoria, precio_unitario, stock_actual, stock_minimo) "
            "SELECT :prefijo || '-' || LPAD(g::text, 3, '0'), 'Producto ' || LPAD(g::text, 3, '0'), :categoria, "
            "1 + (g % 50), :stock, 5 FROM generate_series(1, :cantidad) g"
        ), {"prefijo": prefijo, "categoria": categoria, "stock": stock, "cantidad": cantidad})
        s.commit()


# --- Entorno de ejecución (sección 7.1) ---------------------------------
def _memoria_gb() -> str:
    try:
        if sys.platform == "win32":
            import ctypes

            class Estado(ctypes.Structure):
                _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                            ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                            ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                            ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                            ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]

            e = Estado()
            e.dwLength = ctypes.sizeof(Estado)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(e))
            return f"{e.ullTotalPhys / 1024**3:.1f} GB"
        with open("/proc/meminfo") as f:
            kb = int(f.readline().split()[1])
        return f"{kb / 1024**2:.1f} GB"
    except Exception:
        return "no disponible"


def _procesador() -> str:
    if sys.platform == "win32":
        try:
            import winreg

            clave = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0")
            return winreg.QueryValueEx(clave, "ProcessorNameString")[0].strip()
        except Exception:
            pass
    try:
        with open("/proc/cpuinfo") as f:
            for linea in f:
                if linea.startswith("model name"):
                    return linea.split(":", 1)[1].strip()
    except Exception:
        pass
    return platform.processor() or "no disponible"


def datos_entorno() -> dict:
    return {
        "Sistema operativo": platform.platform(),
        "Procesador": _procesador(),
        "Núcleos lógicos": str(os.cpu_count()),
        "Memoria RAM": _memoria_gb(),
        "Python": platform.python_version(),
    }
