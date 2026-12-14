from typing import Any

from app.schemas.base import EsquemaSalida


class CampoInvalido(EsquemaSalida):
    campo: str
    mensaje: str
    tipo: str


class ErrorDetalle(EsquemaSalida):
    codigo: str
    mensaje: str
    regla: str | None = None
    detalles: Any = None


class ErrorRespuesta(EsquemaSalida):
    error: ErrorDetalle
