from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.modelos import CategoriaORM, ProductoORM
from app.domain.entidades import Categoria


def _a_dominio(fila: CategoriaORM) -> Categoria:
    return Categoria(
        id_categoria=fila.id_categoria,
        nombre=fila.nombre,
        descripcion=fila.descripcion,
        requiere_refrigeracion=fila.requiere_refrigeracion,
    )


class CategoriaRepositorio:
    def __init__(self, sesion: Session) -> None:
        self._s = sesion

    def obtener(self, id_categoria: str) -> Categoria | None:
        fila = self._s.get(CategoriaORM, id_categoria.upper())
        return _a_dominio(fila) if fila else None

    def existe(self, id_categoria: str) -> bool:
        return self._s.get(CategoriaORM, id_categoria.upper()) is not None

    def agregar(self, categoria: Categoria) -> None:
        self._s.add(CategoriaORM(
            id_categoria=categoria.id_categoria,
            nombre=categoria.nombre,
            descripcion=categoria.descripcion,
            requiere_refrigeracion=categoria.requiere_refrigeracion,
        ))
        self._s.flush()

    def actualizar(self, categoria: Categoria) -> None:
        fila = self._s.get(CategoriaORM, categoria.id_categoria)
        fila.descripcion = categoria.descripcion
        self._s.flush()

    def contar_productos(self, id_categoria: str) -> int:
        return self._s.scalar(
            select(func.count()).select_from(ProductoORM).where(ProductoORM.id_categoria == id_categoria)
        )

    def listar_con_conteo(self) -> list[tuple[Categoria, int]]:
        consulta = (
            select(CategoriaORM, func.count(ProductoORM.id_producto))
            .outerjoin(ProductoORM, ProductoORM.id_categoria == CategoriaORM.id_categoria)
            .group_by(CategoriaORM.id_categoria)
            .order_by(CategoriaORM.id_categoria)
        )
        return [(_a_dominio(cat), total) for cat, total in self._s.execute(consulta).all()]
