# Contrato de integración: Cobros (010) ↔ Pacientes (006) · Historia clínica (009) · Tablero (012)

**Para**: Las compañeras de las specs 006, 009 y 012, y quien mantenga la 008.
**Objetivo**: Que la 010 funcione hoy sobre la rama de la 008 y que, al fusionar, nada se rompa. Usa el mismo patrón de puertos que [la 008](../../008-citas/contracts/integracion-004-005-006.md).

## 1. Qué tablas crea la 010

Son todas propias, sección «Spec 010 · Cobros» de `schema.sql`: COBRO, COBRO_DETALLE, PAGO, PAGO_CUOTA, PLAN_PAGO, CUOTA y CONSECUTIVO. No crea tablas de otras specs.

**FK hacia tablas de otras specs**, ninguna con ON DELETE CASCADE:
- `COBRO.id_paciente → PACIENTE`: Un paciente con cobros no se borra; se inactiva (RN-11).
- `COBRO.id_cita → CITA`: Sin ningún ON UPDATE ni ON DELETE, porque lo exige la columna generada `id_cita_vigente`.
- `COBRO_DETALLE.id_tratamiento → TRATAMIENTO` (RN-13).
- `COBRO.id_registrado_por`, `COBRO.anulado_por` y `PAGO.id_registrado_por → USUARIO`, con ON DELETE SET NULL.

**Para la 006**: Si reemplazan la tabla PACIENTE, conserven `id_paciente` y su FK de entrada.

## 2. Puerto `pacientes`: ampliado por la 010 (dueña: 006)

La 010 obtiene los datos del paciente (validar que esté activo, contacto para la cartera, documento para el PDF) por el puerto de la 008. La única excepción es la de la 008: el listado y la búsqueda de cobros (`cobro.model`) unen `PACIENTE → USUARIO` en SQL **solo por las columnas del contrato** (`id_paciente`, `id_usuario`) para mostrar el nombre y buscar por nombre o documento sin N+1. Si la 006 conserva esas columnas, nada cambia. El puerto lleva estos cambios **aditivos**:

| Método | Devuelve | Cambio |
|---|---|---|
| `obtener(idPaciente)` | `{ idPaciente, idUsuario, nombre, apellido, tipoDocumento, numeroDocumento, correo, celular, estado }` o `null` | **+ `tipoDocumento`, + `celular`** (PDF y HU-88) |
| `idPorUsuario(idUsuario)` | `idPaciente` o `null` | Sin cambio |
| `obtenerVarios(ids[])` | `Map<idPaciente, objeto de obtener>` en **una** consulta | **Nuevo** (lista de pagos pendientes, SC-003) |

```js
// En pacientes (006), al arrancar:
configurar('pacientes', { obtener, idPorUsuario, obtenerVarios });
```

`configurar` exige los tres métodos. Hoy `celular` y `tipoDocumento` salen de USUARIO, en la implementación por defecto (`models/integracion.model.js`). Si la 006 guarda el celular del paciente en otro lugar, solo cambia su implementación.

## 3. Rutas compartidas en `/pacientes`

La 010 monta `paciente-cobros.routes`, **después** de `paciente-citas.routes` de la 008, con:
- `GET /pacientes/me/cobros`: Portal «Mis pagos» (HU-85).
- `GET /pacientes/:id/citas?estado&cobrada`: Citas por cobrar de un paciente (HU-79).

**La 006 no debe definir esas rutas.** Si define `GET /:id`, no hay choque, porque tienen distinto número de segmentos.

## 4. Qué ofrece la 010 a otras specs

| Para | Qué | Cómo |
|---|---|---|
| 008 (HU-58, HU-61) | Estado de cobro de una cita | `configurar('cobros', { estadoCobro })` al cargar `cobro.service`. Devuelve `{ cobrada: false }` o `{ cobrada: true, idCobro, numero }` |
| 007 (RN-13) | Verificador `cobros` | `tratamientoService.usos`: `[{ idCobro, numero }]` |
| 002 (RN-05, HU-17) | Verificador `cobros_pendientes` | `pendientes.service`: `[{ idCobro, numero, saldo }]` de cobros PENDIENTES del usuario paciente |
| 006 (detalle del paciente, RN-11) | Cobros y saldo de un paciente | `cobroService.dePaciente(idPaciente)` → `{ cobros: [...], saldoTotal }` |
| 012 (tablero, RN-22) | Reglas de ingresos | Ver abajo |

**Reglas para la 012** (RN-22: un cobro anulado no suma):
- **Facturado**: `SUM(COBRO.total) WHERE estado <> 'ANULADO'` por `COBRO.fecha`.
- **Recaudado**: `SUM(PAGO.valor)` con `JOIN COBRO ... WHERE COBRO.estado <> 'ANULADO'`, por `PAGO.fecha`. Agrupado por `PAGO.metodo`, da el recaudo por método de pago (antes METODO_PAGO). Se cuentan todos los conceptos de pago (contado, cuota inicial y abonos).
- **Cartera**: `SUM(PLAN_PAGO.saldo) WHERE estado IN ('VIGENTE','EN_MORA')`.
- **Por especialista**: `COBRO.id_cita → CITA.id_especialista`. Los cobros sin cita no tienen especialista.
- `legacy/services/tablero.js` todavía consulta VENTA, PAGO_VENTA y METODO_PAGO, que ya no existen: es solo referencia para la 012.

## 5. Para la 009

La 010 no necesita HISTORIA_CLINICA. Lo único que usa de la atención es `CITA.estado = 'REALIZADA'`, que hoy marca la 008 (`PATCH /citas/:id/estado`). Si la 009 marca la cita como realizada al registrar la consulta, el cobro funciona sin cambios.

## 6. Variables de entorno nuevas

`PLAN_MAX_CUOTAS` (12), `CARTERA_ACTIVA` (false), `CONSULTORIO_NOMBRE`, `CONSULTORIO_NIT` y `CONSULTORIO_TELEFONO`. `CONSULTORIO_DIRECCION` ya existe desde la 008.
