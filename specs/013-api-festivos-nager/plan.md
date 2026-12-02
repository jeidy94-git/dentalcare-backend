# Plan de implementación: Integración con la API externa de festivos (Nager.Date)

**Rama**: `feature/013-festivos-nager` (desde `develop`) | **Fecha**: 2026-12-01 | **Spec**: [spec.md](spec.md)

## Resumen

Extrae a una spec propia la integración con Nager.Date que vivía dentro de la 008 (R-02) y corrige su manejo de fallas:
- `consultarNager` clasifica cada falla como 502 / 503 / 504 (`ErrorNegocio`), en vez de lanzar `Error` genéricos.
- `festivosDe(anio, { estricto })`: el endpoint usa `estricto: true` y expone el error; las reglas internas mantienen el respaldo local, ahora visible en `errorProveedor` y en el log.
- `GET /citas/festivos` acepta `?respaldo=local` para pedir el respaldo de forma explícita.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Dependencias** | Ninguna nueva (`fetch` y `AbortSignal.timeout` nativos de Node) |
| **Almacenamiento** | Sin cambios en `schema.sql` ni `seed.sql` |
| **Contrato** | [contracts/festivos.api.md](contracts/festivos.api.md). Aditivo: `errorProveedor` nuevo en `data`; 502/503/504 nuevos |
| **Manejo de errores** | `ErrorNegocio` + `manejarErrores` existentes (ya reenvían `cabeceras`, p. ej. `Retry-After`) |
| **Pruebas** | Jest unitarias con `fetch` simulado para cada falla + integración contra la app real con `fetch` simulado + 2 peticiones nuevas en Postman |

## Constitution Check

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Aclaraciones registradas; respeta la decisión del PO de la 008 (respaldo para agendar) | ✅ |
| **II. Capas + REST + C3** | El servicio clasifica; el controlador solo elige `estricto`; los errores salen por `manejarErrores` con el sobre C3 | ✅ |
| **III. Seguridad** | Sin datos personales al proveedor; `details` sin URL ni trazas | ✅ |
| **VI. Pruebas** | Cada falla con su prueba; ninguna sale a la red | ✅ |
| **VII. Simplicidad** | Sin caché vencida, sin reintentos automáticos, sin dependencias | ✅ |

### Choques con las pruebas anteriores

| Prueba existente | Riesgo | Cómo se evita |
|---|---|---|
| 008 · `festivos.service` (respaldo) | Cambia el tipo de error interno | El modo por defecto sigue cayendo al cálculo local; solo se agregan aserciones de `errorProveedor` |
| 008 · `festivos.api` | El endpoint ahora es estricto | En pruebas `FESTIVOS_MODO=local` no llama al proveedor → sigue en 200 |
| 008 / 005 · agendar, disponibilidad, asistencia | Que un 5xx del proveedor rompa el agendamiento | Usan `estricto: false` (por defecto) |

## Estructura

```
specs/013-api-festivos-nager/  spec · plan · research · quickstart · tasks · contracts/festivos.api.md
BACKEND/src/      services/festivos.service.js · controllers/cita.controller.js
BACKEND/tests/    unit/festivos.service.test.js · integration/festivos.api.test.js
BACKEND/scripts/  generar-postman.js (+2 peticiones) → postman/ regenerado
README.md · specs/README.md · specs/008-citas (nota de traslado)
```

## Fases

- **Phase 0**: [research.md](research.md).
- **Phase 1**: [contracts/festivos.api.md](contracts/festivos.api.md) y [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
