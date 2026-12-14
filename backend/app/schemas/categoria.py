from app.domain.entidades import Categoria
from app.schemas.base import EsquemaEntrada, EsquemaSalida
from app.schemas.tipos import CodigoCategoria, Descripcion, Nombre80


class CategoriaCrear(EsquemaEntrada):
    id_categoria: CodigoCategoria
    nombre: Nombre80
    descripcion: Descripcion | None = None
    requiere_refrigeracion: bool = False


class CategoriaDescripcionActualizar(EsquemaEntrada):
    descripcion: Descripcion | None


class CategoriaSalida(EsquemaSalida):
    id_categoria: str
    nombre: str
    descripcion: str | None
    requiere_refrigeracion: bool
    cantidad_productos: int

    @classmethod
    def desde(cls, categoria: Categoria, cantidad_productos: int) -> "CategoriaSalida":
        return cls(
            id_categoria=categoria.id_categoria,
            nombre=categoria.nombre,
            descripcion=categoria.descripcion,
            requiere_refrigeracion=categoria.requiere_refrigeracion,
            cantidad_productos=cantidad_productos,
        )
