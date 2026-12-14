import type { ApiErrorCode } from '@/types';
import { ApiError } from './ApiError';

/**
 * Ejecuta la petición y, si falla con alguno de los códigos indicados, asocia
 * el error al campo del formulario correspondiente.
 */
export async function withFieldMapping<T>(
  action: () => Promise<T>,
  map: Partial<Record<ApiErrorCode, string>>,
): Promise<T> {
  try {
    return await action();
  } catch (err) {
    if (err instanceof ApiError && !err.field) {
      const field = map[err.code];
      if (field) throw err.withField(field);
    }
    throw err;
  }
}
