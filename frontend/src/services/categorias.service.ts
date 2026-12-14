import type { CategoriaConConteo, CategoriaCrearDTO, CategoriaDescripcionActualizarDTO } from '@/types';
import { http } from './http/client';
import { withFieldMapping } from './http/fieldErrors';
import { toCategoria } from './mappers';
import { parseCategoria, parseCategorias } from './validation/parsers';
import { assertValid, normalizarCodigo, reglas } from './validation/inputs';

export interface NuevaCategoriaInput {
  idCategoria: string;
  nombre: string;
  descripcion?: string;
  requiereRefrigeracion: boolean;
}

/** GET /categorias — ordenadas por código. */
export async function getCategorias(): Promise<CategoriaConConteo[]> {
  const data = await http.get('/categorias', { parse: parseCategorias });
  return data
    .map(toCategoria)
    .sort((a, b) => a.idCategoria.localeCompare(b.idCategoria, 'es'));
}

/** GET /categorias/{id} */
export async function getCategoria(idCategoria: string): Promise<CategoriaConConteo> {
  const data = await http.get(`/categorias/${encodeURIComponent(normalizarCodigo(idCategoria))}`, {
    parse: parseCategoria,
  });
  return toCategoria(data);
}

/** POST /categorias (A1, RN-05, RN-10) */
export async function createCategoria(input: NuevaCategoriaInput): Promise<CategoriaConConteo> {
  const descripcion = input.descripcion?.trim() ?? '';
  assertValid({
    idCategoria: reglas.codigoCategoria(input.idCategoria),
    nombre: reglas.nombreCategoria(input.nombre),
    descripcion: reglas.descripcion(descripcion),
  });

  const body: CategoriaCrearDTO = {
    idCategoria: normalizarCodigo(input.idCategoria),
    nombre: input.nombre.trim(),
    descripcion: descripcion || null,
    requiereRefrigeracion: input.requiereRefrigeracion,
  };
  const data = await withFieldMapping(
    () => http.post('/categorias', { body, parse: parseCategoria }),
    { CODIGO_DUPLICADO: 'idCategoria' },
  );
  return toCategoria(data);
}

/** PATCH /categorias/{id}/descripcion (A3). Una descripción vacía la elimina. */
export async function updateCategoriaDescripcion(
  idCategoria: string,
  descripcion: string,
): Promise<CategoriaConConteo> {
  const clean = descripcion.trim();
  assertValid({ descripcion: reglas.descripcion(clean) });

  const body: CategoriaDescripcionActualizarDTO = { descripcion: clean || null };
  const data = await http.patch(
    `/categorias/${encodeURIComponent(normalizarCodigo(idCategoria))}/descripcion`,
    { body, parse: parseCategoria },
  );
  return toCategoria(data);
}
