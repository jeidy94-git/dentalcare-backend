# Research: Cobros y planes de pago

Decisiones técnicas de la spec 010. Cada una indica su origen (HU, FR, RN o clarificación) y la alternativa descartada.

## R-01 · Conexión con las demás specs (puertos y registros)

La 010 usa los mismos mecanismos que ya existen. No crea mecanismos nuevos.

| Dirección | Mecanismo | Qué hace la 010 |
|---|---|---|
| 010 → **008** | Puerto `cobros` (`src/integraciones`) | Al cargar `cobro.service`, ejecuta `configurar('cobros', { estadoCobro })`. Si la cita no está cobrada, devuelve **exactamente** `{ cobrada: false }`; si lo está, `{ cobrada: true, idCobro, numero }`. Desde ese momento la 008 muestra el estado real (HU-58) e impide eliminar citas cobradas (HU-61). |
| 010 → **007** | `tratamientoService.usos.registrar('cobros', fn)` | Devuelve las filas de COBRO_DETALLE del tratamiento: `[{ idCobro, numero }]`. Con eso HU-53 ofrece desactivar en lugar de eliminar (RN-13). |
| 010 → **002** | `pendientes.registrarVerificador('cobros_pendientes', fn)` | Devuelve los cobros PENDIENTES (con saldo) del usuario paciente: `[{ idCobro, numero, saldo }]`. Con eso HU-17 no elimina a un usuario con deudas (RN-05). |
| 010 ← **006** | Puerto `pacientes.obtener` | Ya devuelve nombre, documento, correo y estado. La 010 necesita además `celular` (HU-88) y `tipoDocumento` (PDF), que se agregan a la implementación por defecto. La 006 debe conservarlos al reemplazar el puerto (contrato §2). |
| 010 ← **008** | `citaModel` (mismo repositorio y rama) | Lee la cita, su estado y sus tratamientos con precio. CITA es de la 008, que ya está en esta rama, así que no hace falta un puerto. |
| 010 ← **007** | `tratamientoService.exigirActivo` | Para los tratamientos que no vienen de la cita (RN-12). |
| 010 ← **009** | — | No necesita HISTORIA_CLINICA. Si la 009 marca citas REALIZADAS al registrar la consulta, la 010 las ve sin cambios. |
| 010 → **012** | Contrato de datos | Los ingresos excluyen los cobros ANULADOS (RN-22). Las reglas de consulta quedan en el contrato §4. |

**Alternativa descartada**: Leer todos los datos del paciente directamente desde `cobro.model`. Chocaría con la 006, que amplía PACIENTE. **Excepción, igual que en la 008**: el listado y la búsqueda (HU-81, HU-82) unen PACIENTE → USUARIO solo por las columnas del contrato (`id_paciente`, `id_usuario`) para el nombre y el documento, porque filtrar por nombre a través de un puerto obligaría a traer todos los pacientes.

## R-02 · Dinero en centavos (SC-001)

- `utils/dinero.js`:
  - `aCentavos(valor)`: Convierte `"1500000.50"` o un número en el entero `150000050`. Si el valor tiene más de 2 decimales, es inválido y devuelve `null`.
  - `dePesos(centavos)`: Devuelve el número con 2 decimales.
  - `sumar(lista)`.
- Los totales, saldos y distribuciones se calculan en enteros. A MySQL se envía `centavos / 100`; MySQL guarda `DECIMAL(12,2)` y mysql2 lo devuelve como texto, que se convierte con `aCentavos`.
- **Por qué**: `0.1 + 0.2 !== 0.3`. Con pesos enteros casi nunca pasaría, pero los descuentos y abonos pueden traer centavos.

## R-03 · Número consecutivo

- Tabla `CONSECUTIVO(nombre PK, valor)`. Dentro de la transacción del cobro:
  ```sql
  INSERT INTO CONSECUTIVO (nombre, valor) VALUES ('COBRO', LAST_INSERT_ID(1))
  ON DUPLICATE KEY UPDATE valor = LAST_INSERT_ID(valor + 1);
  SELECT LAST_INSERT_ID() AS n;
  ```
- El resultado se formatea como `CB-` + 6 dígitos. La fila queda bloqueada hasta el commit, así que dos cobros simultáneos se serializan. Si la transacción se revierte, el contador también, y no quedan huecos. Funciona sin semilla; la semilla deja el contador en 5.

## R-04 · Forma del registro (HU-78, HU-79, HU-80)

**Sin borradores en el servidor**. Agregar o quitar la cita y los tratamientos (HU-79 esc. 2 y 4, HU-80 esc. 2 y 3) ocurre en el formulario, y el total se recalcula en pantalla solo como vista previa. `POST /cobros` recibe el cobro completo y el servidor recalcula todo (FR-002):

