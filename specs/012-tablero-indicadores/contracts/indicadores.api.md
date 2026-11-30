# Contrato de API: Tablero de indicadores

Base `/api/v1/indicadores`. Solo `GET`. Las respuestas usan el sobre `{ ok, data, meta, error }` (C3). Los montos van en COP. `fecha` es `AAAA-MM-DD` y `mes` es `AAAA-MM`; por defecto se usan el día y el mes actuales de Bogotá.

## Resumen

| Ruta | Acceso | HU |
|---|---|---|
| `GET /tratamientos-por-especialista?fecha` | `tablero.ver` o `cobros.ver` | HU-91 |
| `GET /tratamientos-top?mes&limite` | `tablero.ver` o `cobros.ver` | HU-92 |
| `GET /ingresos-dia?fecha` | `tablero.ver` o `cobros.ver` | HU-93 |
| `GET /api/v1/tratamientos?estado=activo` (spec 007, sin cambios) | `tratamientos.ver` | HU-94 |
| `GET /insumos?desde&hasta` | `tablero.ver` + `insumos.ver` | HU-95 |
| `GET /mensual?mes` | `tablero.ver` | HU-96 |

**Errores**: 401 `TOKEN_REQUERIDO`, 403 `SIN_PERMISO` y 422 `VALIDACION` (fecha o mes con formato inválido, `limite` fuera de 1–20, rango invertido).

**Sin datos** (caso límite y FR-007): 200, con `sinDatos: true`, `mensaje: "Sin datos para el periodo"` y totales en 0. Si hay datos, `sinDatos: false` y `mensaje: null`.

## GET /tratamientos-por-especialista (HU-91)

```json
{ "fecha": "2026-11-20",
  "especialistas": [{ "idEspecialista": 1, "nombre": "Roberto", "apellido": "Martínez", "tratamientos": 1, "cobros": 1, "esMayor": true }],
  "total": 1, "sinDatos": false, "mensaje": null }
```
- Incluye todos los especialistas activos, con 0 si no tienen tratamientos.
- Orden: por tratamientos y después por apellido.
- `esMayor` solo es `true` si el máximo es mayor que 0.

## GET /tratamientos-top (HU-92)

```json
{ "mes": "2026-11", "tratamientos": [{ "idTratamiento": 3, "nombre": "Resina estética", "cantidad": 2, "ingresoBruto": 180000 }], "sinDatos": false, "mensaje": null }
```
`ingresoBruto` es el valor antes del descuento del cobro (research R-04).

## GET /ingresos-dia (HU-93)

```json
{ "fecha": "2026-11-20", "total": 50000, "pagos": 1,
  "porMetodo": [{ "metodo": "EFECTIVO", "total": 50000, "pagos": 1 }, { "metodo": "TARJETA", "total": 0, "pagos": 0 }, { "metodo": "TRANSFERENCIA", "total": 0, "pagos": 0 }],
  "sinDatos": false, "mensaje": null }
```
Se recalcula en cada consulta: un cobro anulado deja de sumar de inmediato (esc. 2, SC-002).

## GET /insumos (HU-95)

```json
{ "desde": "2026-11-24", "hasta": "2026-11-30",
  "masConsumidos": [{ "idInsumo": 1, "nombre": "Resina A2", "unidad": "unidad", "consumido": 12, "movimientos": 1 }],
  "enAlerta": [{ "idInsumo": 1, "nombre": "Resina A2", "unidad": "unidad", "existencia": 8, "stockMinimo": 10, "umbral": 10 }],
  "alerta": "1 insumo(s) con baja existencia: revise y registre la compra", "sinDatos": false, "mensaje": null }
```
- Por defecto, el rango es de los últimos 7 días.
- `umbral` = mayor entre 5 y el mínimo configurado (FR-005).
- `alerta` es `null` si no hay insumos en alerta.

## GET /mensual (HU-96)

```json
{ "mes": "2026-11",
  "tratamientosTop": [ … como en /tratamientos-top … ],
  "ganancias": { "facturadoNeto": 220000, "cobros": 2 },
  "pagosTotales": { "total": 720000, "porMetodo": [ … tres métodos … ] },
  "pagosPorEspecialista": [{ "idEspecialista": null, "especialista": "Sin especialista (cobros sin cita)", "total": 670000 },
                           { "idEspecialista": 1, "especialista": "Roberto Martínez", "total": 50000 }],
  "insumos": [ … consumos del mes, hasta 10 … ],
  "sinDatos": false, "mensaje": null }
```
- `tratamientosTop` y `pagosPorEspecialista` sirven para gráficos de barras; `pagosTotales.porMetodo`, para un gráfico circular.
- `sinDatos` es `true` si no hay facturado, ni recaudado, ni consumos en el mes.
