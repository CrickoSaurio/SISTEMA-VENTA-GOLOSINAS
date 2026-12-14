"""Enumeraciones del dominio (sección 4.3 del documento)."""

from enum import Enum


class EstadoVenta(str, Enum):
    PENDIENTE = "PENDIENTE"
    COMPLETADA = "COMPLETADA"
    ANULADA = "ANULADA"


class EstadoStock(str, Enum):
    """Resultado de Producto.validar_stock() (RN-08)."""

    DISPONIBLE_OK = "DISPONIBLE_OK"
    DISPONIBLE_CON_ALERTA = "DISPONIBLE_CON_ALERTA"
    STOCK_INSUFICIENTE = "STOCK_INSUFICIENTE"
    PRODUCTO_INACTIVO = "PRODUCTO_INACTIVO"
    CANTIDAD_INVALIDA = "CANTIDAD_INVALIDA"

    @property
    def permite_agregar(self) -> bool:
        """Solo los dos resultados disponibles permiten agregar el producto (RN-08)."""
        return self in (EstadoStock.DISPONIBLE_OK, EstadoStock.DISPONIBLE_CON_ALERTA)