```json
{ "idPaciente": 1, "idCita": 5, "tratamientos": [{ "idTratamiento": 1, "cantidad": 1 }],
  "descuento": 0, "formaPago": "CONTADO",
  "pagos": [{ "metodo": "EFECTIVO", "valor": 30000 }, { "metodo": "TARJETA", "valor": 20000, "referencia": "VOUCHER-1" }] }
```

**Orden de validación**:
1. **Campos** → 422 con todos los errores juntos:
   - `idPaciente`: Entero.
   - `idCita`: Entero opcional.
   - `tratamientos`: De 1 a 20 elementos, `idTratamiento` sin repetir y `cantidad` de 1 a 20 (por defecto 1). Si no hay `idCita`, es obligatorio.
   - `descuento`: 0 o más, con 2 decimales como máximo.
   - `formaPago`: CONTADO o PLAN_PAGO.
   - `pagos`: Cada uno con `metodo` (EFECTIVO, TARJETA o TRANSFERENCIA), `valor` mayor que 0 y `referencia` de 3 a 40 caracteres, obligatoria si el método no es EFECTIVO.
2. **Paciente** (puerto): Si no existe → 404 `PACIENTE_NO_EXISTE`; si está inactivo → 409 `PACIENTE_INACTIVO`.
3. **Cita**, si viene:
   - No existe → 404 `CITA_NO_EXISTE`.
   - Es de otro paciente → 422 (`details.idCita`).
   - CANCELADA → 409 `CITA_CANCELADA`; PENDIENTE → 409 `CITA_NO_REALIZADA`.
   - Ya está cobrada → 409 `CITA_YA_COBRADA` (HU-79 esc. 3).
4. **Detalle**: Sin `tratamientos`, los de la cita a su precio. Con `tratamientos`, los de la cita a su precio y los demás con `exigirActivo` al precio del catálogo. Un tratamiento inexistente → 404 `TRATAMIENTO_NO_EXISTE`; uno inactivo → 409 `TRATAMIENTO_INACTIVO`.
5. **Montos**:
   - `subtotal = Σ precio × cantidad`.
   - `descuento > subtotal` → 422 (`details.descuento`, HU-78 esc. 3).
   - `total = subtotal − descuento`.
6. **Pagos**:
   - **CONTADO**: `Σ pagos = total`; si no cuadra → 422 `PAGOS_NO_CUADRAN` con `{ total, pagado }`. Con total 0 no se envían pagos.
   - **PLAN_PAGO**: Si trae pagos → 422 (la cuota inicial va en el plan). Con total 0 → 422.
7. **Transacción**:
   - Consecutivo → COBRO → COBRO_DETALLE → PAGO (`concepto = CONTADO`).
   - El estado queda PAGADO (contado) o PENDIENTE (plan).
   - Si dos cobros toman la misma cita a la vez, el UNIQUE de `id_cita_vigente` hace fallar uno, que recibe 409 `CITA_YA_COBRADA`.
8. **Resultado**: Bitácora `CREAR_COBRO` y 201 con el detalle. En PLAN_PAGO, `acciones.crearPlan = true` (HU-78 esc. 2: «se abre el formulario del plan»).

## R-05 · Una cita, un cobro (RN-20, HU-79, HU-83 esc. 1)

- COBRO tiene `id_cita_vigente INT AS (IF(estado <> 'ANULADO', id_cita, NULL)) STORED` con UNIQUE. MySQL permite varios NULL en un UNIQUE, así que:
  - Las citas pueden estar en varios cobros anulados.
  - Una cita está como máximo en un cobro vigente.
  - Al anular, la cita queda libre sin escribir nada más.
- La FK `id_cita → CITA` va **sin** `ON UPDATE/DELETE CASCADE`: MySQL no lo permite en la columna base de una columna generada almacenada. Además, una cita cobrada no se borra (HU-61).
- **Citas por cobrar** (`GET /pacientes/:id/citas?estado=REALIZADA&cobrada=false`, HU-79 esc. 1):
  - Por defecto trae las REALIZADAS sin cobro vigente, con sus tratamientos y total. Las canceladas nunca aparecen como seleccionables.
  - `estado` acepta REALIZADA o PENDIENTE; `cobrada` acepta true o false.

## R-06 · Plan de pago (HU-86, FR-017 a FR-019)

`POST /cobros/:id/plan-pago`. Ejemplo:

```json
{ "cuotaInicial": 400000, "metodo": "EFECTIVO",
  "numeroCuotas": 4, "periodicidad": "MENSUAL", "fechaPrimeraCuota": "2027-01-15" }
```

