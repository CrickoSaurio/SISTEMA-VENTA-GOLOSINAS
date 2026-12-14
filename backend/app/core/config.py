"""Configuración de la aplicación, leída de variables de entorno o del archivo .env."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        env_prefix="GOLOSINAS_",
        extra="ignore",
    )

    app_nombre: str = "Golosinas POS API"
    app_version: str = "1.0.0"
    entorno: str = Field(default="desarrollo", pattern=r"^(desarrollo|pruebas|produccion)$")

    # Formato: postgresql+psycopg://usuario:clave@host:puerto/base
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/golosinas_db"
    # REQ-NF02: ninguna consulta debe superar los 2 segundos.
    db_timeout_consulta_ms: int = Field(default=2000, gt=0, le=60000)
    db_pool_size: int = Field(default=5, ge=1, le=50)

    cors_origenes: list[str] = ["http://localhost:5173"]
    mostrar_docs: bool = True


@lru_cache
def obtener_settings() -> Settings:
    return Settings()
