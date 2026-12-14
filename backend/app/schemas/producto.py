from app.domain.entidades import Producto
from app.schemas.base import EsquemaEntrada, EsquemaSalida
from app.schemas.tipos import (
    CantidadEntrada,
    CodigoCategoria,
    CodigoProducto,
    Dinero,
    Nombre100,
    PrecioEntrada,
    StockEntrada,
)


class ProductoCrear(EsquemaEntrada):
    """No incluye el estado: todo producto nuevo queda activo (RN-11)."""

    id_producto: CodigoProducto
    nombre: Nombre100
    id_categoria: CodigoCategoria
    precio_unitario: PrecioEntrada
    stock_actual: StockEntrada
    stock_minimo: StockEntrada


class PrecioActualizar(EsquemaEntrada):
    nuevo_precio: PrecioEntrada


class ReposicionCrear(EsquemaEntrada):
    cantidad: CantidadEntrada


class EstadoProductoActualizar(EsquemaEntrada):
    activo: bool


class ProductoSalida(EsquemaSalida):
    id_producto: str
    nombre: str
    id_categoria: str
    categoria: str
    precio_unitario: Dinero
    stock_actual: int
    stock_minimo: int
    activo: bool
    stock_bajo: bool

    @classmethod
    def desde(cls, producto: Producto, nombre_categoria: str) -> "ProductoSalida":
        return cls(
            id_producto=producto.id_producto,
            nombre=producto.nombre,
            id_categoria=producto.id_categoria,
            categoria=nombre_categoria,
            precio_unitario=producto.precio_unitario,
            stock_actual=producto.stock_actual,
            stock_minimo=producto.stock_minimo,
            activo=producto.activo,
            stock_bajo=producto.stock_bajo,
        )


class PaginaProductos(EsquemaSalida):
    items: list[ProductoSalida]
    total: int
    pagina: int
    tamano: int


class CapacidadCatalogo(EsquemaSalida):
    total: int
    maximo: int
    disponible: int