**Validación de campos** (422):
- `cuotaInicial`: Mayor o igual que 0.
- `metodo` y `referencia`: Como en un pago, si la cuota inicial es mayor que 0.
- `numeroCuotas`: De 1 a `PLAN_MAX_CUOTAS`.
- `periodicidad`: QUINCENAL o MENSUAL.
- `fechaPrimeraCuota`: Opcional; debe ser posterior a hoy (Bogotá).

**Estado del cobro**:
- No existe → 404 `COBRO_NO_EXISTE`.
- ANULADO → 409 `COBRO_ANULADO`.
- CONTADO → 409 `COBRO_DE_CONTADO`.
- Ya tiene plan → 409 `PLAN_YA_EXISTE` (también por el UNIQUE `id_cobro` ante dos solicitudes simultáneas).

**Regla de monto**: `cuotaInicial` mayor o igual que el total → 422 (HU-86 esc. 2).

**Cálculo**:
- `saldo = total − cuotaInicial`.
- `base = floor(saldo / n)` en pesos enteros; las cuotas 1 a n−1 valen `base` y la cuota n vale `saldo − base × (n − 1)` (FR-019).
- Ejemplo: 1.000.000 / 3 → 333.333, 333.333 y 333.334.

**Vencimientos** (`utils/fechas.sumarMeses`):
- La primera cuota vence en `fechaPrimeraCuota`, o un período después de hoy.
- **QUINCENAL**: +15 días por cuota.
- **MENSUAL**: El mismo día del mes, contado siempre desde la primera fecha para no arrastrar el recorte. Si el mes no tiene ese día, vence el último día del mes (31-ene → 28-feb → 31-mar).

**Transacción**:
- Se bloquea el cobro (`FOR UPDATE`).
- Se insertan PLAN_PAGO (VIGENTE), las n CUOTAS (PENDIENTE) y, si la cuota inicial es mayor que 0, un PAGO con `concepto = CUOTA_INICIAL` (FR-018).

**Respuesta**: 201 con el plan y su cronograma (HU-86 esc. 1 y 3).

## R-07 · Abonos (HU-87, RN-21, FR-020 a FR-022)

`POST /planes-pago/:id/abonos` con `{ metodo, valor, referencia? }`.

**Validación** (422 en los campos).

**Transacción**:
1. Se bloquea el plan (`FOR UPDATE`). Si no existe → 404 `PLAN_NO_EXISTE`; si está PAGADO o ANULADO → 409 `PLAN_NO_VIGENTE`.
2. `valor > saldo` → **422** `ABONO_MAYOR_AL_SALDO`, con `{ saldo }` (la spec pide 422 en HU-87 esc. 3).
3. **Aplicación**: Las cuotas no pagadas se recorren por `numero` ascendente, que es la más antigua primero (vencidas incluidas). A cada una se le aplica `min(resto, valor − valor_pagado)`. Una cuota completa pasa a PAGADA; una parcial conserva su estado (PENDIENTE o VENCIDA). Cada aplicación es una fila de PAGO_CUOTA.
4. El PAGO se registra con `concepto = ABONO`, y `saldo −= valor`.
5. **Estado del plan**:
   - `saldo = 0` → PAGADO, y el cobro también pasa a PAGADO (HU-87 esc. 4).
   - Quedan cuotas VENCIDAS → EN_MORA.
   - Si no → VIGENTE.

**Resultado**: Bitácora `REGISTRAR_ABONO` y 201 con:
- `{ pago, aplicado: [{ numeroCuota, valor }], saldo, estadoPlan, comprobante: '/api/v1/pagos/:id/pdf' }`.
- Ejemplo de HU-87 esc. 2: con 700.000, `aplicado` = cuota 1 por 500.000 y cuota 2 por 200.000.

## R-08 · Cartera y mora (HU-88, FR-023, FR-024, FR-025)

**Pasada de mora** (`cartera.service.actualizarMora(hoy)`, idempotente):
```sql
UPDATE CUOTA c JOIN PLAN_PAGO p ON p.id_plan_pago = c.id_plan_pago
   SET c.estado = 'VENCIDA'
 WHERE c.estado = 'PENDIENTE' AND c.fecha_vencimiento < ? AND p.estado IN ('VIGENTE','EN_MORA');
UPDATE PLAN_PAGO p SET p.estado = 'EN_MORA'
 WHERE p.estado = 'VIGENTE' AND EXISTS (SELECT 1 FROM CUOTA c WHERE c.id_plan_pago = p.id_plan_pago AND c.estado = 'VENCIDA');
```
Devuelve `{ cuotasVencidas, planesEnMora }`.

