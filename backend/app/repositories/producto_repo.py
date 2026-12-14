from collections.abc import Iterable

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.db.modelos import CategoriaORM, ProductoORM
from app.domain.entidades import Producto


def a_dominio(fila: ProductoORM) -> Producto:
    return Producto(
        id_producto=fila.id_producto,
        nombre=fila.nombre,
        id_categoria=fila.id_categoria,
        precio_unitario=fila.precio_unitario,
        stock_actual=fila.stock_actual,
        stock_minimo=fila.stock_minimo,
        activo=fila.activo,
    )


def escapar_like(texto: str) -> str:
    """Escapa los comodines de LIKE para buscar el texto de forma literal."""
    return texto.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class ProductoRepositorio:
    def __init__(self, sesion: Session) -> None:
        self._s = sesion

    def contar(self) -> int:
        return self._s.scalar(select(func.count()).select_from(ProductoORM))

    def obtener(self, id_producto: str, *, bloquear: bool = False) -> Producto | None:
        consulta = select(ProductoORM).where(ProductoORM.id_producto == id_producto.upper())
        if bloquear:
            # populate_existing: si la fila ya estaba en la sesión, se reemplaza
            # con lo leído bajo el bloqueo en lugar de conservar el valor anterior.
            consulta = consulta.with_for_update(of=ProductoORM).execution_options(populate_existing=True)
        fila = self._s.scalars(consulta).first()
        return a_dominio(fila) if fila else None

    def obtener_con_categoria(self, id_producto: str) -> tuple[Producto, str] | None:
        fila = self._s.get(ProductoORM, id_producto.upper())
        return (a_dominio(fila), fila.categoria.nombre) if fila else None

    def bloquear_varios(self, ids: Iterable[str]) -> None:
        """Bloquea las filas en orden de código para evitar interbloqueos."""
        ids_ordenados = sorted(set(ids))
        if ids_ordenados:
            self._s.execute(
                select(ProductoORM.id_producto)
                .where(ProductoORM.id_producto.in_(ids_ordenados))
                .order_by(ProductoORM.id_producto)
                .with_for_update()
            ).all()

    def agregar(self, producto: Producto) -> None:
        self._s.add(ProductoORM(
            id_producto=producto.id_producto,
            nombre=producto.nombre,
            id_categoria=producto.id_categoria,
            precio_unitario=producto.precio_unitario,
            stock_actual=producto.stock_actual,
            stock_minimo=producto.stock_minimo,
            activo=producto.activo,
        ))
        self._s.flush()

    def actualizar(self, producto: Producto) -> None:
        fila = self._s.get(ProductoORM, producto.id_producto)
        fila.precio_unitario = producto.precio_unitario
        fila.stock_actual = producto.stock_actual
        fila.stock_minimo = producto.stock_minimo
        fila.activo = producto.activo
        self._s.flush()

    def _pagina(self, condicion, pagina: int, tamano: int) -> tuple[list[tuple[Producto, str]], int]:
        base = select(ProductoORM).join(CategoriaORM)
        if condicion is not None:
            base = base.where(condicion)
        total = self._s.scalar(select(func.count()).select_from(base.subquery()))
        filas = self._s.scalars(
            base.order_by(ProductoORM.id_producto).offset((pagina - 1) * tamano).limit(tamano)
        ).unique().all()
        return [(a_dominio(f), f.categoria.nombre) for f in filas], total

    def listar(self, pagina: int, tamano: int) -> tuple[list[tuple[Producto, str]], int]:
        return self._pagina(None, pagina, tamano)

    def buscar_por_nombre_o_categoria(
        self, criterio: str, pagina: int, tamano: int
    ) -> tuple[list[tuple[Producto, str]], int]:
        """Código exacto o coincidencia parcial de nombre o categoría, sin distinguir mayúsculas.

        El criterio viaja como parámetro enlazado y sus comodines se escapan.
        """
        patron = f"%{escapar_like(criterio)}%"
        condicion = or_(
            ProductoORM.id_producto == criterio.upper(),
            ProductoORM.nombre.ilike(patron, escape="\\"),
            CategoriaORM.nombre.ilike(patron, escape="\\"),
        )
        return self._pagina(condicion, pagina, tamano)
