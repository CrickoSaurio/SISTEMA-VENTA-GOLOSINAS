from typing import Annotated

from fastapi import APIRouter, Path, Query, status

from app.api.deps import Gestor
from app.domain.entidades import Producto
from app.schemas.error import ErrorRespuesta
from app.schemas.producto import (
    CapacidadCatalogo,
    EstadoProductoActualizar,
    PaginaProductos,
    PrecioActualizar,
    ProductoCrear,
    ProductoSalida,
    ReposicionCrear,
)
from app.schemas.tipos import CodigoProducto, Pagina, TamanoPagina
from app.services.gestor_tienda import CAPACIDAD_MAXIMA

router = APIRouter(prefix="/productos", tags=["Productos (CU-01, CU-02)"])

IdProducto = Annotated[CodigoProducto, Path(description="Código del producto, por ejemplo GOL-001")]
_ERRORES = {404: {"model": ErrorRespuesta}, 409: {"model": ErrorRespuesta}, 422: {"model": ErrorRespuesta}}


@router.get("", response_model=PaginaProductos, responses=_ERRORES, summary="Listar o buscar productos (REQ-F02)")
def listar_o_buscar(
    gestor: Gestor,
    criterio: Annotated[
        str | None,
        Query(max_length=100, description="Código exacto o parte del nombre del producto o de la categoría"),
    ] = None,
    pagina: Annotated[Pagina, Query()] = 1,
    tamano: Annotated[TamanoPagina, Query()] = 20,
) -> PaginaProductos:
    if criterio is None:
        filas, total = gestor.listar_productos(pagina, tamano)
    else:
        filas, total = gestor.buscar_por_nombre_o_categoria(criterio, pagina, tamano)
    return PaginaProductos(
        items=[ProductoSalida.desde(p, c) for p, c in filas], total=total, pagina=pagina, tamano=tamano
    )


@router.get("/capacidad", response_model=CapacidadCatalogo, summary="Capacidad del catálogo (RN-01)")
def capacidad(gestor: Gestor) -> CapacidadCatalogo:
    total = gestor.contar_productos()
    return CapacidadCatalogo(total=total, maximo=CAPACIDAD_MAXIMA, disponible=max(CAPACIDAD_MAXIMA - total, 0))


@router.get("/{id_producto}", response_model=ProductoSalida, responses=_ERRORES, summary="Buscar por código")
def buscar_por_codigo(id_producto: IdProducto, gestor: Gestor) -> ProductoSalida:
    return ProductoSalida.desde(*gestor.buscar_por_codigo(id_producto))


@router.post(
    "", response_model=ProductoSalida, status_code=status.HTTP_201_CREATED,
    responses=_ERRORES, summary="Registrar producto (RN-01, RN-05, RN-10, RN-11)",
)
def registrar(datos: ProductoCrear, gestor: Gestor) -> ProductoSalida:
    producto = Producto(
        id_producto=datos.id_producto,
        nombre=datos.nombre,
        id_categoria=datos.id_categoria,
        precio_unitario=datos.precio_unitario,
        stock_actual=datos.stock_actual,
        stock_minimo=datos.stock_minimo,
    )
    return ProductoSalida.desde(*gestor.registrar_producto(producto))


@router.patch("/{id_producto}/precio", response_model=ProductoSalida, responses=_ERRORES, summary="Actualizar precio (A2)")
def actualizar_precio(id_producto: IdProducto, datos: PrecioActualizar, gestor: Gestor) -> ProductoSalida:
    return ProductoSalida.desde(*gestor.actualizar_precio(id_producto, datos.nuevo_precio))


@router.post("/{id_producto}/reposiciones", response_model=ProductoSalida, responses=_ERRORES, summary="Reponer stock (A4)")
def reponer_stock(id_producto: IdProducto, datos: ReposicionCrear, gestor: Gestor) -> ProductoSalida:
    return ProductoSalida.desde(*gestor.reponer_stock(id_producto, datos.cantidad))


@router.patch("/{id_producto}/estado", response_model=ProductoSalida, responses=_ERRORES, summary="Activar o desactivar (A5)")
def cambiar_estado(id_producto: IdProducto, datos: EstadoProductoActualizar, gestor: Gestor) -> ProductoSalida:
    return ProductoSalida.desde(*gestor.cambiar_estado(id_producto, datos.activo))