Corre de tres maneras:
- `npm run cartera` (script).
- En el servidor, cada hora con `CARTERA_ACTIVA=true`, como RECORDATORIOS_ACTIVOS de la 008.
- **Antes de** `GET /cuotas`.

**Pagos pendientes** (`GET /cuotas?estado=PENDIENTE,VENCIDA&venceHasta=AAAA-MM-DD&page&limit`):
- Por defecto: `estado = PENDIENTE,VENCIDA` y `venceHasta = hoy`, es decir, las que vencen hoy y las vencidas (HU-88 esc. 1).
- Se excluyen los planes ANULADOS.
- **Campos**: Cuota (`idCuota`, `numero`, `fechaVencimiento`, `valor`, `valorPagado`, `pendiente`, `estado`), `diasMora = max(0, hoy − vencimiento)`, plan (`idPlanPago`, `saldo`, `numeroCuotas`), cobro (`idCobro`, `numero`) y paciente (`idPaciente`, nombre, `celular`, `correo`).
- **Orden**: Vencimiento ascendente.
- **Rendimiento (SC-003)**: El índice `(estado, fecha_vencimiento)` cubre el filtro. Los datos del paciente se traen en un solo JOIN mediante `integracion.model.pacientesPorIds(ids)`, que respalda el puerto `pacientes` (nuevo método `obtenerVarios`).

**Recordatorio** (`POST /cuotas/:id/recordatorio`, HU-88 esc. 3):
- No existe → 404 `CUOTA_NO_EXISTE`.
- PAGADA → 409 `CUOTA_PAGADA`; plan ANULADO → 409 `PLAN_NO_VIGENTE`.
- Sin correo → 409 `PACIENTE_SIN_CORREO`.
- El correo lleva el valor pendiente, la fecha de vencimiento, el número de cuota y el del cobro, y la dirección del consultorio.
- Si el correo falla → 503 `CORREO_NO_ENVIADO`. Si sale → bitácora `RECORDAR_CUOTA` y 201 `{ enviado: true, para, cuota }`.

## R-09 · Anulación (HU-83, FR-012, FR-013, RN-22)

`PATCH /cobros/:id/anulacion` con `{ motivo, devolucion?: { metodo, valor, referencia? } }`. Solo con el permiso `cobros.anular` (Administrador).

**Validación de campos** (422): `motivo` de 5 a 200 caracteres; `devolucion` como un pago.

**Transacción** (bloquea el cobro):
1. Ya ANULADO → 409 `COBRO_YA_ANULADO` (HU-83 esc. 2).
2. **Devolución**: `abonado` es la suma de los pagos del cobro.
   - Plan con abonado mayor que 0 sin devolución → 409 `DEVOLUCION_REQUERIDA`, con `{ abonado }` (esc. 3).
   - Devolución con valor distinto de lo abonado → 422 (`details['devolucion.valor']`).
   - En CONTADO, la devolución es opcional; si viene, se valida igual.
3. Se guardan `estado = ANULADO`, motivo, `anulado_por`, `anulado_en` y la devolución, y el plan pasa a ANULADO. La cita queda libre por R-05.

**Resultado**: Bitácora `ANULAR_COBRO` (RNF-SEG-07) y 200 con el detalle (`anulado: true`).

**Exclusión de totales (FR-012)**:
- Los listados siempre muestran los anulados, con la marca `anulado`.
- Cualquier suma de ingresos (el resumen del listado y el tablero de la 012) filtra `estado <> 'ANULADO'`.
- `GET /cobros` incluye en `meta.totales` `{ facturado, recaudado, saldo }` sin anulados: es la parte de FR-012 que esta spec puede mostrar.

## R-10 · Consulta, búsqueda y detalle (HU-81, HU-82)

- **`GET /cobros`**:
  - Filtros: `q` (número o nombre y documento del paciente), `paciente` (id), `desde` y `hasta` (fecha del cobro, inclusive), `estado` y `formaPago`.
  - Paginado (constitución II) y ordenado por fecha descendente.
  - Cada fila: `numero`, `fecha`, `paciente`, `total`, `pagado`, `saldo`, `formaPago`, `estado` y `anulado`.
  - Sin resultados: `data: []` con `meta.total = 0`; el frontend muestra «No hay cobros registrados» o «Sin coincidencias».
- **`GET /cobros/:id`**: Encabezado, `detalle`, `pagos` (con su aplicación a cuotas), `plan` con `cuotas` (o null), `anulacion` (o null) y `acciones`:
  - `anular`: no está anulado y el usuario tiene `cobros.anular`.
  - `crearPlan`: es PLAN_PAGO sin plan.
  - `abonar`: plan VIGENTE o EN_MORA.
  - `pdf`: siempre.
