# Contrato: Calendario de festivos y errores del proveedor externo (spec 013)

Base: `/api/v1` · Sobre de respuesta C3: `{ ok, data, meta, error }` · Autenticación: cualquier usuario con token.

## GET /citas/festivos?anio=YYYY&respaldo=local

| Parámetro | Obligatorio | Regla |
|---|---|---|
| `anio` | No (año actual de Bogotá) | Entero 2000–2100 |
| `respaldo` | No | Solo `local` (sin importar mayúsculas). Acepta el cálculo local si el proveedor falla |

### 200

```json
{ "ok": true, "meta": null, "error": null,
  "data": { "anio": 2026, "fuente": "nager" | "cache" | "calculo-local",
            "festivos": [ { "fecha": "2026-12-25", "nombre": "Navidad" } ],
            "ajustes": { "excluidos": [], "incluidos": [] },
            "errorProveedor": null } }
```

Con `respaldo=local` y el proveedor caído: `fuente: "calculo-local"` y
`errorProveedor: { "status": 504, "code": "PROVEEDOR_TIEMPO_AGOTADO", "message": "Nager.Date no respondió en 3000 ms" }`.

### Errores

| HTTP | `error.code` | Cuándo | `error.details` | Cabeceras |
|---|---|---|---|---|
| 401 | `TOKEN_REQUERIDO` | Sin token | — | — |
| 422 | `VALIDACION` | `anio` fuera de rango o `respaldo` ≠ `local` | `{ anio }` / `{ respaldo }` | — |
| **502** | `PROVEEDOR_RESPUESTA_INVALIDA` | El proveedor respondió otro HTTP de error (4xx, 500…), JSON inválido o un formato inesperado | `{ proveedor, statusProveedor? }` | — |
| **503** | `PROVEEDOR_NO_DISPONIBLE` | Sin conexión (DNS, conexión rechazada) o el proveedor respondió 503 / 429 | `{ proveedor, causa? , statusProveedor? }` | `Retry-After` si el proveedor la envió |
| **504** | `PROVEEDOR_TIEMPO_AGOTADO` | Sin respuesta en `FESTIVOS_TIMEOUT_MS`, o el proveedor respondió 504 | `{ proveedor, timeoutMs? , statusProveedor? }` | — |

Ejemplo:

```json
{ "ok": false, "data": null, "meta": null,
  "error": { "code": "PROVEEDOR_TIEMPO_AGOTADO", "message": "Nager.Date no respondió en 3000 ms",
             "details": { "proveedor": "Nager.Date", "timeoutMs": 3000 } } }
```

## Consumidores internos (sin cambios de contrato)

`POST /citas`, `PUT /citas/:id`, portal del paciente, `GET /especialistas/:id/disponibilidad` y asistencia **no** devuelven 502/503/504 por el proveedor: usan el cálculo local (RN-28, spec 008) y registran la falla en el log.

## Proveedor externo

`GET https://date.nager.at/api/v3/PublicHolidays/{anio}/CO` → 200 `[{ date, localName, name, countryCode, fixed, global, types[] }]`. Sin API key. Configurable con `FESTIVOS_URL` y `FESTIVOS_TIMEOUT_MS`.
