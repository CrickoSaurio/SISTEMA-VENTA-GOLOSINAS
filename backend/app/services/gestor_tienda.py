"""GestorTienda: fachada del sistema (clase controladora del diseño).

Coordina los casos de uso, abre y cierra transacciones y traduce los
errores de integridad de la base a errores del dominio.
"""

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.domain.entidades import Categoria, Producto, Venta
from app.domain.enums import EstadoStock, EstadoVenta
from app.domain.excepciones import (
    CatalogoLlenoError,
    CategoriaInexistenteError,
    CategoriaNoEncontradaError,
    CodigoDuplicadoError,
    DatoInvalidoError,
    EstadoVentaInvalidoError,
    ProductoNoEncontradoError,
    StockNoDisponibleError,
    VentaNoEncontradaError,
)
from app.repositories.categoria_repo import CategoriaRepositorio
from app.repositories.producto_repo import ProductoRepositorio
from app.repositories.venta_repo import VentaRepositorio

CAPACIDAD_MAXIMA = 500  # RN-01, REQ-NF01

_MENSAJES_STOCK = {
    EstadoStock.PRODUCTO_INACTIVO: "El producto {id} está inactivo y no puede venderse.",
    EstadoStock.CANTIDAD_INVALIDA: "La cantidad debe ser mayor que 0.",
    EstadoStock.STOCK_INSUFICIENTE: (
        "Stock insuficiente para {id}: hay {stock} unidades disponibles y la venta "
        "solicitaría {solicitada}."
    ),
}


@dataclass(frozen=True)
class ResultadoAgregar:
    estado_stock: EstadoStock
    venta: Venta
    stock_restante: int
    stock_minimo: int


def _codigo_pg(error: IntegrityError) -> str | None:
    return getattr(error.orig, "sqlstate", None)


