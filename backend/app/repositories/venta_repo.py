from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.modelos import DetalleVentaORM, VentaORM
from app.domain.entidades import DetalleVenta, Venta
from app.domain.enums import EstadoVenta
from app.repositories.producto_repo import a_dominio as producto_a_dominio


def _a_dominio(fila: VentaORM) -> Venta:
    detalles = [
        DetalleVenta(
            id_detalle=d.id_detalle,
            producto=producto_a_dominio(d.producto),
            cantidad=d.cantidad,
            precio_aplicado=d.precio_aplicado,
        )
        for d in fila.detalles
    ]
    return Venta(
        id_venta=fila.id_venta,
        fecha_hora=fila.fecha_hora,
        detalles=detalles,
        subtotal=fila.subtotal,
        porcentaje_descuento=fila.porcentaje_descuento,
        descuento_aplicado=fila.descuento_aplicado,
        total_final=fila.total_final,
        estado=fila.estado,
        fecha_confirmacion=fila.fecha_confirmacion,
        fecha_anulacion=fila.fecha_anulacion,
    )


class VentaRepositorio:
    def __init__(self, sesion: Session) -> None:
        self._s = sesion

    def crear(self) -> Venta:
        fila = VentaORM()
        self._s.add(fila)
        self._s.flush()
        self._s.refresh(fila)
        return _a_dominio(fila)

    def obtener(self, id_venta: str, *, bloquear: bool = False) -> Venta | None:
        consulta = select(VentaORM).where(VentaORM.id_venta == id_venta.upper())
        if bloquear:
            # populate_existing: si la fila ya estaba en la sesión, se reemplaza
            # con lo leído bajo el bloqueo en lugar de conservar el valor anterior.
            consulta = consulta.with_for_update(of=VentaORM).execution_options(populate_existing=True)
        fila = self._s.scalars(consulta).first()
        return _a_dominio(fila) if fila else None

    def guardar(self, venta: Venta) -> None:
        """Sincroniza totales, estado y líneas de la venta con la base."""
        fila = self._s.get(VentaORM, venta.id_venta)
        existentes = {d.id_detalle: d for d in fila.detalles}
        for d in venta.detalles:
            orm = existentes.get(d.id_detalle)
            if orm is None:
                fila.detalles.append(DetalleVentaORM(
                    id_detalle=d.id_detalle,
                    id_producto=d.producto.id_producto,
                    cantidad=d.cantidad,
                    precio_aplicado=d.precio_aplicado,
                    subtotal_linea=d.subtotal_linea,
                ))
            elif orm.cantidad != d.cantidad:
                orm.cantidad = d.cantidad
                orm.subtotal_linea = d.subtotal_linea
        # Las líneas se escriben antes del cambio de estado: el trigger de
        # la base solo admite cambios de líneas en ventas PENDIENTE (RN-07).
        self._s.flush()
        fila.subtotal = venta.subtotal
        fila.porcentaje_descuento = venta.porcentaje_descuento
        fila.descuento_aplicado = venta.descuento_aplicado
        fila.total_final = venta.total_final
        fila.estado = venta.estado
        fila.fecha_confirmacion = venta.fecha_confirmacion
        fila.fecha_anulacion = venta.fecha_anulacion
        self._s.flush()

    def listar(
        self, estado: EstadoVenta | None, codigo: str | None, pagina: int, tamano: int
    ) -> tuple[list[Venta], int]:
        base = select(VentaORM)
        if estado is not None:
            base = base.where(VentaORM.estado == estado)
        if codigo is not None:
            base = base.where(VentaORM.id_venta == codigo.upper())
        total = self._s.scalar(select(func.count()).select_from(base.subquery()))
        filas = self._s.scalars(
            base.order_by(VentaORM.fecha_hora.desc(), VentaORM.id_venta.desc())
            .offset((pagina - 1) * tamano)
            .limit(tamano)
        ).all()
        return [_a_dominio(f) for f in filas], total
