/** Conversión de los DTO de la API a los modelos de la interfaz. */
import type {
  CapacidadCatalogo,
  CapacidadCatalogoDTO,
  CategoriaConConteo,
  CategoriaSalidaDTO,
  DetalleSalidaDTO,
  DetalleVenta,
  Producto,
  ProductoSalidaDTO,
  Venta,
  VentaResumen,
  VentaResumenDTO,
  VentaSalidaDTO,
} from '@/types';
import { roundCurrency } from '@/utils/format';

/** La API envía el descuento como fracción (0.03); la interfaz lo muestra como 3 %. */
function porcentaje(fraccion: number): number {
  return roundCurrency(fraccion * 100);
}

export function toCategoria(dto: CategoriaSalidaDTO): CategoriaConConteo {
  return {
    idCategoria: dto.idCategoria,
    nombre: dto.nombre,
    descripcion: dto.descripcion ?? undefined,
    requiereRefrigeracion: dto.requiereRefrigeracion,
    cantidadProductos: dto.cantidadProductos,
  };
}

export function toProducto(dto: ProductoSalidaDTO): Producto {
  return {
    idProducto: dto.idProducto,
    nombre: dto.nombre,
    idCategoria: dto.idCategoria,
    nombreCategoria: dto.categoria,
    precioUnitario: roundCurrency(dto.precioUnitario),
    stockActual: dto.stockActual,
    stockMinimo: dto.stockMinimo,
    activo: dto.activo,
    stockBajo: dto.stockBajo,
  };
}

export function toCapacidad(dto: CapacidadCatalogoDTO): CapacidadCatalogo {
  return { ...dto };
}

function toDetalle(dto: DetalleSalidaDTO): DetalleVenta {
  return {
    idDetalle: dto.idDetalle,
    idProducto: dto.idProducto,
    nombreProducto: dto.nombreProducto,
    cantidad: dto.cantidad,
    precioAplicado: roundCurrency(dto.precioAplicado),
    subtotalLinea: roundCurrency(dto.subtotalLinea),
  };
}

export function toVenta(dto: VentaSalidaDTO): Venta {
  return {
    idVenta: dto.idVenta,
    fechaHora: dto.fechaHora,
    estado: dto.estado,
    detalles: dto.detalles.map(toDetalle),
    lineas: dto.detalles.length,
    unidades: dto.unidades,
    subtotal: roundCurrency(dto.subtotal),
    porcentajeDescuento: porcentaje(dto.porcentajeDescuento),
    descuentoAplicado: roundCurrency(dto.descuentoAplicado),
    totalFinal: roundCurrency(dto.totalFinal),
    fechaConfirmacion: dto.fechaConfirmacion ?? undefined,
    fechaAnulacion: dto.fechaAnulacion ?? undefined,
  };
}

export function toVentaResumen(dto: VentaResumenDTO): VentaResumen {
  return {
    idVenta: dto.idVenta,
    fechaHora: dto.fechaHora,
    estado: dto.estado,
    lineas: dto.lineas,
    unidades: dto.unidades,
    subtotal: roundCurrency(dto.subtotal),
    porcentajeDescuento: porcentaje(dto.porcentajeDescuento),
    descuentoAplicado: roundCurrency(dto.descuentoAplicado),
    totalFinal: roundCurrency(dto.totalFinal),
  };
}
