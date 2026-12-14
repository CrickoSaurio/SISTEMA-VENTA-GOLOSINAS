# Golosinas POS API

Backend del Sistema de Venta de Golosinas: Python, FastAPI y PostgreSQL.

## Arquitectura

Arquitectura en capas con el dominio aislado. Cada capa solo conoce a la de abajo:

```
api (routers)  ->  services (GestorTienda)  ->  repositories  ->  db (SQLAlchemy / PostgreSQL)
      |                      |
   schemas              domain (entidades, reglas, excepciones)
```

| Capa | Carpeta | Responsabilidad |
|---|---|---|
| API | `app/api` | Rutas HTTP, códigos de estado y traducción de errores. Sin lógica de negocio. |
| Esquemas | `app/schemas` | Validación estricta de la entrada y la salida con Pydantic. |
| Servicio | `app/services` | `GestorTienda`, la fachada del diseño: casos de uso, transacciones y bloqueos. |
| Dominio | `app/domain` | Entidades del diagrama de clases y reglas RN-01 a RN-11. No depende de FastAPI ni de la base. |
| Repositorios | `app/repositories` | Acceso a datos con el ORM y conversión entre ORM y dominio. |
| Base de datos | `app/db`, `db/` | Conexión, modelos ORM y scripts SQL con restricciones y triggers. |

Los módulos de McCabe están en el dominio y se prueban sin base de datos:

- `Producto.validar_stock()`, con V(G) = 5.
- `Venta.calcular_total_venta()`, con V(G) = 4.

Los métodos del diseño se escriben en snake_case: `validarStock()` es `validar_stock()`.

## Validación y seguridad

- **Entrada estricta.** Los tipos no se convierten: `"10"` no es un entero y `"true"` no es un booleano. También se rechazan:
  - los campos desconocidos;
  - los nombres de campo en snake_case;
  - los textos vacíos o con caracteres de control;
  - los códigos con caracteres fuera de `A-Z 0-9 -`;
  - los montos con más de dos decimales, en notación científica, NaN o infinitos.
- **Salida validada.** Cada ruta declara su modelo de respuesta, que tampoco admite campos extra.
- **Inyección SQL.**
  - Todas las consultas usan el ORM o expresiones de SQLAlchemy con parámetros enlazados; no se arma SQL concatenando texto.
  - En la búsqueda se escapan los comodines `%` y `_`, así el texto del usuario se busca de forma literal.
  - Los códigos que van en la ruta se validan con un patrón antes de llegar a la base.
- **Defensa en profundidad.** La base vuelve a aplicar las reglas con `CHECK` y triggers: el límite de 500 productos, los tramos de descuento, el ciclo de vida de la venta, etc.
- **Concurrencia.** Al agregar, confirmar o anular, la venta y sus productos se bloquean (`SELECT ... FOR UPDATE`), en orden de código para evitar interbloqueos.
- **Tiempo máximo.** Ninguna consulta puede durar más de 2 s (`statement_timeout`, REQ-NF02).
- **Errores.** Todos usan el mismo formato y nunca exponen trazas ni mensajes internos de la base:
  `{"error": {"codigo", "mensaje", "regla", "detalles"}}`.

## Puesta en marcha (Windows)

Requiere Python 3.11 o superior y PostgreSQL 14 o superior.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
copy .env.example .env        # y ajustar usuario y clave de PostgreSQL

psql -U postgres -f db/00_crear_bd.sql
psql -U postgres -d golosinas_db -f db/01_esquema.sql
psql -U postgres -d golosinas_db -f db/02_datos_ejemplo.sql   # opcional

uvicorn app.main:app --reload
```

La documentación interactiva queda en http://localhost:8000/docs.

## Pruebas (sección 6)

```
tests/
├── caja_negra/       CN-01 a CN-17: pruebas funcionales contra la API (PostgreSQL)
├── caja_blanca/      CB-01 a CB-09: caminos de McCabe; el camino se obtiene de las líneas ejecutadas
├── rendimiento/      RD-01 a RD-06: 500 productos y tiempos frente al límite de 2 s
├── complementarias/  entidades, esquemas, flujo completo e inyección SQL
├── apoyo.py          registro de resultados y preparación de datos
└── conftest.py       base de pruebas y escritura de reportes
```

Para ejecutar todo y generar los reportes:

```powershell
.\ejecutar_pruebas.ps1          # en Windows
./ejecutar_pruebas.sh            # en Linux o macOS
```

Se crea la carpeta `reportes/` con:

| Archivo | Contenido |
|---|---|
| `resultados_seccion6.md` | Entorno de ejecución y matrices de caja negra, caja blanca y rendimiento |
| `matriz_*.csv` | Las mismas matrices, para abrir en Excel |
| `reporte_pruebas.html` | Reporte de pytest (evidencia para la sección 7.3) |
| `cobertura/index.html` | Cobertura de sentencias y ramas |
| `tiempos_rendimiento.json` | Cada tiempo medido en las pruebas de rendimiento |

Otras formas de ejecutar:

```powershell
pytest tests/caja_blanca         # sin base de datos
pytest -m "not rendimiento"      # todo menos rendimiento
```

Las pruebas que usan PostgreSQL crean una base exclusiva, cuyo nombre debe terminar en `_test`, a partir de `GOLOSINAS_TEST_DATABASE_URL` (en `.env` o en el entorno). La borran y la recrean en cada ejecución. Si PostgreSQL no está disponible, se omiten.

Los nodos de los grafos de flujo están marcados en el código con comentarios `# N1` a `# N10` en `Producto.validar_stock()` y `Venta.calcular_total_venta()`. Los diagramas están en `docs/seccion6/`.

## Rutas

| Método | Ruta | Caso de uso |
|---|---|---|
| GET, POST | `/api/v1/categorias` | CU-01 (A1) |
| GET | `/api/v1/categorias/{id}` | CU-01 |
| PATCH | `/api/v1/categorias/{id}/descripcion` | CU-01 (A3) |
| GET | `/api/v1/productos?criterio=&pagina=&tamano=` | CU-02 |
| GET | `/api/v1/productos/capacidad` | RN-01 |
| GET | `/api/v1/productos/{id}` | CU-02 |
| POST | `/api/v1/productos` | CU-01 |
| PATCH | `/api/v1/productos/{id}/precio` | CU-01 (A2) |
| POST | `/api/v1/productos/{id}/reposiciones` | CU-01 (A4) |
| PATCH | `/api/v1/productos/{id}/estado` | CU-01 (A5) |
| POST, GET | `/api/v1/ventas` | CU-03 / historial |
| GET | `/api/v1/ventas/{id}` | CU-05 |
| POST | `/api/v1/ventas/{id}/detalles` | CU-03 |
| POST | `/api/v1/ventas/{id}/confirmar` | CU-03 |
| POST | `/api/v1/ventas/{id}/anular` | CU-05 |
