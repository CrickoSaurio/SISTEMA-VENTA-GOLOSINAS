from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.db.session import obtener_sesion
from app.services.gestor_tienda import GestorTienda


def obtener_gestor(sesion: Annotated[Session, Depends(obtener_sesion)]) -> GestorTienda:
    return GestorTienda(sesion)


Gestor = Annotated[GestorTienda, Depends(obtener_gestor)]
