# Quickstart: Cobros y planes de pago

Verificación manual de punta a punta contra `dentalcare_dev`. Los tokens se obtienen con `POST /api/v1/auth/login`: `admin@dentalcare.com` / `Admin2026*`, `recepcion@dentalcare.com` / `Recepcion2026*` y `andres.galvis@gmail.com` / `Paciente2026*`.

## 0. Preparación

```bash
cd BACKEND
npm run db:cargar          # schema.sql + seed.sql (5 cobros, 2 planes)
npm start
```

## 1. Cobro de contado de una cita con dos métodos (HU-78, HU-79, edge case)

1. Marcar como realizada una cita: `PATCH /citas/1/estado` con `{ "estado": "REALIZADA" }` (cita 1: limpieza, 120.000).
2. `GET /pacientes/1/citas?estado=REALIZADA&cobrada=false`. **Esperado**: Aparece la cita 1 con `total: 120000`. La 5 ya está cobrada (CB-000001) y no aparece.
3. Registrar el cobro:
   ```
   POST /cobros
   { "idPaciente": 1, "idCita": 1, "formaPago": "CONTADO",
     "pagos": [{ "metodo": "EFECTIVO", "valor": 20000 }, { "metodo": "TARJETA", "valor": 100000, "referencia": "VOUCHER-9" }] }
   ```
   **Esperado**: 201 con `numero: "CB-000006"`, `estado: "PAGADO"`, `saldo: 0` y 2 pagos.
4. Repetir el POST. **Esperado**: 409 `CITA_YA_COBRADA`.
5. `GET /citas/1`. **Esperado**: `cobro: { cobrada: true, idCobro: 6, numero: "CB-000006" }` (puerto de la 008).

## 2. Plan de pago y abonos (HU-86, HU-87): el ejemplo de la spec

1. `POST /cobros` con `{ "idPaciente": 2, "tratamientos": [{ "idTratamiento": 5 }, { "idTratamiento": 4, "cantidad": 2 }, { "idTratamiento": 3, "cantidad": 2 }, { "idTratamiento": 1 }], "descuento": 30000, "formaPago": "PLAN_PAGO" }`. **Esperado**: 201, `total: 2400000`, `PENDIENTE` y `acciones.crearPlan: true`.
2. `POST /cobros/:id/plan-pago` con `{ "cuotaInicial": 400000, "metodo": "EFECTIVO", "numeroCuotas": 4, "periodicidad": "MENSUAL" }`. **Esperado**: 201 con 4 cuotas de 500.000, mensuales desde dentro de un mes, y `saldo: 2000000`.
3. Con `numeroCuotas: 13` o `cuotaInicial: 2400000`, en otro cobro. **Esperado**: 422.
4. `POST /planes-pago/:id/abonos` con `{ "metodo": "EFECTIVO", "valor": 700000 }`. **Esperado**: 201 con `aplicado` = cuota 1 por 500.000 y cuota 2 por 200.000, y `saldo: 1300000`.
5. Un abono de 1.300.001. **Esperado**: 422 `ABONO_MAYOR_AL_SALDO`.
6. Un abono de 1.300.000. **Esperado**: `estadoPlan: PAGADO` y `estadoCobro: PAGADO`.
7. Abrir en el navegador `GET /pagos/:idPago/pdf` con el token, o en Postman con «Send and Download». **Esperado**: El comprobante del abono.

## 3. Pagos pendientes y recordatorio (HU-88)

1. `GET /cuotas`. **Esperado**: Las cuotas 1 y 2 del cobro CB-000004 (Carolina) aparecen como VENCIDAS, con `diasMora > 0`, el celular `3001110002` y el saldo del plan (300.000).
2. `npm run cartera`. **Esperado**: `{ cuotasVencidas: 0, planesEnMora: 0 }` si `GET /cuotas` ya hizo la pasada (es idempotente).
3. `POST /cuotas/:id/recordatorio`. **Esperado**: 201, y con `CORREO_MODO=consola` se imprime el correo con el valor y la fecha de la cuota.

## 4. Anulación (HU-83)

1. `PATCH /cobros/2/anulacion` con `{ "motivo": "Error en el descuento" }` (admin). **Esperado**: 200 y `anulado: true`.
2. Repetirlo. **Esperado**: 409 `COBRO_YA_ANULADO`.
3. `PATCH /cobros/3/anulacion` con `{ "motivo": "Paciente desiste" }`. **Esperado**: 409 `DEVOLUCION_REQUERIDA` con `abonado: 900000`. Agregar `"devolucion": { "metodo": "TRANSFERENCIA", "valor": 900000, "referencia": "DEV-1" }`. **Esperado**: 200.
4. Con el token de recepción. **Esperado**: 403 (no tiene `cobros.anular`).
5. `GET /cobros`. **Esperado**: Los anulados aparecen con `anulado: true`, y `meta.totales` no los suma.

## 5. PDF y portal del paciente (HU-84, HU-85)

1. `GET /cobros/3/pdf`. **Esperado**: Un PDF con los datos del consultorio, CB-000003, la tabla de tratamientos, los pagos y el cronograma.
2. Con el token de Andrés (paciente 1): `GET /pacientes/me/cobros`. **Esperado**: Solo CB-000001, CB-000003 y CB-000005, con `proximasCuotas` en CB-000003.
3. Con el token de Andrés: `GET /cobros/2/pdf` (de Carolina). **Esperado**: 403. `GET /cobros/1/pdf`. **Esperado**: 200.
4. Con el token de Andrés: `GET /cobros`. **Esperado**: 403 (el portal es su única vía).
