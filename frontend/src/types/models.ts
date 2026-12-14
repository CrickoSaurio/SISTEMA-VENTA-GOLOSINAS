/**
 * Modelos que usa la interfaz. Los services convierten las respuestas de la
 * API (types/api.ts) a estos modelos después de validarlas.
 */

export interface Categoria {
  idCategoria: string;
  nombre: string;
  descripcion?: string;
  requiereRefrigeracion: boolean;
}

export interface CategoriaConConteo extends Categoria {
  cantidadProductos: number;
}

export interface Producto {
  idProducto: string;
  nombre: string;
  idCategoria: string;
  /** Nombre de la categoría tal como lo devuelve la API. */
  nombreCategoria: string;
  precioUnitario: number;
  stockActual: number;
  stockMinimo: number;
  activo: boolean;
  stockBajo: boolean;
}

export type EstadoVenta = 'PENDIENTE' | 'COMPLETADA' | 'ANULADA';

export type EstadoStock =
  | 'DISPONIBLE_OK'
  | 'DISPONIBLE_CON_ALERTA'
  | 'STOCK_INSUFICIENTE'
  | 'PRODUCTO_INACTIVO'
  | 'CANTIDAD_INVALIDA';

export interface DetalleVenta {
  idDetalle: number;
  idProducto: string;
  nombreProducto: string;
  cantidad: number;
  precioAplicado: number;
  subtotalLinea: number;
}

/** Fila del historial: la API no envía las líneas en el listado. */
export interface VentaResumen {
  idVenta: string;
  fechaHora: string;
  estado: EstadoVenta;
  /** Cantidad de productos distintos (líneas). */
  lineas: number;
  unidades: number;
  subtotal: number;
  /** Porcentaje entero: 3 significa 3 %. */
  porcentajeDescuento: number;
  descuentoAplicado: number;
  totalFinal: number;
}

export interface Venta extends VentaResumen {
  fechaConfirmacion?: string;
  fechaAnulacion?: string;
  detalles: DetalleVenta[];
}

export interface CapacidadCatalogo {
  total: number;
  maximo: number;
  disponible: number;
}

export interface ProblemaStockConfirmacion {
  idProducto: string;
  nombreProducto: string;
  solicitadas: number;
  disponibles: number;
}

export interface ResultadoAgregarProducto {
  ok: boolean;
  estadoStock?: EstadoStock;
  venta?: Venta;
  producto?: Producto;
  /** Nombre del producto agregado (viene de la línea de la venta). */
  nombreProducto?: string;
  cantidadAgregada?: number;
  stockRestante?: number;
  cantidadEnVentaPrevia?: number;
  seSumoALineaExistente?: boolean;
  detalleIdAfectado?: number;
  /** Mensaje que devuelve la API (incluye la alerta de stock bajo). */
  mensaje?: string;
  errorCampo?: 'producto' | 'cantidad';
  mensajeError?: string;
}

export interface ResultadoConfirmarVenta {
  ok: boolean;
  venta?: Venta;
  problemasStock?: ProblemaStockConfirmacion[];
}

export type ToastVariant = 'success' | 'warning' | 'error' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  message?: string;
}
