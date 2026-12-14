import type {
  CapacidadCatalogo,
  Categoria,
  EstadoProductoActualizarDTO,
  PrecioActualizarDTO,
  Producto,
  ProductoCrearDTO,
  ReposicionCrearDTO,
} from '@/types';
import { getCategorias } from './categorias.service';
import { fetchAllPages, http } from './http/client';
import { withFieldMapping } from './http/fieldErrors';
import { toCapacidad, toProducto } from './mappers';
import { parseCapacidad, parsePagina, parseProducto } from './validation/parsers';
import { aDecimalApi, assertValid, normalizarCodigo, reglas } from './validation/inputs';

/** Límite del catálogo (RN-01). La API lo confirma en GET /productos/capacidad. */
export const MAX_PRODUCTOS_CATALOGO = 500;

export interface NuevoProductoInput {
  idProducto: string;
  nombre: string;
  idCategoria: string;
  precioUnitario: number;
  stockActual: number;
  stockMinimo: number;
}

function productoPath(idProducto: string, sufijo = ''): string {
  return `/productos/${encodeURIComponent(normalizarCodigo(idProducto))}${sufijo}`;
}

function ordenarPorCodigo(productos: Producto[]): Producto[] {
  return [...productos].sort((a, b) => a.idProducto.localeCompare(b.idProducto, 'es'));
}

/**
 * GET /productos — todo el catálogo (recorre todas las páginas).
 * Con criterio busca por código exacto o por parte del nombre o de la categoría (REQ-F02).
 */
export async function listarProductos(criterio?: string): Promise<Producto[]> {
  const clean = criterio?.trim() ?? '';
  if (clean) assertValid({ criterio: reglas.criterioBusqueda(clean) });

  const { items } = await fetchAllPages((pagina, tamano) =>
    http.get('/productos', {
      query: { criterio: clean || undefined, pagina, tamano },
      parse: (d) => parsePagina(d, parseProducto),
    }),
  );
  return ordenarPorCodigo(items.map(toProducto));
}

/** GET /productos/capacidad (RN-01) */
export async function getCapacidadCatalogo(): Promise<CapacidadCatalogo> {
  return toCapacidad(await http.get('/productos/capacidad', { parse: parseCapacidad }));
}

/** GET /productos/{id} */
export async function getProducto(idProducto: string): Promise<Producto> {
  return toProducto(await http.get(productoPath(idProducto), { parse: parseProducto }));
}

/** Datos de la pantalla de catálogo: productos (filtrados o no), categorías y capacidad. */
export async function getProductos(query?: string): Promise<{
  productos: Producto[];
  categorias: Categoria[];
  totalCatalogo: number;
  maximoCatalogo: number;
}> {
  const [productos, categorias, capacidad] = await Promise.all([
    listarProductos(query),
    getCategorias(),
    getCapacidadCatalogo(),
  ]);
  return {
    productos,
    categorias,
    totalCatalogo: capacidad.total,
    maximoCatalogo: capacidad.maximo,
  };
}

/** POST /productos (RN-01, RN-05, RN-10, RN-11). El producto se registra activo. */
export async function createProducto(input: NuevoProductoInput): Promise<Producto> {
  assertValid({
    idProducto: reglas.codigoProducto(input.idProducto),
    nombre: reglas.nombreProducto(input.nombre),
    idCategoria: reglas.categoriaSeleccionada(input.idCategoria),
    precioUnitario: reglas.precio(input.precioUnitario),
    stockActual: reglas.stockActual(input.stockActual),
    stockMinimo: reglas.stockMinimo(input.stockMinimo),
  });

  const body: ProductoCrearDTO = {
    idProducto: normalizarCodigo(input.idProducto),
    nombre: input.nombre.trim(),
    idCategoria: normalizarCodigo(input.idCategoria),
    precioUnitario: aDecimalApi(input.precioUnitario),
    stockActual: input.stockActual,
    stockMinimo: input.stockMinimo,
  };
  const data = await withFieldMapping(
    () => http.post('/productos', { body, parse: parseProducto }),
    { CODIGO_DUPLICADO: 'idProducto', CATEGORIA_INEXISTENTE: 'idCategoria' },
  );
  return toProducto(data);
}

/** PATCH /productos/{id}/precio (A2) */
export async function updateProductoPrecio(idProducto: string, nuevoPrecio: number): Promise<Producto> {
  assertValid({ nuevoPrecio: reglas.precio(nuevoPrecio) });
  const body: PrecioActualizarDTO = { nuevoPrecio: aDecimalApi(nuevoPrecio) };
  return toProducto(await http.patch(productoPath(idProducto, '/precio'), { body, parse: parseProducto }));
}

/** POST /productos/{id}/reposiciones (A4) */
export async function reponerProductoStock(idProducto: string, cantidad: number): Promise<Producto> {
  assertValid({ cantidad: reglas.cantidadReposicion(cantidad) });
  const body: ReposicionCrearDTO = { cantidad };
  return toProducto(
    await http.post(productoPath(idProducto, '/reposiciones'), { body, parse: parseProducto }),
  );
}

/** PATCH /productos/{id}/estado (A5) */
export async function toggleProductoActivo(idProducto: string, activo: boolean): Promise<Producto> {
  const body: EstadoProductoActualizarDTO = { activo };
  return toProducto(await http.patch(productoPath(idProducto, '/estado'), { body, parse: parseProducto }));
}
