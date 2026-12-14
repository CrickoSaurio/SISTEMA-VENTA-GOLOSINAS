"""Entidades del dominio (diagrama de clases v6).

Estas clases no dependen de FastAPI ni de la base de datos, así se
pueden probar de forma aislada. Los nombres siguen el diseño, en
snake_case: validarStock() es validar_stock(), calcularTotalVenta()
es calcular_total_venta(), etc.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from app.domain.dinero import (
    CERO,
    LIMITE_TRAMO_3,
    LIMITE_TRAMO_6,
    PORCENTAJE_0,
    PORCENTAJE_3,
    PORCENTAJE_6,
    redondear,
)
from app.domain.enums import EstadoStock, EstadoVenta
from app.domain.excepciones import (
    DatoInvalidoError,
    EstadoVentaInvalidoError,
    StockInsuficienteAlConfirmarError,
    VentaSinLineasError,
)


def _validar_texto(valor: str, campo: str, maximo: int) -> str:
    if not isinstance(valor, str) or not valor.strip():
        raise DatoInvalidoError(f"El campo {campo} no puede estar vacío.", regla="RN-10")
    valor = valor.strip()
    if len(valor) > maximo:
        raise DatoInvalidoError(f"El campo {campo} admite como máximo {maximo} caracteres.")
    return valor


def _validar_entero_no_negativo(valor: int, campo: str) -> int:
    if not isinstance(valor, int) or isinstance(valor, bool) or valor < 0:
        raise DatoInvalidoError(f"El campo {campo} debe ser un entero mayor o igual que 0.", regla="RN-10")
    return valor


def _validar_precio(valor: Decimal, campo: str = "precio") -> Decimal:
    if not isinstance(valor, Decimal) or not valor.is_finite() or valor <= 0:
        raise DatoInvalidoError(f"El {campo} debe ser mayor que 0.", regla="RN-10")
    if redondear(valor) != valor:
        raise DatoInvalidoError(f"El {campo} admite como máximo dos decimales.", regla="RN-09")
    return valor


# ---------------------------------------------------------------------------
#  Categoria
# ---------------------------------------------------------------------------
@dataclass
class Categoria:
    id_categoria: str
    nombre: str
    descripcion: str | None = None
    requiere_refrigeracion: bool = False

    def __post_init__(self) -> None:
        self.id_categoria = _validar_texto(self.id_categoria, "código", 20).upper()   # RN-05
        self.nombre = _validar_texto(self.nombre, "nombre", 80)                        # RN-10
        self.descripcion = self._normalizar_descripcion(self.descripcion)

    @staticmethod
    def _normalizar_descripcion(desc: str | None) -> str | None:
        if desc is None or not desc.strip():
            return None
        desc = desc.strip()
        if len(desc) > 255:
            raise DatoInvalidoError("La descripción admite como máximo 255 caracteres.")
        return desc

    def actualizar_descripcion(self, desc: str | None) -> None:
        self.descripcion = self._normalizar_descripcion(desc)


# ---------------------------------------------------------------------------
#  Producto
# ---------------------------------------------------------------------------
@dataclass
class Producto:
    id_producto: str
    nombre: str
    id_categoria: str
    precio_unitario: Decimal
    stock_actual: int
    stock_minimo: int
    activo: bool = True                       # RN-11: activo al registrarse

    def __post_init__(self) -> None:
        self.id_producto = _validar_texto(self.id_producto, "código", 30).upper()   # RN-05
        self.nombre = _validar_texto(self.nombre, "nombre", 100)                     # RN-10
        self.id_categoria = _validar_texto(self.id_categoria, "categoría", 20).upper()
        self.precio_unitario = _validar_precio(self.precio_unitario)
        self.stock_actual = _validar_entero_no_negativo(self.stock_actual, "stock actual")
        self.stock_minimo = _validar_entero_no_negativo(self.stock_minimo, "stock mínimo")

    def validar_stock(self, cantidad_solicitada: int) -> EstadoStock:
        """Módulo 1 de McCabe. V(G) = 5 (cuatro decisiones). RN-03, RN-08, RN-11.

        Los comentarios N1..N9 son los nodos del grafo de flujo (sección 6.3.1);
        N10 es el nodo de salida.
        """
        if not self.activo:                                                 # N1
            return EstadoStock.PRODUCTO_INACTIVO                            # N2
        if cantidad_solicitada <= 0:                                        # N3
            return EstadoStock.CANTIDAD_INVALIDA                            # N4
        if cantidad_solicitada > self.stock_actual:                         # N5
            return EstadoStock.STOCK_INSUFICIENTE                           # N6
        if self.stock_actual - cantidad_solicitada <= self.stock_minimo:    # N7
            return EstadoStock.DISPONIBLE_CON_ALERTA                        # N8
        return EstadoStock.DISPONIBLE_OK                                    # N9

    def descontar_stock(self, cantidad: int) -> bool:
        """Resta la cantidad si hay stock; si no, no modifica nada (RN-06, RN-10)."""
        if cantidad <= 0 or cantidad > self.stock_actual:
            return False
        self.stock_actual -= cantidad
        return True

    def reponer_stock(self, cantidad: int) -> None:
        if not isinstance(cantidad, int) or isinstance(cantidad, bool) or cantidad <= 0:
            raise DatoInvalidoError("La cantidad a reponer debe ser mayor que 0.", regla="RN-10")
        self.stock_actual += cantidad

    def actualizar_precio(self, nuevo_precio: Decimal) -> None:
        """Las líneas ya registradas conservan su precio (RN-02)."""
        self.precio_unitario = _validar_precio(nuevo_precio, "nuevo precio")

    def cambiar_estado(self, activo: bool) -> None:
        if not isinstance(activo, bool):
            raise DatoInvalidoError("El estado debe ser verdadero o falso.")
        self.activo = activo                  # RN-11

    @property
    def stock_bajo(self) -> bool:
        return self.stock_actual <= self.stock_minimo


# ---------------------------------------------------------------------------
#  DetalleVenta
# ---------------------------------------------------------------------------
@dataclass
class DetalleVenta:
    id_detalle: int
    producto: Producto
    cantidad: int
    precio_aplicado: Decimal = field(default=CERO)
    subtotal_linea: Decimal = field(default=CERO)

    def __post_init__(self) -> None:
        if self.precio_aplicado == CERO:
            self.precio_aplicado = self.producto.precio_unitario    # RN-02: precio congelado
        self.calcular_subtotal_linea()

    def calcular_subtotal_linea(self) -> Decimal:
        self.subtotal_linea = redondear(self.precio_aplicado * self.cantidad)   # RN-09
        return self.subtotal_linea

    def sumar_cantidad(self, cantidad: int) -> None:
        """Suma unidades cuando el producto se repite; el precio no cambia (RN-02)."""
        self.cantidad += cantidad
        self.calcular_subtotal_linea()

    def get_cantidad(self) -> int:
        return self.cantidad

    def get_producto(self) -> Producto:
        return self.producto


# ---------------------------------------------------------------------------
#  Venta
# ---------------------------------------------------------------------------
@dataclass
class Venta:
    id_venta: str
    fecha_hora: datetime
    detalles: list[DetalleVenta] = field(default_factory=list)
    subtotal: Decimal = CERO
    porcentaje_descuento: Decimal = PORCENTAJE_0
    descuento_aplicado: Decimal = CERO
    total_final: Decimal = CERO
    estado: EstadoVenta = EstadoVenta.PENDIENTE
    fecha_confirmacion: datetime | None = None
    fecha_anulacion: datetime | None = None

    def _exigir_pendiente(self, operacion: str) -> None:
        if self.estado is not EstadoVenta.PENDIENTE:
            raise EstadoVentaInvalidoError(self.id_venta, self.estado.value, operacion)

    def _buscar_detalle(self, id_producto: str) -> DetalleVenta | None:
        for detalle in self.detalles:
            if detalle.producto.id_producto == id_producto:
                return detalle
        return None

    def agregar_detalle(self, producto: Producto, cant: int) -> EstadoStock:
        """Valida el stock sobre la cantidad acumulada y agrega o suma la línea.

        RN-02, RN-07, RN-08. Devuelve el resultado de la validación; si no
        permite agregar, la venta no cambia.
        """
        self._exigir_pendiente("agregar productos")
        existente = self._buscar_detalle(producto.id_producto)
        cantidad_a_validar = cant if (cant <= 0 or existente is None) else existente.cantidad + cant
        resultado = producto.validar_stock(cantidad_a_validar)
        if not resultado.permite_agregar:
            return resultado
        if existente is None:
            self.detalles.append(DetalleVenta(len(self.detalles) + 1, producto, cant))
        else:
            existente.sumar_cantidad(cant)
        self.calcular_total_venta()
        return resultado

    def calcular_total_venta(self) -> Decimal:
        """Módulo 2 de McCabe. V(G) = 4 (un bucle y dos condiciones). RN-04, RN-09.

        Los comentarios N1..N9 son los nodos del grafo de flujo (sección 6.3.2).
        """
        subtotal = CERO                                                     # N1
        for detalle in self.detalles:                                       # N2
            subtotal += detalle.calcular_subtotal_linea()                   # N3
        subtotal = redondear(subtotal)                                      # N4
        if subtotal > LIMITE_TRAMO_6:                                       # N4
            porcentaje = PORCENTAJE_6                                       # N5
        elif subtotal > LIMITE_TRAMO_3:                                     # N6
            porcentaje = PORCENTAJE_3                                       # N7
        else:
            porcentaje = PORCENTAJE_0                                       # N8
        self.subtotal = subtotal                                            # N9
        self.porcentaje_descuento = porcentaje                              # N9
        self.descuento_aplicado = redondear(subtotal * porcentaje)          # N9
        self.total_final = subtotal - self.descuento_aplicado               # N9
        return self.total_final                                             # N9

    def lineas_sin_stock(self) -> list[dict]:
        """Líneas cuya cantidad ya no puede venderse (revalidación de RN-06)."""
        problemas = []
        for d in self.detalles:
            resultado = d.producto.validar_stock(d.cantidad)
            if not resultado.permite_agregar:
                problemas.append({
                    "idProducto": d.producto.id_producto,
                    "nombreProducto": d.producto.nombre,
                    "cantidadSolicitada": d.cantidad,
                    "stockDisponible": d.producto.stock_actual,
                    "estadoStock": resultado.value,
                })
        return problemas

    def confirmar_venta(self, momento: datetime) -> bool:
        """Confirma la venta completa o no la confirma (RN-06, RN-07)."""
        self._exigir_pendiente("confirmarse")
        if not self.detalles:
            raise VentaSinLineasError(self.id_venta)
        problemas = self.lineas_sin_stock()
        if problemas:
            raise StockInsuficienteAlConfirmarError(self.id_venta, problemas)
        self.calcular_total_venta()
        for d in self.detalles:
            d.producto.descontar_stock(d.cantidad)
        self.estado = EstadoVenta.COMPLETADA
        self.fecha_confirmacion = momento
        return True

    def anular_venta(self, momento: datetime) -> bool:
        """Anula la venta; si estaba COMPLETADA repone el stock (RN-07)."""
        if self.estado is EstadoVenta.ANULADA:
            return False
        if self.estado is EstadoVenta.COMPLETADA:
            for d in self.detalles:
                d.producto.reponer_stock(d.cantidad)
        self.estado = EstadoVenta.ANULADA
        self.fecha_anulacion = momento
        return True

    @property
    def unidades(self) -> int:
        return sum(d.cantidad for d in self.detalles)
