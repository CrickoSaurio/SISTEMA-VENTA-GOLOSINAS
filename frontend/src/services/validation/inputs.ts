/**
 * Reglas de validación de datos de entrada. Replican las restricciones del
 * backend (backend/app/schemas/tipos.py) para avisar al usuario antes de
 * enviar la petición. Las páginas las usan para la validación en línea y los
 * services las vuelven a aplicar antes de llamar a la API.
 */
import type { FieldError } from '@/types';
import { ApiError } from '../http/ApiError';

export const LIMITES = {
  codigoCategoria: 20,
  codigoProducto: 30,
  nombreCategoria: 80,
  nombreProducto: 100,
  descripcion: 255,
  precioMaximo: 99_999_999.99,
  stockMaximo: 1_000_000,
  cantidadMaxima: 100_000,
  criterioBusqueda: 100,
} as const;

const PATRON_CODIGO = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const PATRON_CODIGO_VENTA = /^VEN-\d{6}$/;
// eslint-disable-next-line no-control-regex
const CARACTERES_CONTROL = /[\x00-\x1f\x7f]/;

export type Rule<T> = (value: T) => string | undefined;

export function normalizarCodigo(value: string): string {
  return value.trim().toUpperCase();
}

function validarCodigo(value: string, maximo: number): string | undefined {
  const clean = normalizarCodigo(value);
  if (!clean) return 'El código es obligatorio';
  if (clean.length > maximo) return `El código admite como máximo ${maximo} caracteres`;
  if (!PATRON_CODIGO.test(clean)) {
    return 'Usa solo letras, números y guiones (por ejemplo GOL-001)';
  }
  return undefined;
}

function validarNombre(value: string, maximo: number): string | undefined {
  const clean = value.trim();
  if (!clean) return 'El nombre no puede estar vacío';
  if (clean.length > maximo) return `El nombre admite como máximo ${maximo} caracteres`;
  if (CARACTERES_CONTROL.test(clean)) return 'El nombre contiene caracteres no permitidos';
  return undefined;
}

export const reglas = {
  codigoCategoria: ((v) => validarCodigo(v, LIMITES.codigoCategoria)) as Rule<string>,
  codigoProducto: ((v) => validarCodigo(v, LIMITES.codigoProducto)) as Rule<string>,
  nombreCategoria: ((v) => validarNombre(v, LIMITES.nombreCategoria)) as Rule<string>,
  nombreProducto: ((v) => validarNombre(v, LIMITES.nombreProducto)) as Rule<string>,

  descripcion: ((v) => {
    const clean = v.trim();
    if (clean.length > LIMITES.descripcion) {
      return `La descripción admite como máximo ${LIMITES.descripcion} caracteres`;
    }
    if (CARACTERES_CONTROL.test(clean.replace(/[\r\n\t]/g, ' '))) {
      return 'La descripción contiene caracteres no permitidos';
    }
    return undefined;
  }) as Rule<string>,

  categoriaSeleccionada: ((v) => (v ? undefined : 'Selecciona una categoría')) as Rule<string>,

  precio: ((v) => {
    if (Number.isNaN(v)) return 'Ingresa un precio válido, por ejemplo 12,50';
    if (!Number.isFinite(v) || v <= 0) return 'El precio debe ser mayor que 0';
    if (v > LIMITES.precioMaximo) return 'El precio supera el máximo permitido';
    // toFixed(2) redondea; si el número cambia, tenía más de 2 decimales (RN-09).
    if (Number(v.toFixed(2)) !== v) return 'Usa como máximo 2 decimales';
    return undefined;
  }) as Rule<number>,

  stockActual: ((v) => {
    if (!Number.isInteger(v) || v < 0) return 'El stock no puede ser negativo';
    if (v > LIMITES.stockMaximo) return 'El stock supera el máximo permitido';
    return undefined;
  }) as Rule<number>,

  stockMinimo: ((v) => {
    if (!Number.isInteger(v) || v < 0) return 'El stock mínimo no puede ser negativo';
    if (v > LIMITES.stockMaximo) return 'El stock mínimo supera el máximo permitido';
    return undefined;
  }) as Rule<number>,

  cantidadReposicion: ((v) => {
    if (!Number.isInteger(v) || v <= 0) return 'La cantidad debe ser mayor que 0';
    if (v > LIMITES.cantidadMaxima) return 'La cantidad supera el máximo permitido';
    return undefined;
  }) as Rule<number>,

  cantidadVenta: ((v) => {
    if (!Number.isInteger(v) || v <= 0) return 'La cantidad debe ser mayor que 0.';
    if (v > LIMITES.cantidadMaxima) return 'La cantidad supera el máximo permitido.';
    return undefined;
  }) as Rule<number>,

  criterioBusqueda: ((v) => {
    const clean = v.trim();
    if (!clean) return 'Escribe un código, nombre o categoría para buscar.';
    if (clean.length > LIMITES.criterioBusqueda) {
      return `La búsqueda admite como máximo ${LIMITES.criterioBusqueda} caracteres.`;
    }
    return undefined;
  }) as Rule<string>,
};

export function esCodigoVentaCompleto(value: string): boolean {
  return PATRON_CODIGO_VENTA.test(normalizarCodigo(value));
}

export function esCodigoValido(value: string): boolean {
  return PATRON_CODIGO.test(normalizarCodigo(value));
}

/**
 * Aplica varias reglas y lanza un ApiError de validación (sin llamar a la API)
 * si alguna falla. Lo usan los services como última barrera.
 */
export function assertValid(checks: Record<string, string | undefined>): void {
  const fieldErrors: FieldError[] = Object.entries(checks)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([field, message]) => ({ field, message }));
  if (fieldErrors.length > 0) {
    throw new ApiError({
      code: 'VALIDACION',
      status: 422,
      message: fieldErrors[0].message,
      fieldErrors,
    });
  }
}

/** Monto redondeado al centavo, como lo espera la API (RN-09). */
export function aDecimalApi(value: number): number {
  return Number((Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2));
}
