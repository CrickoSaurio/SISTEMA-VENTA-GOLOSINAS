from datetime import datetime

from app.domain.entidades import Venta
from app.domain.enums import EstadoStock, EstadoVenta
from app.schemas.base import EsquemaEntrada, EsquemaSalida
from app.schemas.tipos import CantidadEntrada, CodigoProducto, Dinero


class DetalleCrear(EsquemaEntrada):
    id_producto: CodigoProducto
    cantidad: CantidadEntrada


class DetalleSalida(EsquemaSalida):
    id_detalle: int
    id_producto: str
    nombre_producto: str
    cantidad: int
    precio_aplicado: Dinero
    subtotal_linea: Dinero


class VentaSalida(EsquemaSalida):
    id_venta: str
    fecha_hora: datetime
    estado: EstadoVenta
    detalles: list[DetalleSalida]
    unidades: int
    subtotal: Dinero
    porcentaje_descuento: Dinero
    descuento_aplicado: Dinero
    total_final: Dinero
    fecha_confirmacion: datetime | None
    fecha_anulacion: datetime | None

    @classmethod
    def desde(cls, venta: Venta) -> "VentaSalida":
        return cls(
            id_venta=venta.id_venta,
            fecha_hora=venta.fecha_hora,
            estado=venta.estado,
            detalles=[
                DetalleSalida(
                    id_detalle=d.id_detalle,
                    id_producto=d.producto.id_producto,
                    nombre_producto=d.producto.nombre,
                    cantidad=d.cantidad,
                    precio_aplicado=d.precio_aplicado,
                    subtotal_linea=d.subtotal_linea,
                )
                for d in venta.detalles
            ],
            unidades=venta.unidades,
            subtotal=venta.subtotal,
            porcentaje_descuento=venta.porcentaje_descuento,
            descuento_aplicado=venta.descuento_aplicado,
            total_final=venta.total_final,
            fecha_confirmacion=venta.fecha_confirmacion,
            fecha_anulacion=venta.fecha_anulacion,
        )


class VentaResumen(EsquemaSalida):
    id_venta: str
    fecha_hora: datetime
    estado: EstadoVenta
    lineas: int
    unidades: int
    subtotal: Dinero
    porcentaje_descuento: Dinero
    descuento_aplicado: Dinero
    total_final: Dinero

    @classmethod
    def desde(cls, venta: Venta) -> "VentaResumen":
        return cls(
            id_venta=venta.id_venta,
            fecha_hora=venta.fecha_hora,
            estado=venta.estado,
            lineas=len(venta.detalles),
            unidades=venta.unidades,
            subtotal=venta.subtotal,
            porcentaje_descuento=venta.porcentaje_descuento,
            descuento_aplicado=venta.descuento_aplicado,
            total_final=venta.total_final,
        )


class PaginaVentas(EsquemaSalida):
    items: list[VentaResumen]
    total: int
    pagina: int
    tamano: int


class AgregarDetalleSalida(EsquemaSalida):
    estado_stock: EstadoStock
    alerta_stock_bajo: bool
    mensaje: str
    venta: VentaSalida
