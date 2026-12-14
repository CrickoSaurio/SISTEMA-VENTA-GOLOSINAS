/**
 * Contratos (DTO) de la API REST tal como los define el backend en
 * opeapi.json. Todos los nombres viajan en camelCase y los montos como número
 * JSON con dos decimales. Estos tipos solo describen lo que llega o sale por la
 * red: la interfaz usa los modelos de `models.ts`, a los que se llega a través
 * de los validadores de `services/validation`.
 */

export type EstadoVentaDTO = 'PENDIENTE' | 'COMPLETADA' | 'ANULADA';

export type EstadoStockDTO =
  | 'DISPONIBLE_OK'
  | 'DISPONIBLE_CON_ALERTA'
  | 'STOCK_INSUFICIENTE'
  | 'PRODUCTO_INACTIVO'
  | 'CANTIDAD_INVALIDA';

// --- Categorías ---------------------------------------------------------

export interface CategoriaSalidaDTO {
  idCategoria: string;
  nombre: string;
  descripcion: string | null;
  requiereRefrigeracion: boolean;
  cantidadProductos: number;
}

export interface CategoriaCrearDTO {
  idCategoria: string;
  nombre: string;
  descripcion?: string | null;
  requiereRefrigeracion?: boolean;
}

export interface CategoriaDescripcionActualizarDTO {
  descripcion: string | null;
}

// --- Productos ----------------------------------------------------------

export interface ProductoSalidaDTO {
  idProducto: string;
  nombre: string;
  idCategoria: string;
  categoria: string;
  precioUnitario: number;
  stockActual: number;
  stockMinimo: number;
  activo: boolean;
  stockBajo: boolean;
}

export interface ProductoCrearDTO {
  idProducto: string;
  nombre: string;
  idCategoria: string;
  /** Número con hasta 2 decimales, por ejemplo 12.5. */
  precioUnitario: number;
  stockActual: number;
  stockMinimo: number;
}

export interface PrecioActualizarDTO {
  /** Número con hasta 2 decimales, por ejemplo 12.5. */
  nuevoPrecio: number;
}

export interface ReposicionCrearDTO {
  cantidad: number;
}

export interface EstadoProductoActualizarDTO {
  activo: boolean;
}

export interface CapacidadCatalogoDTO {
  total: number;
  maximo: number;
  disponible: number;
}

export interface PaginaDTO<T> {
  items: T[];
  total: number;
  pagina: number;
  tamano: number;
}

export type PaginaProductosDTO = PaginaDTO<ProductoSalidaDTO>;

// --- Ventas -------------------------------------------------------------

export interface DetalleSalidaDTO {
  idDetalle: number;
  idProducto: string;
  nombreProducto: string;
  cantidad: number;
  precioAplicado: number;
  subtotalLinea: number;
}

export interface VentaSalidaDTO {
  idVenta: string;
  fechaHora: string;
  estado: EstadoVentaDTO;
  detalles: DetalleSalidaDTO[];
  unidades: number;
  subtotal: number;
  /** Fracción: 0.03 equivale a 3 %. */
  porcentajeDescuento: number;
  descuentoAplicado: number;
  totalFinal: number;
  fechaConfirmacion: string | null;
  fechaAnulacion: string | null;
}

export interface VentaResumenDTO {
  idVenta: string;
  fechaHora: string;
  estado: EstadoVentaDTO;
  lineas: number;
  unidades: number;
  subtotal: number;
  porcentajeDescuento: number;
  descuentoAplicado: number;
  totalFinal: number;
}

export type PaginaVentasDTO = PaginaDTO<VentaResumenDTO>;

export interface DetalleCrearDTO {
  idProducto: string;
  cantidad: number;
}

export interface AgregarDetalleSalidaDTO {
  estadoStock: EstadoStockDTO;
  alertaStockBajo: boolean;
  mensaje: string;
  venta: VentaSalidaDTO;
}

// --- Errores ------------------------------------------------------------

/** Un campo rechazado por la validación de entrada (código VALIDACION). */
export interface CampoInvalidoDTO {
  campo: string;
  mensaje: string;
  tipo: string;
}

/** Detalle de STOCK_NO_DISPONIBLE al agregar un producto (RN-08). */
export interface StockNoDisponibleDetalleDTO {
  estadoStock: EstadoStockDTO;
  idProducto: string;
  stockDisponible: number;
  cantidadAcumulada: number;
}

/** Cada línea de STOCK_INSUFICIENTE_AL_CONFIRMAR (RN-06). */
export interface LineaSinStockDTO {
  idProducto: string;
  nombreProducto: string;
  cantidadSolicitada: number;
  stockDisponible: number;
  estadoStock: EstadoStockDTO;
}

export interface ErrorDetalleDTO {
  codigo: string;
  mensaje: string;
  regla: string | null;
  detalles: unknown;
}

export interface ErrorRespuestaDTO {
  error: ErrorDetalleDTO;
}
