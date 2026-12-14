/**
 * Parsers de respuesta: validan el JSON contra los DTO de types/api.ts.
 * Cada uno devuelve el DTO tipado o lanza ResponseShapeError.
 */
import type {
  AgregarDetalleSalidaDTO,
  CampoInvalidoDTO,
  CapacidadCatalogoDTO,
  CategoriaSalidaDTO,
  DetalleSalidaDTO,
  ErrorRespuestaDTO,
  EstadoStockDTO,
  EstadoVentaDTO,
  LineaSinStockDTO,
  PaginaDTO,
  ProductoSalidaDTO,
  StockNoDisponibleDetalleDTO,
  VentaResumenDTO,
  VentaSalidaDTO,
} from '@/types';
import {
  array,
  boolean,
  dateTime,
  integer,
  nullableDateTime,
  nullableString,
  number,
  object,
  oneOf,
  string,
} from './schema';

const ESTADOS_VENTA: readonly EstadoVentaDTO[] = ['PENDIENTE', 'COMPLETADA', 'ANULADA'];
const ESTADOS_STOCK: readonly EstadoStockDTO[] = [
  'DISPONIBLE_OK',
  'DISPONIBLE_CON_ALERTA',
  'STOCK_INSUFICIENTE',
  'PRODUCTO_INACTIVO',
  'CANTIDAD_INVALIDA',
];

// --- Categorías ---------------------------------------------------------

export function parseCategoria(value: unknown, path = 'categoria'): CategoriaSalidaDTO {
  const o = object(value, path);
  return {
    idCategoria: string(o.idCategoria, `${path}.idCategoria`),
    nombre: string(o.nombre, `${path}.nombre`),
    descripcion: nullableString(o.descripcion, `${path}.descripcion`),
    requiereRefrigeracion: boolean(o.requiereRefrigeracion, `${path}.requiereRefrigeracion`),
    cantidadProductos: integer(o.cantidadProductos, `${path}.cantidadProductos`),
  };
}

export function parseCategorias(value: unknown): CategoriaSalidaDTO[] {
  return array(value, 'categorias', parseCategoria);
}

// --- Productos ----------------------------------------------------------

export function parseProducto(value: unknown, path = 'producto'): ProductoSalidaDTO {
  const o = object(value, path);
  return {
    idProducto: string(o.idProducto, `${path}.idProducto`),
    nombre: string(o.nombre, `${path}.nombre`),
    idCategoria: string(o.idCategoria, `${path}.idCategoria`),
    categoria: string(o.categoria, `${path}.categoria`),
    precioUnitario: number(o.precioUnitario, `${path}.precioUnitario`),
    stockActual: integer(o.stockActual, `${path}.stockActual`),
    stockMinimo: integer(o.stockMinimo, `${path}.stockMinimo`),
    activo: boolean(o.activo, `${path}.activo`),
    stockBajo: boolean(o.stockBajo, `${path}.stockBajo`),
  };
}

export function parsePagina<T>(
  value: unknown,
  item: (v: unknown, p: string) => T,
  path = 'pagina',
): PaginaDTO<T> {
  const o = object(value, path);
  return {
    items: array(o.items, `${path}.items`, item),
    total: integer(o.total, `${path}.total`),
    pagina: integer(o.pagina, `${path}.pagina`),
    tamano: integer(o.tamano, `${path}.tamano`),
  };
}

export function parseCapacidad(value: unknown): CapacidadCatalogoDTO {
  const o = object(value, 'capacidad');
  return {
    total: integer(o.total, 'capacidad.total'),
    maximo: integer(o.maximo, 'capacidad.maximo'),
    disponible: integer(o.disponible, 'capacidad.disponible'),
  };
}

// --- Ventas -------------------------------------------------------------

function parseDetalle(value: unknown, path: string): DetalleSalidaDTO {
  const o = object(value, path);
  return {
    idDetalle: integer(o.idDetalle, `${path}.idDetalle`),
    idProducto: string(o.idProducto, `${path}.idProducto`),
    nombreProducto: string(o.nombreProducto, `${path}.nombreProducto`),
    cantidad: integer(o.cantidad, `${path}.cantidad`),
    precioAplicado: number(o.precioAplicado, `${path}.precioAplicado`),
    subtotalLinea: number(o.subtotalLinea, `${path}.subtotalLinea`),
  };
}

