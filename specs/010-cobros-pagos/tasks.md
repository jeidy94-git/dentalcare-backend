# Tareas: Cobros y planes de pago

**Entrada**: [plan.md](plan.md), [spec.md](spec.md) (clarificada), [research.md](research.md), [data-model.md](data-model.md), [contracts/cobros.api.md](contracts/cobros.api.md), [contracts/integracion-006-009-012.md](contracts/integracion-006-009-012.md)
**Rama**: `feature/010-cobros` (sale de `feature/008-citas`)

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[US#]**: Historia de la spec. US1 = HU-78, US2 = HU-79, US3 = HU-80, US4 = HU-81, US5 = HU-82, US6 = HU-83, US7 = HU-84, US8 = HU-85, US9 = HU-86, US10 = HU-87 y US11 = HU-88.
- **Orden**: Primero las P1 (US1–US4, US9, US10) y después las P2 (US5–US8, US11).
- **Pruebas primero**: Se escriben antes y deben fallar. El nombre de cada prueba incluye su ID (`HU-78 esc.1`, `RN-21`, `FR-019`…).
- **Fechas en las pruebas**: Las fechas de vencimiento son relativas a hoy (`sumarDias(hoy, ±n)`), para que las pruebas no caduquen. La mora se prueba con el reloj inyectado de `cartera.service`.
- **Marcado**: Al terminar una tarea se marca `[X]`.

---

## Fase 1: Preparación

- [X] T001 Agregar a `.env.example` las variables `PLAN_MAX_CUOTAS=12`, `CARTERA_ACTIVA=false`, `CONSULTORIO_NOMBRE`, `CONSULTORIO_NIT` y `CONSULTORIO_TELEFONO` · `.env.example` · R-06, R-08, R-11
- [X] T002 [P] Crear `utils/dinero.js` (`aCentavos`, `dePesos`, `sumar`, `formatoCop`) con sus pruebas · `BACKEND/src/utils/dinero.js`, `BACKEND/tests/unit/dinero.test.js` · R-02, SC-001
  - `"0.1"` + `"0.2"` = 30 centavos.
  - Más de 2 decimales, negativo o texto → `null`.
  - `formatoCop(2400000)` = `$ 2.400.000`.
- [X] T003 [P] Agregar `sumarMeses(fecha, n)` a `utils/fechas.js` (recorta al último día del mes) con sus pruebas · `BACKEND/src/utils/fechas.js`, `BACKEND/tests/unit/fechas.test.js` · R-06
  - 2027-01-31 + 1 = 2027-02-28; + 2 = 2027-03-31.
  - 2028-01-31 + 1 = 2028-02-29.
- [X] T004 [P] Crear `utils/pdf.js` (`DocumentoPdf`: `texto`, `linea`, `nuevaPagina`, `aBuffer`; WinAnsi, sin compresión) con sus pruebas · `BACKEND/src/utils/pdf.js`, `BACKEND/tests/unit/pdf.test.js` · R-11, FR-014
  - Empieza por `%PDF-1.4` y termina en `%%EOF`.
  - Los desplazamientos de `xref` apuntan a `N 0 obj`.
  - «Andrés Ñ» queda en latin1; `(` y `)` se escapan.
  - Dos páginas → `/Count 2`.

## Fase 2: Base (bloquea todas las historias)

### Base de datos

- [X] T005 Agregar a `schema.sql` la sección «Spec 010 · Cobros», con sus `DROP` en orden inverso de dependencias, según data-model.md · `schema.sql` · RN-20, RN-21, RN-22
  - Tablas COBRO (con la columna generada `id_cita_vigente` UNIQUE), COBRO_DETALLE, PAGO, PAGO_CUOTA, PLAN_PAGO, CUOTA y CONSECUTIVO.
  - Quitar la línea «(pendiente) 010-cobros-pagos VENTA, PAGO_VENTA, METODO_PAGO».
- [X] T006 Agregar la semilla de data-model.md · `seed.sql` · data-model
  - 5 cobros, sin los tratamientos 2 ni 6.
  - Solo la cita 5.
  - 2 planes, 7 cuotas, pagos con su PAGO_CUOTA y el CONSECUTIVO en 5.
- [X] T007 [P] Registrar en `CAMBIOS.md`: VENTA → COBRO (varios tratamientos, cita, descuento, anulación), PAGO_VENTA → PAGO + PAGO_CUOTA, METODO_PAGO → CHECK de `metodo`, y las tablas nuevas PLAN_PAGO, CUOTA y CONSECUTIVO · `CAMBIOS.md`
- [X] T008 Verificar que la carga completa (`npm run db:cargar`) y `recrearBaseDePruebas` funcionan, y que las suites 001, 002, 003, 007 y 008 siguen en verde con la semilla nueva · plan («Choques»)

### Puertos e integración

- [X] T009 [P] Pruebas del puerto `pacientes` ampliado · `BACKEND/tests/unit/integraciones.test.js` · R-01, contrato §2
  - `obtener` trae `celular` y `tipoDocumento`.
  - `obtenerVarios([1, 2])` → un `Map` con los 2 pacientes; `[]` → un `Map` vacío.
  - `configurar('pacientes', …)` sin `obtenerVarios` → error.
- [X] T010 Ampliar `integracion.model.pacientePorId` (+ `tipo_documento` y `celular`), agregar `pacientesPorIds`, y sumar `obtenerVarios` a `integraciones/pacientes.js` y a `CONTRATOS` · `BACKEND/src/models/integracion.model.js`, `BACKEND/src/integraciones/{pacientes,index}.js` · R-01
- [X] T011 [P] Crear `cobro.model.js` y `plan-pago.model.js`; todas las funciones aceptan el ejecutor `db|tx` · `BACKEND/src/models/` · R-03 a R-10
  - **Cobros**: `siguienteNumero`, `insertarCobro`, `insertarDetalle`, `insertarPago`, `bloquearCobro`, `buscarPorId`, `detalleDe`, `pagosDe` (con PAGO_CUOTA), `listar`/`contar`/`totales` (con filtros), `anular`, `cobroVigenteDeCita(s)`, `usosDeTratamiento` y `pendientesDeUsuario`.
  - **Planes**: `insertarPlan`, `insertarCuotas`, `bloquearPlan`, `cuotasDe`, `aplicarACuota`, `insertarPagoCuota`, `actualizarPlan`, `marcarVencidas`, `marcarEnMora`, `cuotasPendientes`/`contarPendientes` y `buscarCuota`.
- [X] T012 [P] Pruebas unitarias de las conexiones del servicio · `BACKEND/tests/unit/cobro.service.test.js` · R-01
  - Al cargar `cobro.service`, `puertos.cobros.estadoCobro` devuelve `{ cobrada: false }` exacto si la cita no está cobrada, y `{ cobrada: true, idCobro, numero }` si lo está.
  - Se registran los verificadores `cobros` (007) y `cobros_pendientes` (002).
- [X] T013 Crear el esqueleto de `cobro.service.js` con esas conexiones al cargarse, el reloj inyectable `ahora` y la función privada `#alcance(actor)` (personal o paciente) · `BACKEND/src/services/cobro.service.js` · R-01, RNF-PRI-03
- [X] T014 Montar los enrutadores en `routes/index.js` (`/cobros`, `/planes-pago`, `/cuotas`, `/pagos` y `/pacientes` después de `paciente-citas`) y declarar los permisos de cada ruta · `BACKEND/src/routes/` · R-13

**Punto de control**: Las tablas cargan, las suites anteriores siguen en verde y los puertos están conectados.

---

## Fase 3: US1 + US2 + US3 · Registrar un cobro con cita y tratamientos (P1) 🎯 MVP

- [X] T015 [P] [US1] Pruebas de integración de `POST /cobros` · `BACKEND/tests/integration/cobros.api.test.js` · FR-001, FR-002, FR-003
  - **Esc. 1**: Contado en efectivo → 201, PAGADO, número `CB-000006` y total calculado en el servidor (el precio que envíe el cliente se ignora).
  - **Esc. 2**: PLAN_PAGO → 201, PENDIENTE y `acciones.crearPlan`.
  - **Esc. 3**: Descuento mayor que el subtotal → 422 `details.descuento`; campos inválidos → 422 con todos los errores juntos.
  - **Caso límite**: Dos métodos (EFECTIVO + TARJETA) → 2 pagos; pagos que no suman el total → 422 `PAGOS_NO_CUADRAN`; TARJETA sin referencia → 422.
  - **Paciente**: Inexistente → 404; inactivo → 409.
  - **Permisos**: Sin `cobros.crear` (especialista) → 403.
  - **Número**: Dos cobros seguidos → números consecutivos.
- [X] T016 [P] [US2] Pruebas de la cita en el cobro · `BACKEND/tests/integration/cobros.api.test.js` · FR-004, FR-005, FR-006, RN-20
  - **Esc. 1**: `GET /pacientes/1/citas?estado=REALIZADA&cobrada=false` lista las realizadas sin cobro, con tratamientos y total; la cancelada no aparece; `estado=CANCELADA` → 422.
  - **Esc. 2**: Con `idCita` y sin `tratamientos` se cargan los de la cita con el precio de la cita.
  - **Esc. 3**: La cita ya cobrada → 409 `CITA_YA_COBRADA`. Dos POST simultáneos con la misma cita → uno 201 y otro 409.
  - **Esc. 4**: Quitar la cita = enviar el cobro sin `idCita` → no queda ligada.
  - **Otros casos**: Cita de otro paciente → 422; PENDIENTE → 409 `CITA_NO_REALIZADA`; CANCELADA → 409 `CITA_CANCELADA`.
  - **Puerto**: `GET /citas/:id` muestra `cobro.cobrada: true` (puerto real) y `DELETE` de una cita cobrada → 409 (HU-61).
- [X] T017 [P] [US3] Pruebas de los tratamientos del cobro · `BACKEND/tests/integration/cobros.api.test.js` · FR-007, FR-008, RN-12
  - **Esc. 1**: `GET /tratamientos?q=resina&estado=ACTIVO` (recepción) → nombre y precio; sin coincidencias → `[]`.
  - **Esc. 2**: Dos tratamientos con cantidades → detalle y total recalculado.
  - **Esc. 3**: Quitar uno = reenviar sin él → el total baja.
  - **Rechazos**: Tratamiento inactivo → 409 `TRATAMIENTO_INACTIVO`; repetido → 422; con cita + extra → la cita a su precio y el extra al precio del catálogo.
  - **RN-13**: `DELETE /tratamientos/5` (usado solo en cobros) → 409 con `usos[0].tipo = 'cobros'`.
- [X] T018 [P] [US1] Pruebas unitarias de `cobro.service.crear` con modelos simulados · `BACKEND/tests/unit/cobro.service.test.js` · R-04
  - Orden de validación y montos en centavos.
  - `ER_DUP_ENTRY` en `id_cita_vigente` → 409 `CITA_YA_COBRADA`.
  - Total 0 en contado sin pagos → PAGADO.
- [X] T019 [US1] Implementar `cobro.service.crear` · `BACKEND/src/services/cobro.service.js` · R-03, R-04, R-05
  - Validación, cita y detalle.
  - Transacción con consecutivo, cobro, detalle y pagos.
  - Bitácora `CREAR_COBRO`.
- [X] T020 [US2] Implementar `cobro.service.citasPorCobrar(idPaciente, consulta)` y la ruta `GET /pacientes/:id/citas` (`citas.ver` + `cobros.ver`) · `BACKEND/src/services/cobro.service.js`, `BACKEND/src/controllers/cobro.controller.js`, `BACKEND/src/routes/paciente-cobros.routes.js` · FR-004
- [X] T021 [US1] Crear `cobro.controller` y `cobro.routes` con `POST /cobros` (`cobros.crear`) · `BACKEND/src/controllers/cobro.controller.js`, `BACKEND/src/routes/cobro.routes.js` · FR-001

## Fase 4: US4 · Listar y ver los cobros (P1)

- [X] T022 [P] [US4] Pruebas de listado y detalle · `BACKEND/tests/integration/cobros.api.test.js` · FR-009, FR-010
  - **Esc. 1**: `GET /cobros` → número, fecha, paciente, total, forma de pago, saldo y estado; los anulados con `anulado: true`; `meta.totales` sin anulados.
  - **Esc. 2**: `GET /cobros/3` → detalle, pagos con su aplicación a cuotas, plan con sus cuotas y `acciones`.
  - **Esc. 3**: Sin cobros (base vaciada) → `data: []`, `meta.total: 0`.
  - **Otros casos**: Inexistente → 404; paciente → 403; paginación con `limit` de 1 a 100.
- [X] T023 [US4] Implementar `listar` (con `totales`), `obtener` (detalle armado) y `dePaciente` (para la 006), con las rutas `GET /cobros` y `GET /cobros/:id` (`cobros.ver`) · `BACKEND/src/services/cobro.service.js`, controlador y rutas · FR-009, FR-010, R-10

## Fase 5: US9 · Plan de pago (P1)

- [X] T024 [P] [US9] Pruebas unitarias del cálculo del plan · `BACKEND/tests/unit/plan-pago.service.test.js` · FR-019, R-06
  - 2.000.000 / 4 → 4 cuotas de 500.000.
  - 1.000.000 / 3 → 333.333, 333.333 y 333.334.
  - Con centavos (1.000.000,50 / 2) → la última absorbe los centavos.
  - QUINCENAL → +15 días; MENSUAL desde el 31 → recorta sin arrastrar.
  - Sin fecha → un período después de hoy.
- [X] T025 [P] [US9] Pruebas de integración del plan · `BACKEND/tests/integration/planes-pago.api.test.js` · FR-017, FR-018
  - **Esc. 1**: Cobro de 2.400.000, inicial 400.000 y 4 mensuales → 201, VIGENTE, 4 × 500.000 con sus vencimientos; la cuota inicial queda como PAGO `CUOTA_INICIAL` y el saldo es 2.000.000.
  - **Esc. 2**: 13 cuotas → 422 (con `PLAN_MAX_CUOTAS=12`); inicial mayor o igual que el total → 422; fecha pasada → 422.
  - **Esc. 3**: `GET /planes-pago/:id` → cronograma con valor, vencimiento y estado.
  - **Rechazos**: Cobro de contado → 409 `COBRO_DE_CONTADO`; segundo plan → 409 `PLAN_YA_EXISTE`; cobro anulado → 409; inexistente → 404.
- [X] T026 [US9] Implementar `plan-pago.service` (`calcularCuotas`, `crear`, `obtener`) con su controlador y sus rutas · `BACKEND/src/services/plan-pago.service.js`, `BACKEND/src/controllers/plan-pago.controller.js`, `BACKEND/src/routes/{cobro,plan-pago}.routes.js` · FR-017, FR-018, FR-019
  - `POST /cobros/:id/plan-pago` (`cobros.crear`).
  - `GET /planes-pago/:id` (`cobros.ver`).

## Fase 6: US10 · Abonos (P1)

- [X] T027 [P] [US10] Pruebas unitarias de `aplicarAbono(cuotas, valor)` (función pura) · `BACKEND/tests/unit/plan-pago.service.test.js` · RN-21
  - El abono va a la cuota más antigua; una cuota parcial conserva su estado y una vencida pagada pasa a PAGADA.
  - Estado resultante del plan: PAGADO, EN_MORA o VIGENTE.
- [X] T028 [P] [US10] Pruebas de integración de los abonos · `BACKEND/tests/integration/planes-pago.api.test.js` · FR-020, FR-021, FR-022
  - **Esc. 1**: Saldo de 2.000.000 y abono de 500.000 → la cuota 1 queda PAGADA, el saldo baja a 1.500.000 y se entrega el enlace al comprobante.
  - **Esc. 2**: 700.000 → cuota 1 por 500.000 y cuota 2 por 200.000.
  - **Esc. 3**: Abono mayor que el saldo → 422 `ABONO_MAYOR_AL_SALDO`.
  - **Esc. 4**: El último abono → plan y cobro PAGADOS.
  - **Otros casos**:
    - Abonar a un plan PAGADO → 409 `PLAN_NO_VIGENTE`.
    - Dos abonos simultáneos que juntos superan el saldo → uno 201 y otro 422.
    - Plan EN_MORA que se pone al día → VIGENTE.
- [X] T029 [US10] Implementar `plan-pago.service.abonar` (transacción, `FOR UPDATE`, PAGO_CUOTA, estados y bitácora `REGISTRAR_ABONO`) y la ruta `POST /planes-pago/:id/abonos` (`cobros.crear`) · `BACKEND/src/services/plan-pago.service.js`, controlador y rutas · RN-21, R-07

**Punto de control (MVP P1)**: Las historias US1–US4, US9 y US10 están en verde.

---

## Fase 7: US5 · Buscar cobros (P2)

- [X] T030 [P] [US5] Pruebas de búsqueda · `BACKEND/tests/integration/cobros.api.test.js` · FR-011
  - **Esc. 1**: `paciente=2&desde&hasta` → solo los de Carolina en ese rango, con su total.
  - **Otros filtros**: `q=CB-000003`; `q` con el documento o el nombre; `estado=ANULADO`; `formaPago=PLAN_PAGO`.
  - **Esc. 2**: Sin coincidencias → `[]`.
  - **Rechazos**: `hasta` anterior a `desde` → 422; `estado=X` → 422.
- [X] T031 [US5] Completar los filtros de `cobro.model.listar` y su validación en el servicio · `BACKEND/src/models/cobro.model.js`, `BACKEND/src/services/cobro.service.js` · FR-011

## Fase 8: US6 · Anular un cobro (P2)

- [X] T032 [P] [US6] Pruebas de la anulación · `BACKEND/tests/integration/cobros.api.test.js` · FR-012, FR-013, RN-22
  - **Esc. 1**: Contado → 200 y `anulado: true`; la cita vuelve a `GET /pacientes/:id/citas?cobrada=false` y se puede cobrar de nuevo; la bitácora tiene `ANULAR_COBRO`.
  - **Esc. 2**: Ya anulado → 409 `COBRO_YA_ANULADO`.
  - **Esc. 3**: Con plan y abonos, sin devolución → 409 `DEVOLUCION_REQUERIDA { abonado }`; con un valor distinto → 422; con la devolución correcta → 200, el plan ANULADO y la devolución guardada.
  - **Otros casos**: Recepción → 403; motivo corto → 422; `meta.totales` excluye el anulado.
- [X] T033 [US6] Implementar `cobro.service.anular` y `PATCH /cobros/:id/anulacion` (`cobros.anular`) · servicio, controlador y rutas · R-09

## Fase 9: US7 · Comprobante en PDF (P2)

- [X] T034 [P] [US7] Pruebas del comprobante · `BACKEND/tests/integration/cobros.api.test.js` · FR-014, FR-015, FR-022
  - **Esc. 1**: `GET /cobros/3/pdf` → 200 `application/pdf`, `inline`; el contenido tiene el nombre del consultorio, `CB-000003`, el paciente, los tratamientos, los pagos y el saldo. Con `?descargar=true` → `attachment`.
  - **Esc. 2**: Paciente con un cobro ajeno → 403; con el propio → 200.
  - **Otros casos**:
    - `GET /pagos/:id/pdf` → el comprobante del abono con su distribución.
    - Cobro anulado → la marca «ANULADO».
    - Inexistente → 404 en el sobre JSON.
- [X] T035 [US7] Implementar `comprobante.service` (cobro y abono, con salto de página) y las rutas `GET /cobros/:id/pdf` y `GET /pagos/:id/pdf` (sesión + identidad) · `BACKEND/src/services/comprobante.service.js`, `BACKEND/src/routes/{cobro,pago}.routes.js` · R-11

## Fase 10: US8 · Mis pagos (P2)

- [X] T036 [P] [US8] Pruebas del portal · `BACKEND/tests/integration/portal-cobros.api.test.js` · FR-016, RNF-PRI-03
  - **Esc. 1**: Andrés ve solo sus cobros con tratamientos, total, pagado, saldo y `proximasCuotas`.
  - **Esc. 2**: `acciones.anular: false`; `PATCH /cobros/:id/anulacion` con su token → 403.
  - **Otros casos**: Un usuario del personal en `/pacientes/me/cobros` → 403; `GET /pacientes/me/citas` (008) sigue funcionando (orden de montaje).
- [X] T037 [US8] Implementar `cobro.service.misCobros` y `portal-cobros.controller` con `GET /pacientes/me/cobros` · `BACKEND/src/services/cobro.service.js`, `BACKEND/src/controllers/portal-cobros.controller.js`, `BACKEND/src/routes/paciente-cobros.routes.js` · FR-016

## Fase 11: US11 · Pagos pendientes (P2)

- [X] T038 [P] [US11] Pruebas unitarias de `cartera.service` con el reloj inyectado · `BACKEND/tests/unit/cartera.service.test.js` · FR-024
  - `actualizarMora` es idempotente.
  - `diasMora` se calcula en Bogotá.
  - Correo con el valor y la fecha de la cuota; fallo del correo → 503.
- [X] T039 [P] [US11] Pruebas de integración de la cartera · `BACKEND/tests/integration/cartera.api.test.js` · FR-023, FR-024, FR-025
  - **Esc. 1**: `GET /cuotas` → las que vencen hoy y las vencidas, con paciente, celular, cuota, valor, días de mora y saldo; no aparecen las de planes anulados ni las futuras.
  - **Esc. 2**: Una cuota con vencimiento ayer → tras la pasada, VENCIDA y plan EN_MORA; un abono que la cubre → plan VIGENTE.
  - **Esc. 3**: `POST /cuotas/:id/recordatorio` → 201 y un correo en la bandeja con el valor y la fecha.
  - **Rechazos**: Cuota PAGADA → 409; inexistente → 404; especialista → 403.
- [X] T040 [US11] Implementar `cartera.service` (`actualizarMora`, `pendientes`, `recordar`), su controlador, `cuota.routes` y `scripts/cartera.js` (`npm run cartera`), más el intervalo opcional en `index.js` con `CARTERA_ACTIVA` · `BACKEND/src/services/cartera.service.js`, `BACKEND/src/controllers/cartera.controller.js`, `BACKEND/src/routes/cuota.routes.js`, `BACKEND/scripts/cartera.js`, `BACKEND/index.js`, `BACKEND/package.json` · R-08

---

## Fase 12: Cierre

- [X] T041 [P] Prueba de 002: `DELETE /usuarios/:id` de un paciente inactivo con un cobro PENDIENTE → 409 `USUARIO_CON_PENDIENTES` con `cobros_pendientes` · `BACKEND/tests/integration/cobros.api.test.js` · RN-05
- [X] T042 Agregar la carpeta «010 - Cobros» a `scripts/generar-postman.js` (cada escenario con su caso de éxito y su caso de error, con variables encadenadas `idCobro`, `idPlanPago`, `idPago` e `idCuota`) y regenerar la colección · `BACKEND/scripts/generar-postman.js`, `postman/` · constitución VI, C8
- [X] T043 Ejecutar `npm test` (todas las suites: 001, 002, 003, 007, 008 y 010) y `npm run test:postman`, y corregir hasta que todo pase · —
- [X] T044 Retirar el código v2 que se reemplazó (`legacy/services/venta.js`, `legacy/services/metodoPago.js`, `legacy/models/Venta.js`, `legacy/models/PagoVenta.js`, `legacy/models/MetodoPago.js`) y actualizar `legacy/README.md` (fila 010 movida a «Ya reescritos», y una nota de que `tablero.js` consulta tablas que ya no existen) · `BACKEND/legacy/`
- [X] T045 [P] Actualizar `README.md` (sección Spec 010: endpoints, reglas, PDF, cartera, `npm run cartera` y variables) y la nota del puerto `pacientes` ampliado en el contrato de la 008 · `README.md`, `specs/008-citas/contracts/integracion-004-005-006.md`
- [X] T046 Ejecutar quickstart.md contra `dentalcare_dev` con el servidor real y anotar el resultado · `specs/010-cobros-pagos/quickstart.md`
- [X] T047 Análisis final (`/speckit.analyze`): cada FR tiene su prueba, cada RN tiene una prueba de éxito y otra de rechazo, cada escenario tiene su prueba con ID y no hay secretos en el repositorio · `tasks.md`
  - **Resultado (2026-11-28)**: FR-001 a FR-025 con al menos una prueba cada uno; RN-20, RN-21 y RN-22 con caso de éxito y de rechazo; los 32 escenarios de HU-78 a HU-88 y los 2 casos límite con prueba nombrada por su ID. Jest 519/519 (cobertura de líneas 97,9 %), Newman 248 peticiones y 879 aserciones sin fallos. En Git solo está `.env.example`; el entorno de Postman conserva el texto de ejemplo en `jwtSecret`.
  - **Desviaciones del plan, documentadas**: el listado de cobros une PACIENTE → USUARIO por las columnas del contrato, como la 008 (research R-01, contrato §2); la prueba HU-54 esc. 2 de la 007 ahora vacía COBRO antes de TRATAMIENTO; la colección Postman omite la prueba C3 en las respuestas `application/pdf`.
- [X] T048 Commits con trazabilidad (`feat(010): … [HU-xx][RF-PAG-yy]`) y `git push origin feature/010-cobros` · Git C7
- [X] T049 PR `feature/010-cobros → develop`: **abierto como PR #9** (su rama apunta a `63907da`, el último commit de `feature/010-cobros`). Se fusiona **después** del #3 (003), el #7 (007) y el #8 (008). Hasta entonces, su diff también muestra los commits de esas specs, y además `053873c` (CODEOWNERS) y `63907da` (identidad visual), que no son de cobros · Git C7 · **Hecho: PR #9 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**
  - **Auditoría (2026-11-29)**: Endpoints, FR-001 a FR-025, RN-20 a RN-22 y los 32 escenarios están cubiertos y probados. Cierre menor en `feature/010-cobros-cierre`: se agregaron las pruebas de bitácora de `CREAR_PLAN_PAGO` y `REGISTRAR_ABONO` (RNF-SEG-07) en `planes-pago.api.test.js`.
  - **Pendiente de confirmar con el PO** (no bloquea; implementado con la opción indicada):
    - **TBD-04**: Máximo de cuotas del plan. Hoy se configura con `PLAN_MAX_CUOTAS` y vale 12 por defecto.
    - **Devolución al anular un cobro de contado**: Hoy es opcional; solo se exige en cobros a plazos con abonos (HU-83 esc. 3).
  - **Sin evidencia automatizada**: SC-003 (pagos pendientes en menos de 3 s) se apoya en el índice `(estado, fecha_vencimiento)` de CUOTA, sin medición registrada. SC-002 depende del frontend.

## Dependencias

- La Fase 2 bloquea todo. T005 → T006 → T008. T010 y T011 → T013.
- **US1 a US3 (Fase 3)** → US4, US9 y US6. US9 → US10 → US11. US1 → US7 y US8. US5 extiende el listado de US4.
- **Paralelo [P]**: Las pruebas de cada fase entre sí; los utilitarios T002 a T004; los modelos T011.
