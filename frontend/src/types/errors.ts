/**
 * Códigos de error que puede devolver la API (backend/app/domain/excepciones.py
 * y backend/app/api/errores.py), más los que genera el propio cliente.
 */
export type ApiErrorCode =
  // 404
  | 'NO_ENCONTRADO'
  | 'CATEGORIA_NO_ENCONTRADA'
  | 'PRODUCTO_NO_ENCONTRADO'
  | 'VENTA_NO_ENCONTRADA'
  | 'RUTA_NO_ENCONTRADA'
  // 422
  | 'VALIDACION'
  | 'DATO_INVALIDO'
  // 409
  | 'REGLA_NEGOCIO'
  | 'CODIGO_DUPLICADO'
  | 'CATALOGO_LLENO'
  | 'CATEGORIA_INEXISTENTE'
  | 'ESTADO_VENTA_INVALIDO'
  | 'VENTA_SIN_LINEAS'
  | 'STOCK_NO_DISPONIBLE'
  | 'STOCK_INSUFICIENTE_AL_CONFIRMAR'
  // 5xx y otros
  | 'METODO_NO_PERMITIDO'
  | 'BD_NO_DISPONIBLE'
  | 'ERROR_INTERNO'
  | 'HTTP'
  // Generados por el cliente
  | 'ERROR_RED'
  | 'TIEMPO_AGOTADO'
  | 'RESPUESTA_INVALIDA'
  | 'DESCONOCIDO';

/** Error de un campo concreto, ya traducido a un mensaje para el usuario. */
export interface FieldError {
  field: string;
  message: string;
}
