# Golosinas POS — Frontend

Interfaz en React 19 + Vite + Tailwind CSS v4, basada en la maqueta de Figma
(`mokup_figm/`), que consume la API FastAPI de `backend/`.

## Ejecutar

```powershell
npm install
npm run dev
```

Abre http://localhost:5173. La API debe estar en ejecución en
`http://127.0.0.1:8000` y aceptar el origen `http://localhost:5173`
(`GOLOSINAS_CORS_ORIGENES` en `backend/.env`).

Para usar otra URL de la API, copia `.env.example` como `.env` y cambia
`VITE_API_URL`.

Otros scripts: `npm run build` (typecheck + build), `npm run typecheck`,
`npm run preview`.

## Estructura

```
src/
  config/env.ts               URL base y tiempo de espera de la API
  types/
    api.ts                    DTO exactos de la API (opeapi.json)
    models.ts                 Modelos que usa la interfaz
    errors.ts                 Códigos de error de la API y del cliente
  services/
    http/client.ts            fetch con timeout, validación de respuesta y paginación
    http/ApiError.ts          Error único que lanzan los services
    http/errorMapper.ts       Traduce {"error": {...}} y fallos de red a ApiError
    http/fieldErrors.ts       Asocia errores de negocio a campos del formulario
    validation/schema.ts      Validadores de tipos en tiempo de ejecución
    validation/parsers.ts     Validan cada respuesta contra su DTO
    validation/inputs.ts      Reglas de los formularios (las mismas del backend)
    mappers.ts                DTO → modelo (por ejemplo descuento 0.03 → 3 %)
    categorias.service.ts     /categorias
    productos.service.ts      /productos
    ventas.service.ts         /ventas
    index.ts                  Punto de entrada de los services
  components/                 Layout y componentes UI de la maqueta
  pages/                      Punto de venta, Productos, Categorías, Historial
  utils/format.ts             Formato de moneda, fechas y cálculo de descuento
```

## Manejo de errores

- Toda respuesta se valida en tiempo de ejecución; si no coincide con el DTO se
  lanza `ApiError` con código `RESPUESTA_INVALIDA`.
- Los errores HTTP se convierten en `ApiError` con el `codigo`, `mensaje` y
  `regla` del backend. Los errores `VALIDACION` (422) se traducen a mensajes
  en español por campo (`err.field`, `err.fieldErrors`).
- Sin conexión o tiempo agotado: `ERROR_RED` / `TIEMPO_AGOTADO`; las pantallas
  muestran el aviso de conexión con el botón Reintentar.
- Los rechazos esperables del punto de venta (producto inexistente o inactivo,
  stock insuficiente) no se lanzan: `agregarProductoAVenta` y `confirmarVenta`
  devuelven `ok: false` con el detalle para el formulario o el modal.
