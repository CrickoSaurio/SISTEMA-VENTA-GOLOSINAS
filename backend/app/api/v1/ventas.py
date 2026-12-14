from typing import Annotated

from fastapi import APIRouter, Path, Query, status

from app.api.deps import Gestor
from app.domain.enums import EstadoStock, EstadoVenta
from app.schemas.error import ErrorRespuesta
from app.schemas.tipos import CodigoVenta, Pagina, TamanoPagina
from app.schemas.venta import AgregarDetalleSalida, DetalleCrear, PaginaVentas, VentaResumen, VentaSalida

router = APIRouter(prefix="/ventas", tags=["Ventas (CU-03, CU-04, CU-05)"])

IdVenta = Annotated[CodigoVenta, Path(description="Código de la venta, por ejemplo VEN-000001")]
_ERRORES = {404: {"model": ErrorRespuesta}, 409: {"model": ErrorRespuesta}, 422: {"model": ErrorRespuesta}}


@router.post("", response_model=VentaSalida, status_code=status.HTTP_201_CREATED, summary="Iniciar venta (RN-05)")
def crear(gestor: Gestor) -> VentaSalida:
    return VentaSalida.desde(gestor.crear_venta())


@router.get("", response_model=PaginaVentas, responses=_ERRORES, summary="Historial de ventas")
def listar(
    gestor: Gestor,
    estado: Annotated[EstadoVenta | None, Query()] = None,
    codigo: Annotated[CodigoVenta | None, Query()] = None,
    pagina: Annotated[Pagina, Query()] = 1,
    tamano: Annotated[TamanoPagina, Query()] = 20,
) -> PaginaVentas:
    ventas, total = gestor.listar_ventas(estado, codigo, pagina, tamano)
    return PaginaVentas(items=[VentaResumen.desde(v) for v in ventas], total=total, pagina=pagina, tamano=tamano)


@router.get("/{id_venta}", response_model=VentaSalida, responses=_ERRORES, summary="Obtener venta")
def obtener(id_venta: IdVenta, gestor: Gestor) -> VentaSalida:
    return VentaSalida.desde(gestor.buscar_venta(id_venta))


@router.post(
    "/{id_venta}/detalles", response_model=AgregarDetalleSalida, responses=_ERRORES,
    summary="Agregar producto a la venta (RN-02, RN-03, RN-08)",
)
def agregar_detalle(id_venta: IdVenta, datos: DetalleCrear, gestor: Gestor) -> AgregarDetalleSalida:
    r = gestor.agregar_detalle(id_venta, datos.id_producto, datos.cantidad)
    alerta = r.estado_stock is EstadoStock.DISPONIBLE_CON_ALERTA
    mensaje = (
        f"Producto agregado. Stock bajo: quedarán {r.stock_restante} unidades de "
        f"{datos.id_producto} (mínimo: {r.stock_minimo})."
        if alerta
        else "Producto agregado."
    )
    return AgregarDetalleSalida(
        estado_stock=r.estado_stock, alerta_stock_bajo=alerta, mensaje=mensaje, venta=VentaSalida.desde(r.venta)
    )


@router.post("/{id_venta}/confirmar", response_model=VentaSalida, responses=_ERRORES, summary="Confirmar venta (RN-06)")
def confirmar(id_venta: IdVenta, gestor: Gestor) -> VentaSalida:
    return VentaSalida.desde(gestor.registrar_venta(id_venta))


@router.post("/{id_venta}/anular", response_model=VentaSalida, responses=_ERRORES, summary="Anular venta (RN-07)")
def anular(id_venta: IdVenta, gestor: Gestor) -> VentaSalida:
    return VentaSalida.desde(gestor.anular_venta(id_venta))
