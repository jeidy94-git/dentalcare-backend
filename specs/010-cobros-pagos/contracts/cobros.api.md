# Contrato de API: Cobros y planes de pago

Base `/api/v1`. Todas las respuestas JSON usan el sobre `{ ok, data, meta, error }` (C3). Los PDF responden binario (`application/pdf`); si fallan, el error viene en el sobre. Los montos son números en COP con 2 decimales como máximo, y las fechas van en ISO-8601 con la zona de Bogotá. Los enumerados se aceptan sin distinguir mayúsculas y se devuelven en MAYÚSCULAS.

## Resumen

| Método | Ruta | Permiso | Éxito | HU |
|---|---|---|---|---|
| POST | `/cobros` | `cobros.crear` | 201 | HU-78, HU-79, HU-80 |
| GET | `/cobros?page&limit&q&paciente&desde&hasta&estado&formaPago` | `cobros.ver` | 200 | HU-81, HU-82 |
| GET | `/cobros/:id` | `cobros.ver` | 200 | HU-81 |
| PATCH | `/cobros/:id/anulacion` | `cobros.anular` | 200 | HU-83 |
| GET | `/cobros/:id/pdf?descargar` | sesión + identidad | 200 PDF | HU-84 |
| POST | `/cobros/:id/plan-pago` | `cobros.crear` | 201 | HU-86 |
| GET | `/planes-pago/:id` | `cobros.ver` | 200 | HU-86 |
| POST | `/planes-pago/:id/abonos` | `cobros.crear` | 201 | HU-87 |
| GET | `/pagos/:id/pdf?descargar` | sesión + identidad | 200 PDF | HU-87 (FR-022) |
| GET | `/cuotas?estado&venceHasta&page&limit` | `cobros.ver` | 200 | HU-88 |
| POST | `/cuotas/:id/recordatorio` | `cobros.crear` | 201 | HU-88 |
| GET | `/pacientes/me/cobros?page&limit` | sesión (paciente) | 200 | HU-85 |
| GET | `/pacientes/:id/citas?estado=REALIZADA&cobrada=false` | `citas.ver` + `cobros.ver` | 200 | HU-79 |
| GET | `/tratamientos?q&estado=ACTIVO` | `tratamientos.ver` (spec 007, sin cambios) | 200 | HU-80 |

Errores comunes: 401 sin sesión, 403 `SIN_PERMISO`, 422 `VALIDACION` con `details[campo]` y 404 `<RECURSO>_NO_EXISTE`.

## Objetos

**Pago (entrada)**: `{ metodo: 'EFECTIVO'|'TARJETA'|'TRANSFERENCIA', valor: number > 0, referencia?: string(3–40) }`. La referencia es obligatoria si el método no es EFECTIVO.

**Cobro (detalle)**
```json
{
  "idCobro": 3, "numero": "CB-000003", "fecha": "2026-11-15T10:20:00.000-05:00",
  "paciente": { "idPaciente": 1, "nombre": "Andrés", "apellido": "Galvis", "tipoDocumento": "CC", "numeroDocumento": "1036000101" },
  "cita": null,
  "detalle": [{ "idTratamiento": 5, "nombre": "Diseño de sonrisa", "cantidad": 1, "precioUnitario": 1500000, "subtotal": 1500000 }],
  "subtotal": 2430000, "descuento": 30000, "total": 2400000, "pagado": 900000, "saldo": 1500000,
  "formaPago": "PLAN_PAGO", "estado": "PENDIENTE", "anulado": false, "anulacion": null,
  "pagos": [{ "idPago": 4, "concepto": "CUOTA_INICIAL", "metodo": "EFECTIVO", "valor": 400000, "referencia": null, "fecha": "…", "cuotas": [] }],
  "plan": { "idPlanPago": 1, "cuotaInicial": 400000, "numeroCuotas": 4, "periodicidad": "MENSUAL", "saldo": 1500000, "estado": "VIGENTE",
            "cuotas": [{ "idCuota": 1, "numero": 1, "fechaVencimiento": "2026-11-15", "valor": 500000, "valorPagado": 500000, "pendiente": 0, "estado": "PAGADA" }] },
  "acciones": { "anular": true, "crearPlan": false, "abonar": true, "pdf": true }
}
```
- `anulacion`: `{ motivo, fecha, idUsuario, devolucion: { metodo, valor, referencia } | null }`.
- `cita`: `{ idCita, fecha, horaInicio }` o null.

## POST /cobros

**Cuerpo**: `{ idPaciente, idCita?, tratamientos?: [{ idTratamiento, cantidad? }], descuento?, formaPago, pagos? }` (research R-04).

| Caso | Respuesta |
|---|---|
| Contado con pagos que suman el total | 201, `estado: PAGADO` |
| PLAN_PAGO sin pagos | 201, `estado: PENDIENTE`, `acciones.crearPlan: true` |
| Campos inválidos, sin tratamientos, descuento mayor que el subtotal, cita de otro paciente, pagos en PLAN_PAGO, PLAN_PAGO con total 0 | 422 `VALIDACION` |
| Pagos que no suman el total (contado) | 422 `PAGOS_NO_CUADRAN` `{ total, pagado }` |
| Paciente, cita o tratamiento inexistente | 404 `PACIENTE_NO_EXISTE`, `CITA_NO_EXISTE` o `TRATAMIENTO_NO_EXISTE` |
| Paciente inactivo, tratamiento inactivo | 409 `PACIENTE_INACTIVO` o `TRATAMIENTO_INACTIVO` |
| Cita cancelada, pendiente o ya cobrada | 409 `CITA_CANCELADA`, `CITA_NO_REALIZADA` o `CITA_YA_COBRADA` |

