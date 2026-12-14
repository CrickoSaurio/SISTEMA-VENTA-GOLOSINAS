"""Traducción de errores a respuestas HTTP con un formato uniforme.

Formato: {"error": {"codigo", "mensaje", "regla", "detalles"}}
Nunca se devuelven trazas ni mensajes internos de la base de datos.
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError, OperationalError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.domain.excepciones import (
    DatoInvalidoError,
    ErrorDominio,
    RecursoNoEncontradoError,
    ReglaNegocioError,
)
from app.schemas.error import CampoInvalido, ErrorDetalle, ErrorRespuesta

log = logging.getLogger("golosinas.api")


def _respuesta(estado: int, codigo: str, mensaje: str, regla: str | None = None, detalles=None) -> JSONResponse:
    cuerpo = ErrorRespuesta(error=ErrorDetalle(codigo=codigo, mensaje=mensaje, regla=regla, detalles=detalles))
    return JSONResponse(status_code=estado, content=cuerpo.model_dump(mode="json", by_alias=True))


def _estado_para(error: ErrorDominio) -> int:
    if isinstance(error, RecursoNoEncontradoError):
        return status.HTTP_404_NOT_FOUND
    if isinstance(error, DatoInvalidoError):
        return 422
    if isinstance(error, ReglaNegocioError):
        return status.HTTP_409_CONFLICT
    return status.HTTP_400_BAD_REQUEST


def _campo(loc: tuple) -> str:
    partes = [str(p) for p in loc if p not in ("body", "query", "path")]
    return ".".join(partes) or "cuerpo"


_TRADUCCIONES = {
    "missing": "El campo es obligatorio.",
    "extra_forbidden": "Campo no permitido.",
    "string_too_short": "El campo no puede estar vacío.",
    "json_invalid": "El cuerpo no es un JSON válido.",
    "model_attributes_type": "Se esperaba un objeto JSON.",
    "dict_type": "Se esperaba un objeto JSON.",
    # RN-09: los montos admiten como máximo dos decimales
    "decimal_max_places": "Usa como máximo 2 decimales.",
    "decimal_max_digits": "El número tiene demasiados dígitos.",
}


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(ErrorDominio)
    async def _dominio(_: Request, exc: ErrorDominio) -> JSONResponse:
        return _respuesta(_estado_para(exc), exc.codigo, exc.mensaje, exc.regla, exc.detalles)

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError) -> JSONResponse:
        campos = [
            CampoInvalido(
                campo=_campo(tuple(e.get("loc", ()))),
                mensaje=_TRADUCCIONES.get(e.get("type"), e.get("msg", "Valor inválido.")),
                tipo=e.get("type", "desconocido"),
            ).model_dump(by_alias=True)
            for e in exc.errors()
        ]
        return _respuesta(
            422,
            "VALIDACION",
            "Los datos enviados no son válidos.",
            detalles=campos,
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        codigos = {404: "RUTA_NO_ENCONTRADA", 405: "METODO_NO_PERMITIDO"}
        return _respuesta(exc.status_code, codigos.get(exc.status_code, "HTTP"), str(exc.detail))

    @app.exception_handler(OperationalError)
    async def _bd_no_disponible(_: Request, exc: OperationalError) -> JSONResponse:
        log.error("Base de datos no disponible: %s", exc.__class__.__name__)
        return _respuesta(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "BD_NO_DISPONIBLE",
            "No se pudo conectar con la base de datos o la consulta superó el tiempo límite.",
        )

    @app.exception_handler(DBAPIError)
    async def _bd(_: Request, exc: DBAPIError) -> JSONResponse:
        log.exception("Error de base de datos")
        return _respuesta(status.HTTP_500_INTERNAL_SERVER_ERROR, "ERROR_INTERNO", "Ocurrió un error inesperado.")

    @app.exception_handler(Exception)
    async def _inesperado(_: Request, exc: Exception) -> JSONResponse:
        log.exception("Error no controlado")
        return _respuesta(status.HTTP_500_INTERNAL_SERVER_ERROR, "ERROR_INTERNO", "Ocurrió un error inesperado.")