class GestorTienda:
    def __init__(self, sesion: Session, reloj: Callable[[], datetime] = datetime.now) -> None:
        self._s = sesion
        self._reloj = reloj
        self.categorias = CategoriaRepositorio(sesion)
        self.productos = ProductoRepositorio(sesion)
        self.ventas = VentaRepositorio(sesion)

    @contextmanager
    def _transaccion(self) -> Iterator[None]:
        try:
            yield
            self._s.commit()
        except Exception:
            self._s.rollback()
            raise

    # ------------------------------------------------------------------
    #  Categorías (CU-01, A1 y A3)
    # ------------------------------------------------------------------
    def listar_categorias(self) -> list[tuple[Categoria, int]]:
        return self.categorias.listar_con_conteo()

    def obtener_categoria(self, id_categoria: str) -> tuple[Categoria, int]:
        categoria = self.categorias.obtener(id_categoria)
        if categoria is None:
            raise CategoriaNoEncontradaError(id_categoria.upper())
        return categoria, self.categorias.contar_productos(categoria.id_categoria)

    def registrar_categoria(self, categoria: Categoria) -> Categoria:
        with self._transaccion():
            if self.categorias.existe(categoria.id_categoria):
                raise CodigoDuplicadoError("una categoría", categoria.id_categoria)
            try:
                self.categorias.agregar(categoria)
            except IntegrityError as e:
                if _codigo_pg(e) == "23505":
                    raise CodigoDuplicadoError("una categoría", categoria.id_categoria) from e
                raise
        return categoria

    def actualizar_descripcion_categoria(self, id_categoria: str, descripcion: str | None) -> tuple[Categoria, int]:
        with self._transaccion():
            categoria = self.categorias.obtener(id_categoria)
            if categoria is None:
                raise CategoriaNoEncontradaError(id_categoria.upper())
            categoria.actualizar_descripcion(descripcion)
            self.categorias.actualizar(categoria)
        return categoria, self.categorias.contar_productos(categoria.id_categoria)

    # ------------------------------------------------------------------
    #  Productos (CU-01 y CU-02)
    # ------------------------------------------------------------------
    def contar_productos(self) -> int:
        return self.productos.contar()

    def registrar_producto(self, producto: Producto) -> tuple[Producto, str]:
        """RN-01, RN-05, RN-10, RN-11."""
        with self._transaccion():
            if self.productos.contar() >= CAPACIDAD_MAXIMA:
                raise CatalogoLlenoError(CAPACIDAD_MAXIMA)
            if self.productos.obtener(producto.id_producto) is not None:
                raise CodigoDuplicadoError("un producto", producto.id_producto)
            if not self.categorias.existe(producto.id_categoria):
                raise CategoriaInexistenteError(producto.id_categoria)
            producto.activo = True
            try:
                self.productos.agregar(producto)
            except IntegrityError as e:
                codigo = _codigo_pg(e)
                if codigo == "23505":
                    raise CodigoDuplicadoError("un producto", producto.id_producto) from e
                if codigo == "23503":
                    raise CategoriaInexistenteError(producto.id_categoria) from e
                if codigo == "23514" and "RN-01" in str(e.orig):
                    raise CatalogoLlenoError(CAPACIDAD_MAXIMA) from e
                raise
        return self.buscar_por_codigo(producto.id_producto)

    def buscar_por_codigo(self, id_producto: str) -> tuple[Producto, str]:
        encontrado = self.productos.obtener_con_categoria(id_producto)
        if encontrado is None:
            raise ProductoNoEncontradoError(id_producto.upper())
        return encontrado

    def listar_productos(self, pagina: int, tamano: int) -> tuple[list[tuple[Producto, str]], int]:
        return self.productos.listar(pagina, tamano)

    def buscar_por_nombre_o_categoria(
        self, criterio: str, pagina: int, tamano: int
    ) -> tuple[list[tuple[Producto, str]], int]:
        """REQ-F02: un criterio vacío no devuelve resultados."""
        criterio = criterio.strip()
        if not criterio:
            raise DatoInvalidoError("Escribe un código, nombre o categoría para buscar.")
        return self.productos.buscar_por_nombre_o_categoria(criterio, pagina, tamano)

    def _modificar_producto(self, id_producto: str, cambio: Callable[[Producto], None]) -> tuple[Producto, str]:
        with self._transaccion():
            producto = self.productos.obtener(id_producto, bloquear=True)
            if producto is None:
                raise ProductoNoEncontradoError(id_producto.upper())
            cambio(producto)
            self.productos.actualizar(producto)
        return self.buscar_por_codigo(producto.id_producto)

    def actualizar_precio(self, id_producto: str, nuevo_precio: Decimal) -> tuple[Producto, str]:
        return self._modificar_producto(id_producto, lambda p: p.actualizar_precio(nuevo_precio))

    def reponer_stock(self, id_producto: str, cantidad: int) -> tuple[Producto, str]:
        return self._modificar_producto(id_producto, lambda p: p.reponer_stock(cantidad))

    def cambiar_estado(self, id_producto: str, activo: bool) -> tuple[Producto, str]:
        return self._modificar_producto(id_producto, lambda p: p.cambiar_estado(activo))

    # ------------------------------------------------------------------
    #  Ventas (CU-03, CU-04 y CU-05)
    # ------------------------------------------------------------------
    def crear_venta(self) -> Venta:
        with self._transaccion():
            venta = self.ventas.crear()
        return venta

    def buscar_venta(self, id_venta: str) -> Venta:
        venta = self.ventas.obtener(id_venta)
        if venta is None:
            raise VentaNoEncontradaError(id_venta.upper())
        return venta

    def listar_ventas(
        self, estado: EstadoVenta | None, codigo: str | None, pagina: int, tamano: int
    ) -> tuple[list[Venta], int]:
        return self.ventas.listar(estado, codigo, pagina, tamano)

    def _obtener_venta_bloqueada(self, id_venta: str) -> Venta:
        venta = self.ventas.obtener(id_venta, bloquear=True)
        if venta is None:
            raise VentaNoEncontradaError(id_venta.upper())
        return venta

    def _recargar_con_productos_bloqueados(self, venta: Venta) -> Venta:
        """Bloquea los productos de la venta y la vuelve a leer con el stock vigente."""
        self.productos.bloquear_varios(d.producto.id_producto for d in venta.detalles)
        self._s.expire_all()
        return self.ventas.obtener(venta.id_venta)

    def agregar_detalle(self, id_venta: str, id_producto: str, cantidad: int) -> ResultadoAgregar:
        """CU-03 pasos 3 a 6: RN-02, RN-03, RN-07, RN-08."""
        with self._transaccion():
            venta = self._obtener_venta_bloqueada(id_venta)
            if venta.estado is not EstadoVenta.PENDIENTE:
                raise EstadoVentaInvalidoError(venta.id_venta, venta.estado.value, "agregar productos")
            producto = self.productos.obtener(id_producto, bloquear=True)
            if producto is None:
                raise ProductoNoEncontradoError(id_producto.upper())
            existente = next((d for d in venta.detalles if d.producto.id_producto == producto.id_producto), None)
            acumulada = cantidad + (existente.cantidad if existente else 0)
            resultado = venta.agregar_detalle(producto, cantidad)
            if not resultado.permite_agregar:
                raise StockNoDisponibleError(
                    _MENSAJES_STOCK[resultado].format(
                        id=producto.id_producto, stock=producto.stock_actual, solicitada=acumulada
                    ),
                    regla="RN-11" if resultado is EstadoStock.PRODUCTO_INACTIVO else "RN-08",
                    detalles={
                        "estadoStock": resultado.value,
                        "idProducto": producto.id_producto,
                        "stockDisponible": producto.stock_actual,
                        "cantidadAcumulada": acumulada,
                    },
                )
            self.ventas.guardar(venta)
        return ResultadoAgregar(
            estado_stock=resultado,
            venta=self.buscar_venta(venta.id_venta),
            stock_restante=producto.stock_actual - acumulada,
            stock_minimo=producto.stock_minimo,
        )

    def registrar_venta(self, id_venta: str) -> Venta:
        """Confirma la venta: revalida, descuenta stock y la deja COMPLETADA (RN-06, RN-07)."""
        with self._transaccion():
            venta = self._obtener_venta_bloqueada(id_venta)
            venta = self._recargar_con_productos_bloqueados(venta)
            venta.confirmar_venta(self._reloj())
            for d in venta.detalles:
                self.productos.actualizar(d.producto)
            self.ventas.guardar(venta)
        return self.buscar_venta(venta.id_venta)

    def anular_venta(self, id_venta: str) -> Venta:
        """CU-05: anula una venta PENDIENTE o COMPLETADA (RN-07)."""
        with self._transaccion():
            venta = self._obtener_venta_bloqueada(id_venta)
            venta = self._recargar_con_productos_bloqueados(venta)
            if not venta.anular_venta(self._reloj()):
                raise EstadoVentaInvalidoError(venta.id_venta, venta.estado.value, "anularse de nuevo")
            for d in venta.detalles:
                self.productos.actualizar(d.producto)
            self.ventas.guardar(venta)
        return self.buscar_venta(venta.id_venta)
