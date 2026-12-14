import type { ApiErrorCode, FieldError } from '@/types';

/**
 * Error único que lanzan los services. Las páginas no ven respuestas HTTP:
 * solo este error, con un código estable y un mensaje listo para mostrar.
 */
export class ApiError extends Error {
  /** Código del backend (CODIGO_DUPLICADO, VALIDACION…) o del cliente (ERROR_RED…). */
  readonly code: ApiErrorCode;
  /** Estado HTTP; 0 si no hubo respuesta del servidor. */
  readonly status: number;
  /** Regla de negocio que originó el error (RN-05, RN-08…), si la hay. */
  readonly rule?: string;
  /** Primer campo inválido, en el nombre que usa el formulario (idProducto, nombre…). */
  readonly field?: string;
  /** Todos los campos inválidos, ya traducidos. */
  readonly fieldErrors: FieldError[];
  /** Detalles crudos del backend, para los casos que los necesitan. */
  readonly details: unknown;

  constructor(params: {
    code: ApiErrorCode;
    message: string;
    status?: number;
    rule?: string | null;
    fieldErrors?: FieldError[];
    field?: string;
    details?: unknown;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.code = params.code;
    this.status = params.status ?? 0;
    this.rule = params.rule ?? undefined;
    this.fieldErrors = params.fieldErrors ?? [];
    this.field = params.field ?? this.fieldErrors[0]?.field;
    this.details = params.details;
  }

  /**
   * Devuelve una copia del error asociada a un campo del formulario. Sirve
   * para errores de negocio (por ejemplo CODIGO_DUPLICADO) que el backend
   * no vincula a ningún campo.
   */
  withField(field: string): ApiError {
    return new ApiError({
      code: this.code,
      status: this.status,
      message: this.message,
      rule: this.rule,
      fieldErrors: [{ field, message: this.message }, ...this.fieldErrors],
      field,
      details: this.details,
    });
  }

  /** No hubo respuesta: servidor caído, sin red, CORS o tiempo agotado. */
  get isConnectionError(): boolean {
    return this.code === 'ERROR_RED' || this.code === 'TIEMPO_AGOTADO' || this.code === 'BD_NO_DISPONIBLE';
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isValidation(): boolean {
    return this.status === 422;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