export function parseVenta(value: unknown, path = 'venta'): VentaSalidaDTO {
  const o = object(value, path);
  return {
    idVenta: string(o.idVenta, `${path}.idVenta`),
    fechaHora: dateTime(o.fechaHora, `${path}.fechaHora`),
    estado: oneOf(o.estado, `${path}.estado`, ESTADOS_VENTA),
    detalles: array(o.detalles, `${path}.detalles`, parseDetalle),
    unidades: integer(o.unidades, `${path}.unidades`),
    subtotal: number(o.subtotal, `${path}.subtotal`),
    porcentajeDescuento: number(o.porcentajeDescuento, `${path}.porcentajeDescuento`),
    descuentoAplicado: number(o.descuentoAplicado, `${path}.descuentoAplicado`),
    totalFinal: number(o.totalFinal, `${path}.totalFinal`),
    fechaConfirmacion: nullableDateTime(o.fechaConfirmacion, `${path}.fechaConfirmacion`),
    fechaAnulacion: nullableDateTime(o.fechaAnulacion, `${path}.fechaAnulacion`),
  };
}

export function parseVentaResumen(value: unknown, path = 'venta'): VentaResumenDTO {
  const o = object(value, path);
  return {
    idVenta: string(o.idVenta, `${path}.idVenta`),
    fechaHora: dateTime(o.fechaHora, `${path}.fechaHora`),
    estado: oneOf(o.estado, `${path}.estado`, ESTADOS_VENTA),
    lineas: integer(o.lineas, `${path}.lineas`),
    unidades: integer(o.unidades, `${path}.unidades`),
    subtotal: number(o.subtotal, `${path}.subtotal`),
    porcentajeDescuento: number(o.porcentajeDescuento, `${path}.porcentajeDescuento`),
    descuentoAplicado: number(o.descuentoAplicado, `${path}.descuentoAplicado`),
    totalFinal: number(o.totalFinal, `${path}.totalFinal`),
  };
}

export function parseAgregarDetalle(value: unknown): AgregarDetalleSalidaDTO {
  const o = object(value, 'resultado');
  return {
    estadoStock: oneOf(o.estadoStock, 'resultado.estadoStock', ESTADOS_STOCK),
    alertaStockBajo: boolean(o.alertaStockBajo, 'resultado.alertaStockBajo'),
    mensaje: string(o.mensaje, 'resultado.mensaje'),
    venta: parseVenta(o.venta, 'resultado.venta'),
  };
}

// --- Errores ------------------------------------------------------------

/** Devuelve el cuerpo de error si tiene el formato uniforme del backend; si no, null. */
export function tryParseErrorRespuesta(value: unknown): ErrorRespuestaDTO | null {
  try {
    const o = object(value, 'cuerpo');
    const e = object(o.error, 'error');
    return {
      error: {
        codigo: string(e.codigo, 'error.codigo'),
        mensaje: string(e.mensaje, 'error.mensaje'),
        regla: nullableString(e.regla, 'error.regla'),
        detalles: e.detalles ?? null,
      },
    };
  } catch {
    return null;
  }
}

export function tryParseCamposInvalidos(value: unknown): CampoInvalidoDTO[] {
  try {
    return array(value, 'detalles', (v, p) => {
      const o = object(v, p);
      return {
        campo: string(o.campo, `${p}.campo`),
        mensaje: string(o.mensaje, `${p}.mensaje`),
        tipo: string(o.tipo, `${p}.tipo`),
      };
    });
  } catch {
    return [];
  }
}

export function tryParseStockNoDisponible(value: unknown): StockNoDisponibleDetalleDTO | null {
  try {
    const o = object(value, 'detalles');
    return {
      estadoStock: oneOf(o.estadoStock, 'detalles.estadoStock', ESTADOS_STOCK),
      idProducto: string(o.idProducto, 'detalles.idProducto'),
      stockDisponible: integer(o.stockDisponible, 'detalles.stockDisponible'),
      cantidadAcumulada: integer(o.cantidadAcumulada, 'detalles.cantidadAcumulada'),
    };
  } catch {
    return null;
  }
}

export function tryParseLineasSinStock(value: unknown): LineaSinStockDTO[] {
  try {
    return array(value, 'detalles', (v, p) => {
      const o = object(v, p);
      return {
        idProducto: string(o.idProducto, `${p}.idProducto`),
        nombreProducto: string(o.nombreProducto, `${p}.nombreProducto`),
        cantidadSolicitada: integer(o.cantidadSolicitada, `${p}.cantidadSolicitada`),
        stockDisponible: integer(o.stockDisponible, `${p}.stockDisponible`),
        estadoStock: oneOf(o.estadoStock, `${p}.estadoStock`, ESTADOS_STOCK),
      };
    });
  } catch {
    return [];
  }
}
