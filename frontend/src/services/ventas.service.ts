import type {
  DetalleCrearDTO,
  EstadoVenta,
  ProblemaStockConfirmacion,
  Producto,
  ResultadoAgregarProducto,
  ResultadoConfirmarVenta,
  Venta,
  VentaResumen,
} from '@/types';
import { ApiError } from './http/ApiError';
import { fetchAllPages, http } from './http/client';
import { toVenta, toVentaResumen } from './mappers';
import { listarProductos } from './productos.service';
import {
  parseAgregarDetalle,
  parsePagina,
  parseVenta,
  parseVentaResumen,
  tryParseLineasSinStock,
  tryParseStockNoDisponible,
} from './validation/parsers';
import { esCodigoValido, normalizarCodigo, reglas } from './validation/inputs';

const VENTA_EN_CURSO_KEY = 'golosinas-pos:venta-en-curso';

function ventaPath(idVenta: string, sufijo = ''): string {
  return `/ventas/${encodeURIComponent(normalizarCodigo(idVenta))}${sufijo}`;
}

// --- Venta en curso (se recuerda en el navegador) ------------------------

function leerVentaEnCursoId(): string | null {
  try {
    return localStorage.getItem(VENTA_EN_CURSO_KEY);
  } catch {
    return null;
  }
}

function guardarVentaEnCursoId(idVenta: string | null): void {
  try {
    if (idVenta) localStorage.setItem(VENTA_EN_CURSO_KEY, idVenta);
    else localStorage.removeItem(VENTA_EN_CURSO_KEY);
  } catch {
    // Sin almacenamiento local la venta en curso se recupera desde la API.
  }
}

/**
 * Busca la venta PENDIENTE con la que trabajar: primero la que se inició en
 * este navegador y, si ya no está pendiente, la pendiente más reciente.
 */
async function buscarVentaEnCurso(): Promise<Venta | null> {
  const guardada = leerVentaEnCursoId();
  if (guardada) {
    try {
      const venta = await getVenta(guardada);
      if (venta.estado === 'PENDIENTE') return venta;
    } catch (err) {
      if (!(err instanceof ApiError) || !err.isNotFound) throw err;
    }
    guardarVentaEnCursoId(null);
  }

  const pagina = await http.get('/ventas', {
    query: { estado: 'PENDIENTE', pagina: 1, tamano: 1 },
    parse: (d) => parsePagina(d, parseVentaResumen),
  });
  const ultima = pagina.items[0];
  if (!ultima) return null;

  const venta = await getVenta(ultima.idVenta);
  guardarVentaEnCursoId(venta.idVenta);
  return venta;
}

// --- Consultas ----------------------------------------------------------

/** GET /ventas/{id} — venta con sus líneas. */
export async function getVenta(idVenta: string): Promise<Venta> {
  return toVenta(await http.get(ventaPath(idVenta), { parse: parseVenta }));
}

/** Datos de la pantalla Punto de venta. */
export async function getEstadoPuntoDeVenta(): Promise<{
  ventaEnCurso: Venta | null;
  productos: Producto[];
}> {
  const [ventaEnCurso, productos] = await Promise.all([buscarVentaEnCurso(), listarProductos()]);
  return { ventaEnCurso, productos };
}

/**
 * Historial (GET /ventas): las ventas COMPLETADAS y ANULADAS, de la más
 * reciente a la más antigua. Las pendientes son ventas en curso y se
 * gestionan desde el punto de venta.
 *
 * Se descarga una sola vez; los filtros se aplican en memoria con
 * `filtrarVentas`, así escribir en el buscador no genera peticiones.
 */
