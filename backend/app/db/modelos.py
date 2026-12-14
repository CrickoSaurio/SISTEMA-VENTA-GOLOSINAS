"""Modelos ORM que corresponden a las tablas de db/01_esquema.sql.

El esquema lo crea el script SQL (con sus restricciones y triggers);
estos modelos no se usan para crear tablas.
"""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import Enum as SAEnum
from sqlalchemy import FetchedValue, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.domain.enums import EstadoVenta

ESQUEMA = "golosinas"


class Base(DeclarativeBase):
    pass


class CategoriaORM(Base):
    __tablename__ = "categoria"
    __table_args__ = {"schema": ESQUEMA}

    id_categoria: Mapped[str] = mapped_column(String(20), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80))
    descripcion: Mapped[str | None] = mapped_column(String(255))
    requiere_refrigeracion: Mapped[bool] = mapped_column(default=False)
    creado_en: Mapped[datetime] = mapped_column(server_default=FetchedValue())


class ProductoORM(Base):
    __tablename__ = "producto"
    __table_args__ = {"schema": ESQUEMA}

    id_producto: Mapped[str] = mapped_column(String(30), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(100))
    id_categoria: Mapped[str] = mapped_column(String(20), ForeignKey(f"{ESQUEMA}.categoria.id_categoria"))
    precio_unitario: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    stock_actual: Mapped[int] = mapped_column(Integer)
    stock_minimo: Mapped[int] = mapped_column(Integer)
    activo: Mapped[bool] = mapped_column(default=True)
    creado_en: Mapped[datetime] = mapped_column(server_default=FetchedValue())
    actualizado_en: Mapped[datetime] = mapped_column(server_default=FetchedValue(), server_onupdate=FetchedValue())

    categoria: Mapped[CategoriaORM] = relationship(lazy="joined")


class VentaORM(Base):
    __tablename__ = "venta"
    __table_args__ = {"schema": ESQUEMA}

    # El código lo genera la base con la secuencia seq_venta (RN-05)
    id_venta: Mapped[str] = mapped_column(String(20), primary_key=True, server_default=FetchedValue())
    fecha_hora: Mapped[datetime] = mapped_column(server_default=FetchedValue())
    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"))
    porcentaje_descuento: Mapped[Decimal] = mapped_column(Numeric(4, 2), default=Decimal("0.00"))
    descuento_aplicado: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"))
    total_final: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0.00"))
    estado: Mapped[EstadoVenta] = mapped_column(
        SAEnum(
            EstadoVenta,
            name="estado_venta",
            schema=ESQUEMA,
            create_type=False,
            values_callable=lambda e: [m.value for m in e],
        ),
        default=EstadoVenta.PENDIENTE,
    )
    fecha_confirmacion: Mapped[datetime | None]
    fecha_anulacion: Mapped[datetime | None]

    detalles: Mapped[list["DetalleVentaORM"]] = relationship(
        back_populates="venta",
        order_by="DetalleVentaORM.id_detalle",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class DetalleVentaORM(Base):
    __tablename__ = "detalle_venta"
    __table_args__ = {"schema": ESQUEMA}

    id_venta: Mapped[str] = mapped_column(String(20), ForeignKey(f"{ESQUEMA}.venta.id_venta"), primary_key=True)
    id_detalle: Mapped[int] = mapped_column(Integer, primary_key=True)
    id_producto: Mapped[str] = mapped_column(String(30), ForeignKey(f"{ESQUEMA}.producto.id_producto"))
    cantidad: Mapped[int] = mapped_column(Integer)
    precio_aplicado: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    subtotal_linea: Mapped[Decimal] = mapped_column(Numeric(12, 2))

    venta: Mapped[VentaORM] = relationship(back_populates="detalles")
    producto: Mapped[ProductoORM] = relationship(lazy="joined")
