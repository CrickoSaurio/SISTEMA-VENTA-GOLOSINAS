from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class EsquemaEntrada(BaseModel):
    """Entrada estricta: sin coerción de tipos, sin campos extra y solo nombres en camelCase."""

    model_config = ConfigDict(
        strict=True,
        extra="forbid",
        alias_generator=to_camel,
        populate_by_name=False,
        frozen=True,
    )


class EsquemaSalida(BaseModel):
    """Salida validada; se serializa en camelCase y rechaza campos desconocidos."""

    model_config = ConfigDict(
        extra="forbid",
        alias_generator=to_camel,
        populate_by_name=True,
        serialize_by_alias=True,
    )
