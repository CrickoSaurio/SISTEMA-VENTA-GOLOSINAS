/**
 * Validadores mínimos para comprobar en tiempo de ejecución que la respuesta
 * de la API tiene la forma que declaran los tipos de types/api.ts. Si algo no
 * coincide se lanza ResponseShapeError, que el cliente HTTP convierte en un
 * ApiError con código RESPUESTA_INVALIDA.
 */

export class ResponseShapeError extends Error {
  constructor(path: string, expected: string, received: unknown) {
    const kind = received === null ? 'null' : Array.isArray(received) ? 'array' : typeof received;
    super(`Respuesta inválida en "${path}": se esperaba ${expected} y llegó ${kind}.`);
    this.name = 'ResponseShapeError';
  }
}

export type Obj = Record<string, unknown>;

export function object(value: unknown, path: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ResponseShapeError(path, 'un objeto', value);
  }
  return value as Obj;
}

export function array<T>(value: unknown, path: string, item: (v: unknown, p: string) => T): T[] {
  if (!Array.isArray(value)) {
    throw new ResponseShapeError(path, 'una lista', value);
  }
  return value.map((v, i) => item(v, `${path}[${i}]`));
}

export function string(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new ResponseShapeError(path, 'un texto', value);
  return value;
}

export function nullableString(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  return string(value, path);
}

export function number(value: unknown, path: string): number {
  // Los montos pueden llegar como número o como texto decimal ("12.50").
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ResponseShapeError(path, 'un número', value);
  }
  return value;
}

export function integer(value: unknown, path: string): number {
  const n = number(value, path);
  if (!Number.isInteger(n)) throw new ResponseShapeError(path, 'un número entero', value);
  return n;
}

export function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new ResponseShapeError(path, 'un booleano', value);
  return value;
}

export function oneOf<T extends string>(value: unknown, path: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new ResponseShapeError(path, `uno de ${allowed.join(', ')}`, value);
  }
  return value as T;
}

/** Fecha ISO 8601 válida. */
export function dateTime(value: unknown, path: string): string {
  const s = string(value, path);
  if (Number.isNaN(new Date(s).getTime())) {
    throw new ResponseShapeError(path, 'una fecha ISO 8601', value);
  }
  return s;
}

export function nullableDateTime(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  return dateTime(value, path);
}