export async function getHistorialVentas(): Promise<VentaResumen[]> {
  const { items } = await fetchAllPages((pagina, tamano) =>
    http.get('/ventas', {
      query: { pagina, tamano },
      parse: (d) => parsePagina(d, parseVentaResumen),
    }),
  );

  return items
    .map(toVentaResumen)
    .filter((v) => v.estado !== 'PENDIENTE')
    .sort((a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime());
}

/** Filtra el historial por estado y por coincidencia parcial del código. */
export function filtrarVentas(
  ventas: VentaResumen[],
  filtros: { codigo?: string; estado?: 'TODAS' | EstadoVenta },
): VentaResumen[] {
  const codigo = filtros.codigo?.trim().toUpperCase() ?? '';
  const estado = filtros.estado ?? 'TODAS';
  if (!codigo && estado === 'TODAS') return ventas;

  return ventas.filter((v) => {
    if (estado !== 'TODAS' && v.estado !== estado) return false;
    if (codigo && !v.idVenta.toUpperCase().includes(codigo)) return false;
    return true;
  });
}

// --- Operaciones --------------------------------------------------------

/** POST /ventas — inicia una venta PENDIENTE (RN-05). */
export async function iniciarVenta(): Promise<Venta> {
  const venta = toVenta(await http.post('/ventas', { parse: parseVenta }));
  guardarVentaEnCursoId(venta.idVenta);
  return venta;
}

/** Encuentra en el catálogo el producto por código exacto o por nombre exacto. */
export function resolverProducto(termino: string, catalogo: Producto[]): Producto | undefined {
  const upper = termino.trim().toUpperCase();
  const lower = termino.trim().toLowerCase();
  return (
    catalogo.find((p) => p.idProducto.toUpperCase() === upper) ??
    catalogo.find((p) => p.nombre.toLowerCase() === lower)
  );
}

/**
 * POST /ventas/{id}/detalles (RN-02, RN-03, RN-08).
 * Los rechazos esperables (producto inexistente o inactivo, stock
 * insuficiente, cantidad inválida) no se lanzan: se devuelven con ok=false y
 * el campo del formulario al que corresponden.
 */
export async function agregarProductoAVenta(
  venta: Venta,
  codigoONombre: string,
  cantidad: number,
  catalogo: Producto[] = [],
): Promise<ResultadoAgregarProducto> {
  const termino = codigoONombre.trim();
  const producto = resolverProducto(termino, catalogo);
  const idProducto = producto?.idProducto ?? normalizarCodigo(termino);

  const noExiste: ResultadoAgregarProducto = {
    ok: false,
    errorCampo: 'producto',
    mensajeError: `No existe un producto con el código ${idProducto || 'ingresado'}.`,
  };

  if (!idProducto || !esCodigoValido(idProducto)) return noExiste;

  const errorCantidad = reglas.cantidadVenta(cantidad);
  if (errorCantidad) {
    return {
      ok: false,
      estadoStock: 'CANTIDAD_INVALIDA',
      producto,
      errorCampo: 'cantidad',
      mensajeError: errorCantidad,
    };
  }

  const lineaPrevia = venta.detalles.find((d) => d.idProducto === idProducto);
  const cantidadEnVentaPrevia = lineaPrevia?.cantidad ?? 0;

  try {
    const body: DetalleCrearDTO = { idProducto, cantidad };
    const res = await http.post(ventaPath(venta.idVenta, '/detalles'), {
      body,
      parse: parseAgregarDetalle,
    });
    const ventaActualizada = toVenta(res.venta);
    const linea = ventaActualizada.detalles.find((d) => d.idProducto === idProducto);
    const cantidadTotal = cantidadEnVentaPrevia + cantidad;

    return {
      ok: true,
      estadoStock: res.estadoStock,
      venta: ventaActualizada,
      producto,
      nombreProducto: linea?.nombreProducto ?? producto?.nombre ?? idProducto,
      cantidadAgregada: cantidad,
      stockRestante: producto ? producto.stockActual - cantidadTotal : undefined,
      cantidadEnVentaPrevia,
      seSumoALineaExistente: Boolean(lineaPrevia),
      detalleIdAfectado: linea?.idDetalle,
      mensaje: res.mensaje,
    };
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;

    if (err.code === 'PRODUCTO_NO_ENCONTRADO') {
      return { ...noExiste, mensajeError: err.message };
    }

    if (err.code === 'STOCK_NO_DISPONIBLE') {
      const detalle = tryParseStockNoDisponible(err.details);
      const estadoStock = detalle?.estadoStock;
      if (estadoStock === 'PRODUCTO_INACTIVO') {
        return {
          ok: false,
          estadoStock,
          producto,
          errorCampo: 'producto',
          mensajeError: producto
            ? `${producto.idProducto} · ${producto.nombre} está inactivo y no puede venderse.`
            : err.message,
        };
      }
      if (estadoStock === 'STOCK_INSUFICIENTE' && detalle) {
        return {
          ok: false,
          estadoStock,
          producto,
          cantidadEnVentaPrevia,
          errorCampo: 'cantidad',
          mensajeError:
            cantidadEnVentaPrevia > 0
              ? `Stock insuficiente: hay ${detalle.stockDisponible} unidades disponibles y la venta ya tiene ${cantidadEnVentaPrevia} de este producto.`
              : `Stock insuficiente: hay ${detalle.stockDisponible} unidades disponibles.`,
        };
      }
      return { ok: false, estadoStock, producto, errorCampo: 'cantidad', mensajeError: err.message };
    }

    if (err.code === 'VALIDACION') {
      if (err.field === 'cantidad') {
        return { ok: false, producto, errorCampo: 'cantidad', mensajeError: err.message };
      }
      if (err.field === 'idProducto') return noExiste;
    }

    throw err;
  }
}

function toProblemas(detalles: unknown): ProblemaStockConfirmacion[] {
  return tryParseLineasSinStock(detalles).map((l) => ({
    idProducto: l.idProducto,
    nombreProducto: l.nombreProducto,
    solicitadas: l.cantidadSolicitada,
    disponibles: l.stockDisponible,
  }));
}

/**
 * POST /ventas/{id}/confirmar (RN-06). Si alguna línea ya no tiene stock la
 * venta sigue pendiente y se devuelven los problemas con ok=false.
 */
export async function confirmarVenta(idVenta: string): Promise<ResultadoConfirmarVenta> {
  try {
    const venta = toVenta(await http.post(ventaPath(idVenta, '/confirmar'), { parse: parseVenta }));
    if (leerVentaEnCursoId() === venta.idVenta) guardarVentaEnCursoId(null);
    return { ok: true, venta };
  } catch (err) {
    if (err instanceof ApiError && err.code === 'STOCK_INSUFICIENTE_AL_CONFIRMAR') {
      const problemasStock = toProblemas(err.details);
      if (problemasStock.length > 0) return { ok: false, problemasStock };
    }
    throw err;
  }
}

/**
 * POST /ventas/{id}/anular (RN-07). Si la venta estaba COMPLETADA el backend
 * repone el stock; si estaba PENDIENTE solo cambia su estado.
 */
export async function anularVenta(idVenta: string): Promise<Venta> {
  const venta = toVenta(await http.post(ventaPath(idVenta, '/anular'), { parse: parseVenta }));
  if (leerVentaEnCursoId() === venta.idVenta) guardarVentaEnCursoId(null);
  return venta;
}