## GET /cobros

**Cada fila**: `{ idCobro, numero, fecha, paciente: { idPaciente, nombre, apellido, numeroDocumento }, total, pagado, saldo, formaPago, estado, anulado }`.

**`meta`**: `{ page, limit, total, totales: { facturado, recaudado, saldo } }`. Los `totales` excluyen los anulados (FR-012).

**Filtros inválidos** → 422:
- Fechas que no son `AAAA-MM-DD`, o `hasta` anterior a `desde`.
- `estado` o `formaPago` fuera de la lista.

## PATCH /cobros/:id/anulacion

**Cuerpo**: `{ motivo: string(5–200), devolucion?: Pago }`.

| Caso | Respuesta |
|---|---|
| Anulación correcta | 200 con el detalle (`anulado: true`) |
| Ya anulado | 409 `COBRO_YA_ANULADO` |
| Plan con abonos sin devolución | 409 `DEVOLUCION_REQUERIDA` `{ abonado }` |
| Devolución por un valor distinto de lo abonado | 422 |

## GET /cobros/:id/pdf y GET /pagos/:id/pdf

**Respuesta**: 200 con:
- `Content-Type: application/pdf`.
- `Content-Disposition: inline; filename="CB-000003.pdf"`, o `attachment` con `?descargar=true`. El comprobante del abono se llama `CB-000003-pago-7.pdf`.
- `Cache-Control: no-store`.

**Errores**:
- Un paciente con un cobro ajeno → 403 `SIN_PERMISO`.
- Personal sin `cobros.ver` → 403.
- No existe → 404 `COBRO_NO_EXISTE` o `PAGO_NO_EXISTE`.

## POST /cobros/:id/plan-pago

**Cuerpo**: `{ cuotaInicial, metodo?, referencia?, numeroCuotas, periodicidad: 'QUINCENAL'|'MENSUAL', fechaPrimeraCuota?: 'AAAA-MM-DD' }`.

**Éxito**: 201 con el plan y sus `cuotas`, y `cobro: { idCobro, numero, total }`.

**Errores**:
- 422: Cuota inicial mayor o igual que el total; número de cuotas fuera de 1 a `PLAN_MAX_CUOTAS`; fecha que no es futura; falta el método con cuota inicial mayor que 0.
- 409: `COBRO_ANULADO`, `COBRO_DE_CONTADO` o `PLAN_YA_EXISTE`.

## GET /planes-pago/:id

200 con `{ idPlanPago, cobro: { idCobro, numero, total, paciente }, cuotaInicial, numeroCuotas, periodicidad, saldo, estado, cuotas, pagos }`. Si no existe → 404 `PLAN_NO_EXISTE`.

## POST /planes-pago/:id/abonos

**Cuerpo**: Un pago.

**Éxito**: 201 con `{ pago, aplicado: [{ idCuota, numeroCuota, valor }], saldo, estadoPlan, estadoCobro, comprobante: '/api/v1/pagos/7/pdf' }`.

**Errores**:
- 422 `ABONO_MAYOR_AL_SALDO` `{ saldo }`, o 422 `VALIDACION`.
- 409 `PLAN_NO_VIGENTE`.
- 404 `PLAN_NO_EXISTE`.

## GET /cuotas

**Filtros**:
- `estado`: Lista separada por comas de PENDIENTE, VENCIDA y PAGADA. Por defecto `PENDIENTE,VENCIDA`.
- `venceHasta`: Por defecto hoy.

Antes de listar ejecuta la pasada de mora (R-08).

**Cada fila**: `{ idCuota, numero, fechaVencimiento, valor, valorPagado, pendiente, estado, diasMora, plan: { idPlanPago, numeroCuotas, saldo, estado }, cobro: { idCobro, numero }, paciente: { idPaciente, nombre, apellido, celular, correo } }`.

**Orden**: Por vencimiento ascendente.

## POST /cuotas/:id/recordatorio

**Sin cuerpo**. 201 con `{ enviado: true, para, cuota: { idCuota, numero, pendiente, fechaVencimiento } }`.

**Errores**:
- 404 `CUOTA_NO_EXISTE`.
- 409 `CUOTA_PAGADA`, `PLAN_NO_VIGENTE` o `PACIENTE_SIN_CORREO`.
- 503 `CORREO_NO_ENVIADO`.

## GET /pacientes/me/cobros

200 con filas `{ idCobro, numero, fecha, tratamientos: ['Valoración general'], total, pagado, saldo, estado, anulado, proximasCuotas: [{ numero, fechaVencimiento, pendiente, estado }], acciones: { pdf: true, anular: false } }` y `meta` paginada. Si el usuario no es paciente → 403 `SIN_PERMISO`.

## GET /pacientes/:id/citas

**Filtros**:
- `estado`: Por defecto REALIZADA; también acepta PENDIENTE. CANCELADA → 422.
- `cobrada`: Por defecto `false`.

**Respuesta**: 200 con `[{ idCita, fecha, horaInicio, horaFin, especialista, estado, tratamientos: [{ idTratamiento, nombre, precio }], total, cobro: { cobrada, idCobro?, numero? } }]`.

**Errores**: Paciente inexistente → 404; `:id` que no es entero → 422.
