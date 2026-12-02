# Contrato de API: Insumos

Base `/api/v1`. Todas las respuestas usan el sobre `{ ok, data, meta, error }` (C3). Las cantidades son números con hasta 2 decimales y las fechas van en ISO-8601 con la zona de Bogotá. Los enumerados se aceptan sin distinguir mayúsculas y se devuelven en MAYÚSCULAS.

## Resumen

| Método | Ruta | Acceso | Éxito | HU |
|---|---|---|---|---|
| POST | `/insumos` | `insumos.crear` | 201 | HU-89 esc. 1 |
| GET | `/insumos?q&estado&bajoMinimo&page&limit` | `insumos.ver`, o especialista por identidad (solo ACTIVOS) | 200 | HU-89 esc. 2 |
| GET | `/insumos/:id` | `insumos.ver`, o especialista (solo ACTIVOS) | 200 | HU-89 |
| PUT | `/insumos/:id` | `insumos.editar` | 200 | FR-001 |
| PATCH | `/insumos/:id/estado` | `insumos.cambiar_estado` | 200 | FR-001 |
| POST | `/insumos/:id/movimientos` | `insumos.editar` (todos los tipos), o especialista: CONSUMO con cita propia REALIZADA | 201 | HU-90 |
| GET | `/insumos/:id/movimientos?tipo&desde&hasta&page&limit` | `insumos.ver` | 200 | HU-90 |

**Errores comunes**:
- 401 `TOKEN_REQUERIDO`.
- 403 `SIN_PERMISO`.
- 422 `VALIDACION` con `details[campo]`, que incluye un `:id` no numérico.
- 404 `INSUMO_NO_EXISTE` («Insumo no encontrado»).

## Objetos

**Insumo**
```json
{ "idInsumo": 1, "nombre": "Anestesia lidocaína", "unidad": "unidad", "existencia": 48, "stockMinimo": 5,
  "bajoMinimo": false, "estado": "ACTIVO", "createdAt": "…", "updatedAt": "…" }
```
`bajoMinimo = existencia < stockMinimo` (FR-002: el frontend resalta esos insumos).

**Movimiento**
```json
{ "idMovimiento": 2, "idInsumo": 1, "tipo": "CONSUMO", "cantidad": 2, "variacion": -2, "existenciaResultante": 48,
  "idCita": 5, "observacion": null, "usuario": { "idUsuario": 3, "nombre": "Roberto", "apellido": "Martínez" }, "fecha": "…" }
```

## POST /insumos · PUT /insumos/:id

**Cuerpo**: `{ nombre (3–60), unidad (1–20), stockMinimo? (≥ 0, 2 decimales, por defecto 5) }`

- **POST**: Responde 201 con el insumo ACTIVO y `existencia: 0` (HU-89 esc. 1).
- **Nombre repetido**: Sin distinguir mayúsculas ni tildes. Responde 409 `DUPLICADO` con `details.nombre`.
- **PUT con `existencia`**: Responde 422 `details.existencia` («La existencia no se edita: registre una entrada, un consumo o un ajuste»).

## PATCH /insumos/:id/estado

**Cuerpo**: `{ estado: 'ACTIVO'|'INACTIVO' }`. Con el mismo estado responde 409 `MISMO_ESTADO`.

## GET /insumos

- `q`: Busca por nombre.
- `estado`: ACTIVO o INACTIVO. El especialista siempre recibe solo los ACTIVOS.
- `bajoMinimo`: `true` o `false`.
- Orden por nombre. Respuesta: `meta: { page, limit, total }`.
- Un `estado` o un `bajoMinimo` inválido responde 422.

## POST /insumos/:id/movimientos (HU-90)

| Tipo | Cuerpo | Efecto |
|---|---|---|
| `ENTRADA` | `{ tipo, cantidad > 0, observacion? }` | existencia + cantidad (esc. 1) |
| `CONSUMO` | `{ tipo, cantidad > 0, idCita?, observacion? }` | existencia − cantidad (esc. 2). `idCita` es obligatoria para el especialista |
| `AJUSTE` | `{ tipo, existenciaFisica ≥ 0, observacion (5–200) }` | existencia = existenciaFisica (caso límite) |

**Respuesta**: 201 `{ movimiento, insumo }`, con el insumo ya actualizado.

**Orden de validación**: campos (422) → permiso (403) → cita (404/409/403) → insumo bloqueado (404/409).

| Caso | Respuesta |
|---|---|
| Tipo inválido, cantidad ≤ 0 o con más de 2 decimales, `idCita` en una entrada o un ajuste, ajuste sin observación o con `cantidad` | 422 `VALIDACION` |
| Especialista con CONSUMO sin `idCita` | 422 `details.idCita` |
| Especialista con ENTRADA o AJUSTE; personal sin `insumos.editar` | 403 `SIN_PERMISO` |
| Cita inexistente | 404 `CITA_NO_EXISTE` |
| Cita de otro especialista (cuando registra un especialista) | 403 `SIN_PERMISO` |
| Cita no REALIZADA | 409 `CITA_NO_REALIZADA` |
| Insumo INACTIVO | 409 `INSUMO_INACTIVO` |
| Consumo mayor que la existencia (RN-23, esc. 3) | 409 `EXISTENCIA_INSUFICIENTE` con `details: { existencia, solicitado }` |
| Ajuste igual a la existencia | 409 `AJUSTE_SIN_DIFERENCIA` |

## GET /insumos/:id/movimientos

- `tipo`: ENTRADA, CONSUMO o AJUSTE.
- `desde` y `hasta`: `AAAA-MM-DD`, incluidas.
- Orden: del más reciente al más antiguo. Respuesta: `meta: { page, limit, total }`.
- Un rango invertido responde 422.

## Para la spec 012 (HU-95)

```js
const insumoService = require('./insumo.service');
await insumoService.masConsumidos({ desde?, hasta?, limite? }); // [{ idInsumo, nombre, unidad, consumido, movimientos }] · por defecto, los últimos 7 días
await insumoService.bajoMinimo();                               // [Insumo] ACTIVOS con existencia < stockMinimo, del más crítico al menos
```
