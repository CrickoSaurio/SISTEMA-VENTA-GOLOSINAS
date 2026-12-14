"""Tipos validados reutilizables para la entrada y la salida de la API."""

import re
from decimal import Decimal, InvalidOperation
from typing import Annotated, Any

from pydantic import AfterValidator, BeforeValidator, Field, PlainSerializer, StringConstraints

_SIN_CONTROL = re.compile(r"^[^\x00-\x1f\x7f]*$")
_NUMERO = re.compile(r"^-?\d{1,10}(\.\d{1,10})?$")


def _sin_caracteres_de_control(valor: str) -> str:
    if not _SIN_CONTROL.match(valor):
        raise ValueError("no se permiten caracteres de control")
    return valor


def _a_decimal(valor: Any) -> Any:
    """Convierte un número JSON o un texto numérico a Decimal sin pasar por float.

    Rechaza booleanos, NaN, infinitos, notación científica y cualquier otro tipo.
    """
    if isinstance(valor, bool):
        raise ValueError("se esperaba un número, no un valor booleano")
    if isinstance(valor, Decimal):
        return valor
    if isinstance(valor, int | float):
        valor = repr(valor) if isinstance(valor, float) else str(valor)
    if isinstance(valor, str):
        texto = valor.strip()
        if not _NUMERO.match(texto):
            raise ValueError("se esperaba un número decimal con punto, por ejemplo 12.50")
        try:
            return Decimal(texto)
        except InvalidOperation as e:  # pragma: no cover - el patrón ya lo impide
            raise ValueError("número inválido") from e
    raise ValueError("se esperaba un número")


def _codigo(maximo: int) -> Any:
    return Annotated[
        str,
        StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=maximo),
        AfterValidator(_validar_patron_codigo),
    ]


def _validar_patron_codigo(valor: str) -> str:
    # Letras, números y guiones simples entre bloques: CAT-01, GOL-001, A1
    if not re.fullmatch(r"[A-Z0-9]+(?:-[A-Z0-9]+)*", valor):
        raise ValueError("solo se permiten letras, números y guiones (por ejemplo GOL-001)")
    return valor


CodigoCategoria = _codigo(20)
CodigoProducto = _codigo(30)
CodigoVenta = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^VEN-\d{6}$"),
]

Nombre80 = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80),
    AfterValidator(_sin_caracteres_de_control),
]
Nombre100 = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=100),
    AfterValidator(_sin_caracteres_de_control),
]
Descripcion = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=255),
    AfterValidator(_sin_caracteres_de_control),
]

# Montos de entrada: mayores que 0, con 2 decimales como máximo (RN-09, RN-10)
PrecioEntrada = Annotated[
    Decimal,
    BeforeValidator(_a_decimal),
    Field(gt=Decimal("0"), le=Decimal("99999999.99"), max_digits=10, decimal_places=2),
]

StockEntrada = Annotated[int, Field(ge=0, le=1_000_000)]
CantidadEntrada = Annotated[int, Field(gt=0, le=100_000)]

# Montos de salida: se envían como número JSON con dos decimales
Dinero = Annotated[
    Decimal,
    PlainSerializer(lambda d: float(d), return_type=float, when_used="json"),
]

Pagina = Annotated[int, Field(ge=1, le=10_000)]
TamanoPagina = Annotated[int, Field(ge=1, le=100)]
