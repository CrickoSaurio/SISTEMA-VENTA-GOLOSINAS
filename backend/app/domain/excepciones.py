"""Errores del dominio.

Cada error indica la regla de negocio que lo origina. La capa API los
traduce a respuestas HTTP con un formato uniforme.
"""

from typing import Any


class ErrorDominio(Exception):
    """Base de todos los errores del dominio."""

    codigo: str = "ERROR_DOMINIO"

    def __init__(self, mensaje: str, *, regla: str | None = None, detalles: Any = None) -> None:
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.regla = regla
        self.detalles = detalles


# --- No encontrado (404) -------------------------------------------------
class RecursoNoEncontradoError(ErrorDominio):
    codigo = "NO_ENCONTRADO"


class CategoriaNoEncontradaError(RecursoNoEncontradoError):
    codigo = "CATEGORIA_NO_ENCONTRADA"

    def __init__(self, id_categoria: str) -> None:
        super().__init__(f"No existe una categoría con el código {id_categoria}.")


class ProductoNoEncontradoError(RecursoNoEncontradoError):
    codigo = "PRODUCTO_NO_ENCONTRADO"

    def __init__(self, id_producto: str) -> None:
        super().__init__(f"No existe un producto con el código {id_producto}.")


class VentaNoEncontradaError(RecursoNoEncontradoError):
    codigo = "VENTA_NO_ENCONTRADA"

    def __init__(self, id_venta: str) -> None:
        super().__init__(f"No existe una venta con el código {id_venta}.")


# --- Datos inválidos (422) ----------------------------------------------
class DatoInvalidoError(ErrorDominio):
    codigo = "DATO_INVALIDO"


# --- Conflictos con reglas de negocio (409) ------------------------------
class ReglaNegocioError(ErrorDominio):
    codigo = "REGLA_NEGOCIO"


class CodigoDuplicadoError(ReglaNegocioError):
    codigo = "CODIGO_DUPLICADO"

    def __init__(self, entidad: str, codigo: str) -> None:
        super().__init__(f"Ya existe {entidad} con el código {codigo}.", regla="RN-05")


class CatalogoLlenoError(ReglaNegocioError):
    codigo = "CATALOGO_LLENO"

    def __init__(self, maximo: int) -> None:
        super().__init__(f"El catálogo alcanzó el límite de {maximo} productos.", regla="RN-01")


class CategoriaInexistenteError(ReglaNegocioError):
    codigo = "CATEGORIA_INEXISTENTE"

    def __init__(self, id_categoria: str) -> None:
        super().__init__(
            f"La categoría {id_categoria} no existe; registre primero la categoría.", regla="RN-10"
        )


class EstadoVentaInvalidoError(ReglaNegocioError):
    codigo = "ESTADO_VENTA_INVALIDO"

    def __init__(self, id_venta: str, estado: str, operacion: str) -> None:
        super().__init__(
            f"La venta {id_venta} está {estado} y no permite {operacion}.", regla="RN-07"
        )


class VentaSinLineasError(ReglaNegocioError):
    codigo = "VENTA_SIN_LINEAS"

    def __init__(self, id_venta: str) -> None:
        super().__init__(
            f"La venta {id_venta} no tiene líneas; agregue al menos un producto.", regla="RN-06"
        )


class StockNoDisponibleError(ReglaNegocioError):
    """El producto no puede agregarse a la venta (RN-08; RN-11 si está inactivo)."""

    codigo = "STOCK_NO_DISPONIBLE"


class StockInsuficienteAlConfirmarError(ReglaNegocioError):
    """La revalidación al confirmar falló en una o más líneas (RN-06)."""

    codigo = "STOCK_INSUFICIENTE_AL_CONFIRMAR"

    def __init__(self, id_venta: str, lineas: list[dict[str, Any]]) -> None:
        super().__init__(
            f"No se pudo confirmar la venta {id_venta}: hay líneas sin stock suficiente. "
            "La venta sigue pendiente y no se descontó stock.",
            regla="RN-06",
            detalles=lineas,
        )
