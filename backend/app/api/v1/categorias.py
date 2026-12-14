from typing import Annotated

from fastapi import APIRouter, Path, status

from app.api.deps import Gestor
from app.domain.entidades import Categoria
from app.schemas.categoria import CategoriaCrear, CategoriaDescripcionActualizar, CategoriaSalida
from app.schemas.error import ErrorRespuesta
from app.schemas.tipos import CodigoCategoria

router = APIRouter(prefix="/categorias", tags=["Categorías (CU-01)"])

IdCategoria = Annotated[CodigoCategoria, Path(description="Código de la categoría, por ejemplo CAT-01")]
_ERRORES = {404: {"model": ErrorRespuesta}, 409: {"model": ErrorRespuesta}, 422: {"model": ErrorRespuesta}}


@router.get("", response_model=list[CategoriaSalida], summary="Listar categorías")
def listar(gestor: Gestor) -> list[CategoriaSalida]:
    return [CategoriaSalida.desde(c, n) for c, n in gestor.listar_categorias()]


@router.get("/{id_categoria}", response_model=CategoriaSalida, responses=_ERRORES, summary="Obtener categoría")
def obtener(id_categoria: IdCategoria, gestor: Gestor) -> CategoriaSalida:
    return CategoriaSalida.desde(*gestor.obtener_categoria(id_categoria))


@router.post(
    "", response_model=CategoriaSalida, status_code=status.HTTP_201_CREATED,
    responses=_ERRORES, summary="Registrar categoría (A1, RN-05, RN-10)",
)
def registrar(datos: CategoriaCrear, gestor: Gestor) -> CategoriaSalida:
    categoria = gestor.registrar_categoria(Categoria(
        id_categoria=datos.id_categoria,
        nombre=datos.nombre,
        descripcion=datos.descripcion,
        requiere_refrigeracion=datos.requiere_refrigeracion,
    ))
    return CategoriaSalida.desde(categoria, 0)


@router.patch(
    "/{id_categoria}/descripcion", response_model=CategoriaSalida,
    responses=_ERRORES, summary="Actualizar descripción (A3)",
)
def actualizar_descripcion(
    id_categoria: IdCategoria, datos: CategoriaDescripcionActualizar, gestor: Gestor
) -> CategoriaSalida:
    return CategoriaSalida.desde(*gestor.actualizar_descripcion_categoria(id_categoria, datos.descripcion))
