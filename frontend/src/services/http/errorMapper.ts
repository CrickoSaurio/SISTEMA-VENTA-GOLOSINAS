import type { ApiErrorCode, FieldError } from '@/types';
import { tryParseCamposInvalidos, tryParseErrorRespuesta } from '../validation/parsers';
import { ApiError } from './ApiError';

const KNOWN_CODES: readonly ApiErrorCode[] = [
  'NO_ENCONTRADO',
  'CATEGORIA_NO_ENCONTRADA',
  'PRODUCTO_NO_ENCONTRADO',
  'VENTA_NO_ENCONTRADA',
  'RUTA_NO_ENCONTRADA',
  'VALIDACION',
  'DATO_INVALIDO',
  'REGLA_NEGOCIO',
  'CODIGO_DUPLICADO',
  'CATALOGO_LLENO',
  'CATEGORIA_INEXISTENTE',
  'ESTADO_VENTA_INVALIDO',
  'VENTA_SIN_LINEAS',
  'STOCK_NO_DISPONIBLE',
  'STOCK_INSUFICIENTE_AL_CONFIRMAR',
  'METODO_NO_PERMITIDO',
  'BD_NO_DISPONIBLE',
  'ERROR_INTERNO',
  'HTTP',
];

/** Mensajes en español para los tipos de error de validación de Pydantic. */
const VALIDATION_MESSAGES: Record<string, string> = {
  missing: 'El campo es obligatorio.',
  extra_forbidden: 'Campo no permitido.',
  string_too_short: 'El campo no puede estar vacío.',
  string_too_long: 'El texto supera la longitud máxima permitida.',
  string_type: 'Se esperaba un texto.',
  string_pattern_mismatch: 'El formato no es válido.',
  int_type: 'Se esperaba un número entero.',
  int_parsing: 'Se esperaba un número entero.',
  bool_type: 'Se esperaba verdadero o falso.',
  greater_than: 'El valor debe ser mayor que 0.',
  greater_than_equal: 'El valor no puede ser negativo.',
  less_than_equal: 'El valor supera el máximo permitido.',
  decimal_max_places: 'Usa como máximo 2 decimales.',
  decimal_max_digits: 'El número tiene demasiados dígitos.',
  json_invalid: 'El cuerpo no es un JSON válido.',
};

/** El backend informa los parámetros de ruta en snake_case: id_producto → idProducto. */
function toCamel(field: string): string {
  return field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

function translateMessage(tipo: string, mensaje: string): string {
  if (tipo === 'value_error') {
    const clean = mensaje.replace(/^Value error,\s*/i, '');
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  return VALIDATION_MESSAGES[tipo] ?? mensaje;
}

/** Convierte una respuesta HTTP fallida en ApiError. */
export function errorFromResponse(status: number, body: unknown): ApiError {
  const parsed = tryParseErrorRespuesta(body);

  if (!parsed) {
    return new ApiError({
      code: status >= 500 ? 'ERROR_INTERNO' : 'DESCONOCIDO',
      status,
      message:
        status >= 500
          ? 'El servidor tuvo un problema. Intenta de nuevo en unos segundos.'
          : `La API respondió con un error inesperado (HTTP ${status}).`,
      details: body,
    });
  }

  const { codigo, mensaje, regla, detalles } = parsed.error;
  const code: ApiErrorCode = (KNOWN_CODES as readonly string[]).includes(codigo)
    ? (codigo as ApiErrorCode)
    : 'DESCONOCIDO';

  let fieldErrors: FieldError[] = [];
  if (code === 'VALIDACION') {
    fieldErrors = tryParseCamposInvalidos(detalles).map((c) => ({
      field: toCamel(c.campo.split('.')[0] ?? c.campo),
      message: translateMessage(c.tipo, c.mensaje),
    }));
  }

  // En errores de validación el mensaje del primer campo es más útil que el genérico.
  const message = code === 'VALIDACION' && fieldErrors[0] ? fieldErrors[0].message : mensaje;

  return new ApiError({ code, status, message, rule: regla, fieldErrors, details: detalles });
}

/** Convierte un fallo de red (sin respuesta) en ApiError. */
export function errorFromNetwork(cause: unknown, timedOut: boolean): ApiError {
  if (timedOut) {
    return new ApiError({
      code: 'TIEMPO_AGOTADO',
      message: 'La API tardó demasiado en responder. Intenta de nuevo.',
      details: cause,
    });
  }
  return new ApiError({
    code: 'ERROR_RED',
    message: 'No se pudo conectar con el servidor. Verifica que la API esté en ejecución.',
    details: cause,
  });
}

/** Normaliza cualquier error a un mensaje para mostrar al usuario. */
export function getErrorMessage(error: unknown, fallback = 'Ocurrió un error inesperado. Intenta de nuevo.'): string {
  if (error instanceof ApiError) return error.message;
  return fallback;
}