- **Saldo**:
  - ANULADO → 0.
  - Con plan → el saldo del plan.
  - Sin plan → `total − pagado` (en un PLAN_PAGO sin plan, el total).

## R-11 · PDF (HU-84, FR-014, FR-015, FR-022)

**`utils/pdf.js`**: Generador mínimo sin dependencias:
- Escribe PDF 1.4 con objetos Catalog, Pages, Page y Font (Helvetica y Helvetica-Bold, `WinAnsiEncoding`).
- Cada página tiene un stream de contenido **sin comprimir** (así las pruebas pueden buscar texto) y la tabla `xref` con los desplazamientos en bytes.
- **API**: `const doc = new DocumentoPdf(); doc.texto(x, y, texto, { tamano, negrita }); doc.linea(x1, y1, x2, y2); doc.nuevaPagina(); doc.aBuffer()`.
- El texto se pasa a latin1. Se escapan `\`, `(` y `)`, y los caracteres fuera de WinAnsi se reemplazan por `?`.

**`comprobante.service`**: Arma el diseño:
- **Encabezado**: `CONSULTORIO_NOMBRE`, `CONSULTORIO_NIT`, `CONSULTORIO_DIRECCION` y `CONSULTORIO_TELEFONO`.
- **Datos del cobro**: Número, fecha en Bogotá, paciente con su documento y cita.
- **Tabla de tratamientos**: Cantidad, precio y subtotal.
- **Montos**: Subtotal, descuento y total.
- **Pagos**, saldo y cronograma del plan.
- **Anulado**: Si aplica, la marca «ANULADO» y el motivo.
- **Varias páginas**: Si el contenido no cabe, salta de página.

**Comprobante del abono** (`GET /pagos/:id/pdf`): Pago, cobro, distribución por cuotas y saldo después del abono.

**Acceso**: El personal necesita `cobros.ver`; un paciente, que el cobro sea suyo (si no, 403 `SIN_PERMISO`, HU-84 esc. 2). Cualquier otro usuario → 403.

**Cabeceras**:
- `Content-Type: application/pdf`.
- `Content-Disposition: inline; filename="CB-000001.pdf"`, o `attachment` con `?descargar=true`.
- `Cache-Control: no-store`.

**Montos** en formato COP: `$ 2.400.000`.

## R-12 · Portal del paciente (HU-85, FR-016)

- **`GET /pacientes/me/cobros`**: Solo exige sesión. El paciente se identifica con `puertos.pacientes.idPorUsuario`; si el usuario no es paciente → 403.
- **Datos**: Paginado, con los cobros del paciente (incluye los anulados, marcados), `tratamientos` (nombres), `total`, `pagado`, `saldo`, `estado` y `proximasCuotas` (hasta 3 no pagadas, con valor pendiente y vencimiento).
- **Acciones**: `acciones: { pdf: true, anular: false }`. El portal no tiene rutas de anulación ni de eliminación (esc. 2).

## R-13 · Rama, permisos y rutas

**Rama**: `feature/010-cobros` sale de `feature/008-citas`, porque necesita CITA, el puerto `cobros` y TRATAMIENTO. Su PR espera a que se fusionen la 003, la 007 y la 008, como ya se hizo con la 007 y la 008.

**Permisos**: Ya existen en la semilla (spec 001). El Administrador los tiene todos; la Recepción, `cobros.ver` y `cobros.crear`. No se agrega ninguno.

| Ruta | Permiso |
|---|---|
| `POST /cobros`, `POST /cobros/:id/plan-pago`, `POST /planes-pago/:id/abonos`, `POST /cuotas/:id/recordatorio` | `cobros.crear` |
| `GET /cobros`, `GET /cobros/:id`, `GET /planes-pago/:id`, `GET /cuotas` | `cobros.ver` |
| `PATCH /cobros/:id/anulacion` | `cobros.anular` |
| `GET /pacientes/:id/citas` | `citas.ver` + `cobros.ver` |
| `GET /cobros/:id/pdf`, `GET /pagos/:id/pdf`, `GET /pacientes/me/cobros` | Sesión + identidad (R-11, R-12) |

**Rutas montadas en `/pacientes`**:
- `paciente-cobros.routes` se monta **después** de `paciente-citas.routes`, para que `GET /pacientes/me/citas` no caiga en `/:id/citas`.
- `/:id/citas` valida que `:id` sea un entero (422).
- La 006 no debe definir `/me/cobros` ni `/:id/citas` (contrato §3).
