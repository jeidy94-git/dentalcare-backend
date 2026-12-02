# Tareas: Citas (+ festivos de Colombia)

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/citas.api.md](contracts/citas.api.md), [contracts/integracion-004-005-006.md](contracts/integracion-004-005-006.md)
**Rama**: `feature/008-citas`

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[US#]**: Historia de la spec (US1 = HU-56 … US15 = HU-70; **US16 = calendario de festivos**, FR-027).
- **Pruebas primero**: Las pruebas se escriben antes y deben fallar. El nombre de cada prueba incluye su ID (`HU-56`, `RN-14`, `RN-28`, `FR-026`…).
- **Fechas en las pruebas**: Se calculan relativas a hoy con un helper que busca el próximo día hábil no festivo, para que las pruebas no caduquen.
- **Marcado**: Al terminar una tarea se marca `[X]`.

---

## Fase 1: Preparación

- [X] T001 Agregar a `.env.example` las variables `FESTIVOS_MODO`, `FESTIVOS_URL`, `FESTIVOS_TIMEOUT_MS`, `FESTIVOS_EXCLUIR`, `FESTIVOS_INCLUIR`, `RECORDATORIOS_ACTIVOS`, `RECORDATORIO_ESPERA_MS` y `CONSULTORIO_DIRECCION`. En `tests/setup.js`, fijar `FESTIVOS_MODO=local` y `RECORDATORIO_ESPERA_MS=0` (sin red, deterministas) · `.env.example`, `BACKEND/tests/setup.js` · R-02, R-11
- [X] T002 [P] Ampliar `utils/fechas` con `ahoraBogota()`, `inicioDe(fecha, hora)`, `sumarMinutos(hora, min)`, `diaSemana(fecha)` (1 = lunes) y `rangoFechas`, con sus pruebas unitarias. Agregar el helper de pruebas `proximoDiaHabil(diaSemana, { semanas })`, que salta festivos · `BACKEND/src/utils/fechas.js`, `BACKEND/tests/unit/fechas.test.js`, `BACKEND/tests/helpers/fechas.js` · R-04

## Fase 2: Base (bloquea todas las historias)

### Base de datos

- [X] T003 Agregar las tablas a `schema.sql` según data-model.md (con su `DROP` y sus índices) · `schema.sql` · R-01, RN-14
  - Mínimas de otras specs: `ESPECIALISTA` (sección «PROPIEDAD DE LA SPEC 004»), `HORARIO` y `NOVEDAD` («PROPIEDAD DE LA SPEC 005»).
  - Propias: `CITA` y `CITA_TRATAMIENTO`.
- [X] T004 Actualizar la semilla (las pendientes en diciembre de 2026 sin el día 8; ninguna con el tratamiento 6) · `seed.sql` · data-model
  - 2 especialistas, 11 franjas de horario y 1 novedad VIGENTE.
  - 6 citas con sus tratamientos.
  - RECEPCIONISTA recibe `citas.editar`.
- [X] T005 [P] Registrar en `CAMBIOS.md`: las tablas mínimas (y quién las amplía), CITA y CITA_TRATAMIENTO (frente a la CITA v2: `fecha_hora` → `fecha` + horas, tratamientos N:M en lugar de `id_servicio`, estados nuevos), la semilla y el permiso nuevo · `CAMBIOS.md`

### Festivos (RN-28)

- [X] T006 [P] Pruebas unitarias de `festivos.service` con `fetch` simulado · `BACKEND/tests/unit/festivos.service.test.js` · RN-28, FR-026, FR-027
  - **Cálculo local 2026**: Coincide con las 18 fechas de ley que devolvió Nager.Date; la Pascua da Jueves Santo el 2 de abril; la Ley Emiliani mueve San José al 23 de marzo.
  - **Modo api**:
    - Primera consulta → `nager`; segunda → `cache`.
    - Tiempo agotado, HTTP 5xx o carga inválida → `calculo-local`, que no se cachea (la siguiente vuelve a intentar la API).
  - **Ajustes**: `FESTIVOS_EXCLUIR` y `FESTIVOS_INCLUIR`.
  - **`esFestivo`**: Navidad → `{ festivo: true, nombre: 'Navidad' }`.
  - **Año**: Fuera de 2000–2100 → 422.
- [X] T007 Crear `festivos.service.js` (`fetch` nativo con `AbortSignal.timeout`, caché de 24 h por año, cálculo local, ajustes, `festivosDe(anio)` y `esFestivo(fecha)`) · `BACKEND/src/services/festivos.service.js` · R-02

### Puertos e integración con 004, 005 y 006

- [X] T008 [P] Pruebas unitarias de los puertos · `BACKEND/tests/unit/integraciones.test.js` · R-01
  - `configurar` reemplaza la implementación; un nombre desconocido o un método faltante → error.
  - Por defecto, `alertas` devuelve `[]` y `cobros`, `{ cobrada: false }`.
  - `agenda.franjasDelDia`:
    - Novedad VIGENTE → solo su franja.
    - Si no, las franjas activas del día de la semana.
    - Sin horario → `[]`.
- [X] T009 Crear `models/integracion.model.js` (SQL de las tablas mínimas, solo para los puertos) e `integraciones/{index,especialistas,agenda,pacientes,alertas,cobros}.js` · `BACKEND/src/integraciones/`, `BACKEND/src/models/integracion.model.js` · R-01
- [X] T010 [P] Crear `cita.model.js`; todas las funciones aceptan el ejecutor `db|tx` · `BACKEND/src/models/cita.model.js` · R-05, R-06, R-12
  - `listar` y `contar` (filtros, alcance y `q`).
  - `buscarPorId`.
  - `tratamientosDe(ids[])`, en una sola consulta.
  - `cruces(...)`.
  - `bloquearEspecialista` y `bloquearPaciente` (`FOR UPDATE`).
  - `crear`.
  - `actualizarConVersion`.
  - `reemplazarTratamientos`, `agregarTratamientos` y `quitarTratamiento`.
  - `cambiarEstado`.
  - `eliminar`.
  - `pendientesParaRecordatorio` y `marcarRecordatorio`.
  - `usosDeTratamiento` y `futurasDeEspecialistaPorUsuario`.
- [X] T011 Crear el esqueleto de `cita.service.js` · `BACKEND/src/services/cita.service.js` · R-03, R-08
  - `alcanceDe(actor)`.
  - `obtenerPorId` (404) y `exigirAlcance` (403).
  - Al cargarse, registra el verificador `citas` en `tratamientoService.usos` (RN-13 de la spec 007) y `citas_futuras` en `pendientes.service` (HU-16 esc. 3 de la spec 002).
- [X] T012 **Compatibilidad con las specs ya fusionadas**: actualizar lo que asumía que no había citas. `npm test` y `npm run test:postman` deben quedar en verde · `BACKEND/tests/integration/usuarios.api.test.js`, `BACKEND/tests/integration/tratamientos.api.test.js`, `BACKEND/scripts/generar-postman.js` · R-08
  - **Spec 002**: La prueba de HU-16 y la carpeta 002 de Postman inactivan a Roberto, que ahora tiene citas futuras. Pasan a usar un especialista sin citas, y se agrega la prueba **real** de HU-16 esc. 3 (409 `CITAS_POR_REASIGNAR` con la lista de citas).
  - **Spec 007**: El verificador simulado `citas` se reemplaza por una cita real con el tratamiento 2 → 409 `TRATAMIENTO_EN_USO`.
- [X] T013 Crear los enrutadores `cita.routes.js` (`/citas`, con `/festivos` antes de `/:id`), `disponibilidad.routes.js`, `especialista-citas.routes.js` (`/especialistas`) y `paciente-citas.routes.js` (`/pacientes`), con `autenticar`, y registrarlos · `BACKEND/src/routes/` · contrato §4

**Punto de control**: Jest y Newman en verde (001, 002, 003 y 007 sin regresiones).

---

## Fase 3: Historias P1 (MVP) 🎯

### US16: Calendario de festivos (FR-027 · requerimiento del PO)

- [X] T014 [P] [US16] Pruebas de integración de `GET /citas/festivos`: 2026 en modo local (18, Navidad incluida); `anio` por defecto; `anio=1990` → 422; sin token → 401; un paciente también puede consultarlo · `BACKEND/tests/integration/festivos.api.test.js` · FR-027
- [X] T015 [US16] Controlador y `GET /citas/festivos` (solo autenticación) · `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-027

### US1: Registrar una cita (HU-56)

- [X] T016 [P] [US1] Pruebas unitarias de `crear`, con puertos y reloj simulados · `BACKEND/tests/unit/cita.service.test.js` · RF-CIT-01..04, RN-14, RN-28
  - **Éxito**: PENDIENTE, con `horaFin` propuesta = inicio + Σ duraciones y el precio vigente guardado.
  - **Fecha y validaciones**:
    - Festivo → 422 `FECHA_FESTIVA` con el `localName`.
    - Fecha pasada → 422.
    - Campos vacíos o sin tratamiento → 422.
    - Tratamientos repetidos → 422.
  - **Referencias**:
    - Paciente o especialista inexistente → 404; inactivo → 409.
    - Tratamiento inactivo → 409 `TRATAMIENTO_INACTIVO`.
  - **Agenda**:
    - Fuera de franja o entre franjas → 409 `FUERA_DE_HORARIO` con `details.franjas`.
    - Novedad VIGENTE que lo excluye → 409.
    - Cruce con el especialista → 409 `CRUCE_ESPECIALISTA`; cruce del paciente con otro especialista → 409 `CRUCE_PACIENTE`.
    - Los extremos que solo se tocan no cuentan como cruce.
  - **Alcance**: Paciente o especialista → 403.
- [X] T017 [P] [US1] Pruebas de integración de los escenarios 1–4 · `BACKEND/tests/integration/citas.api.test.js` · HU-56
  - **Escenarios**:
    - 1: Lunes hábil 09:00 → 201.
    - 2: Cruce → 409.
    - 3: Fuera de horario y novedad → 409 con las franjas.
    - 4: → 422.
  - **Festivo**: El 25 de diciembre → 422 «Navidad».
  - **Concurrencia** (SC-001): Dos `POST` simultáneos → exactamente un 201 y un 409.
  - **Disponibilidad**: `GET /especialistas/:id/disponibilidad` devuelve espacios cada 15 min sin el ocupado; en un día festivo, `[]`.
- [X] T018 [US1] `cita.service.crear` (transacción con `FOR UPDATE`), `disponibilidad.service` (franjas, festivos, citas y pasos de 15 min), controladores y rutas `POST /citas` (`citas.crear`) y `GET /especialistas/:id/disponibilidad` (`citas.ver`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/services/disponibilidad.service.js`, `BACKEND/src/controllers/`, `BACKEND/src/routes/` · FR-001..004, FR-026

### US2: Ver la agenda de citas (HU-57)

- [X] T019 [P] [US2] Pruebas de integración · `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-05, RF-CIT-06
  - Escenario 1: Agenda del día por `desde`/`hasta`, con paciente, horas, tratamientos, descripción, estado y `recordatorio`.
  - Escenario 2: Semana y lista con las mismas citas.
  - Escenario 3: Realizada o cancelada → `acciones: ['ver']`.
  - Escenario 4: Sin citas → `[]`.
  - Paginación y alcance: un especialista solo ve las suyas.
- [X] T020 [US2] `cita.service.listar` (alcance forzado y tratamientos sin N+1) + controlador + `GET /citas` (`citas.ver`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-005, FR-006

### US5: Editar una cita (HU-60)

- [X] T021 [P] [US5] Pruebas unitarias de `actualizar` · `BACKEND/tests/unit/cita.service.test.js` · RF-CIT-09, RF-CIT-10, RN-15, RN-28
  - **Éxito**: A más de 48 h.
  - **Bloqueos de tiempo y estado**:
    - A menos de 48 h → 409 `CITA_PROXIMA` con `sugerencia: 'cancelar'`.
    - Realizada o cancelada → 409 `CITA_NO_EDITABLE`.
  - **Agenda nueva**:
    - Ocupada → 409.
    - Fuera de horario → 409.
    - Festivo → 422.
  - **Formulario**:
    - `updatedAt` viejo → 409 `DATOS_DESACTUALIZADOS`.
    - `tratamientos` reemplaza el conjunto completo.
- [X] T022 [P] [US5] Pruebas de integración de los escenarios 1–4 (`GET /citas/:id` precarga con los tratamientos) · `BACKEND/tests/integration/citas.api.test.js` · HU-60
- [X] T023 [US5] `cita.service.actualizar` + controlador + `PUT /citas/:id` (`citas.editar`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-009, FR-010

### US7: Cambiar el estado de una cita (HU-62)

- [X] T024 [P] [US7] Pruebas unitarias y de integración · `BACKEND/tests/unit/cita.service.test.js`, `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-13, RF-CIT-14, RN-15
  - Escenario 1: Realizada.
  - Escenario 2: Cancelada con motivo, que libera el espacio (se puede volver a agendar esa hora); cancelar sin motivo → 422.
  - Escenario 3: Desde realizada o cancelada → 409.
  - El especialista cambia el estado de **su** cita → 200; la de otro → 403.
  - Un paciente → 403.
- [X] T025 [US7] `cita.service.cambiarEstado` + controlador + `PATCH /citas/:id/estado` (`citas.cambiar_estado`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-013, FR-014

### US8: Añadir tratamientos a una cita (HU-63)

- [X] T026 [P] [US8] Pruebas de agregar tratamientos · `BACKEND/tests/unit/cita.service.test.js`, `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-15, RN-14
  - Escenario 1: «Resina» y otro activo → con su precio vigente.
  - Escenario 2: Repetido → 409 `TRATAMIENTO_REPETIDO`.
  - Escenario 3: Inactivo → 409.
  - Cita realizada → 409.
- [X] T027 [US8] `cita.service.agregarTratamientos` + `POST /citas/:id/tratamientos` (`citas.editar`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-015

### US11: Ver mi agenda como especialista (HU-66)

- [X] T028 [P] [US11] Pruebas de integración · `BACKEND/tests/integration/portal-citas.api.test.js` · RF-CIT-18, RNF-PRI-03
  - Escenario 1: Con login real de Roberto, solo sus citas del día o la semana.
  - Escenario 2: Detalle de su cita con `alertas` y `idPaciente` (acceso a la historia).
  - Un no especialista → 403.
- [X] T029 [US11] `GET /especialistas/me/citas` (identidad por el puerto) · `BACKEND/src/controllers/portal-citas.controller.js`, `BACKEND/src/routes/especialista-citas.routes.js` · FR-018

### US12: Ver mis citas como paciente (HU-67)

- [X] T030 [P] [US12] Pruebas de integración · `BACKEND/tests/integration/portal-citas.api.test.js` · RF-CIT-19, RNF-PRI-03
  - Escenario 1: El paciente ve solo sus citas.
  - Escenario 2: `GET /citas/:id` de otro paciente → **403**.
  - `GET /citas` como paciente devuelve solo las suyas.
- [X] T031 [US12] `GET /pacientes/me/citas` · `BACKEND/src/controllers/portal-citas.controller.js`, `BACKEND/src/routes/paciente-citas.routes.js` · FR-019

### US13: Solicitar una cita como paciente (HU-68)

- [X] T032 [P] [US13] Pruebas de solicitar una cita · `BACKEND/tests/unit/disponibilidad.service.test.js`, `BACKEND/tests/integration/portal-citas.api.test.js` · RF-CIT-20, RF-CIT-21, RN-28
  - **Unitarias de disponibilidad**:
    - Espacios cada 15 min dentro de las franjas.
    - Excluye los ocupados, los pasados (hoy) y los festivos.
    - Rango de más de 31 días → 422.
  - **Integración**:
    - Escenario 1: Disponibilidad de la próxima semana.
    - Escenario 2: Confirmar → 201 `origen: PACIENTE` y correo en la bandeja.
    - Escenario 3: Espacio tomado un instante antes → 409 con `details.alternativas`.
    - Escenario 4: Ya tiene una cita a esa hora → 409 `CRUCE_PACIENTE`.
    - Fecha festiva → 422.
- [X] T033 [US13] `GET /disponibilidad` y `POST /pacientes/me/citas` (`idPaciente` sale de la identidad; correo de confirmación) · `BACKEND/src/services/`, `BACKEND/src/controllers/portal-citas.controller.js`, `BACKEND/src/routes/` · FR-020, FR-021

### US14: Reprogramar o cancelar mi cita (HU-69)

- [X] T034 [P] [US14] Pruebas de reprogramar y cancelar · `BACKEND/tests/unit/cita.service.test.js`, `BACKEND/tests/integration/portal-citas.api.test.js` · RF-CIT-22, RF-CIT-23, RN-16, RN-28
  - Escenario 1: Reprogramar a más de 24 h → 200 y correo.
  - Escenario 2: Cancelar con motivo → 200, libera el espacio y envía correo.
  - Escenario 3: A menos de 24 h → 409 `FUERA_DE_PLAZO` «Comuníquese con el consultorio».
  - Reprogramar a festivo → 422.
  - Cita de otro paciente → 403.
- [X] T035 [US14] `PUT /pacientes/me/citas/:id` y `PATCH /pacientes/me/citas/:id/cancelacion` · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/portal-citas.controller.js`, `BACKEND/src/routes/paciente-citas.routes.js` · FR-022, FR-023

**Punto de control del MVP**: US16, US1, US2, US5, US7, US8, US11, US12, US13 y US14 en verde.

---

## Fase 4: Historias P2 y P3

### US3: Ver el detalle de una cita (HU-58)

- [X] T036 [P] [US3] Pruebas: el detalle trae paciente, `alertas` (puerto simulado con una alergia → visible, RNF-SAF-01), especialista, horas, tratamientos con precio, total, estado y `cobro.cobrada`; inexistente → 404 · `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-07
- [X] T037 [US3] `cita.service.obtenerDetalle` (alertas y cobro por puertos) + `GET /citas/:id` (`citas.ver`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-007

### US4: Buscar citas (HU-59)

- [X] T038 [P] [US4] Pruebas de buscar citas · `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-08
  - Escenario 1: Paciente + estado pendiente → solo esas.
  - Por `q` (nombre o documento), `fecha` y `especialista`.
  - Escenario 2: Sin resultados → `[]`.
  - Filtros inválidos → 422.
- [X] T039 [US4] Filtros de búsqueda en `cita.model.listar`/`contar` y su validación · `BACKEND/src/models/cita.model.js`, `BACKEND/src/services/cita.service.js` · FR-008

### US9: Quitar un tratamiento de una cita (HU-64)

- [X] T040 [P] [US9] Pruebas: escenario 1, quitar uno de dos → 200; escenario 2, el único → 409 `ULTIMO_TRATAMIENTO`; no asignado → 404 · `BACKEND/tests/unit/cita.service.test.js`, `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-16, RN-14
- [X] T041 [US9] `cita.service.quitarTratamiento` (transacción que recuenta) + `DELETE /citas/:id/tratamientos/:idTratamiento` (`citas.editar`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-016

### US10: Listar los tratamientos de una cita (HU-65)

- [X] T042 [P] [US10] Prueba: escenario 1, cada tratamiento con su precio y el total calculado en el servidor · `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-17
- [X] T043 [US10] `GET /citas/:id/tratamientos` (`citas.ver`, con alcance) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-017

### US6: Eliminar una cita (HU-61)

- [X] T044 [P] [US6] Pruebas de eliminar · `BACKEND/tests/unit/cita.service.test.js`, `BACKEND/tests/integration/citas.api.test.js` · RF-CIT-11, RF-CIT-12
  - Escenario 1: Cancelada sin cobro → 200.
  - Escenario 2: Pendiente → 409 con `sugerencia: 'cancelar'`.
  - Escenario 3: Realizada → 409; cobrada (puerto `cobros` simulado) → 409.
  - El Recepcionista sin `citas.eliminar` → 403.
- [X] T045 [US6] `cita.service.eliminar` + `DELETE /citas/:id` (`citas.eliminar`) · `BACKEND/src/services/cita.service.js`, `BACKEND/src/controllers/cita.controller.js`, `BACKEND/src/routes/cita.routes.js` · FR-011, FR-012

### US15: Recordar las citas a los pacientes (HU-70)

- [X] T046 [P] [US15] Pruebas unitarias de `recordatorio.service`, con reloj y correo simulados · `BACKEND/tests/unit/recordatorio.service.test.js` · RF-CIT-24, RF-CIT-25
  - Escenario 1: Cita de mañana 09:00 con el proceso a las 09:00 de hoy → correo con fecha, hora, especialista, dirección y enlace para cancelar; queda ENVIADO.
  - No se reenvía.
  - Las que están fuera de la ventana no se envían.
  - Escenario 2: 3 fallos → `recordatorio: 'FALLIDO'` y no se reintenta en la siguiente pasada.
- [X] T047 [US15] `recordatorio.service.enviarPendientes(ahora)`, `scripts/recordatorios.js` (`npm run recordatorios`) e intervalo opcional en `index.js` (`RECORDATORIOS_ACTIVOS`) · `BACKEND/src/services/recordatorio.service.js`, `BACKEND/scripts/recordatorios.js`, `BACKEND/index.js`, `BACKEND/package.json` · FR-024, FR-025

---

## Fase 5: Cierre y verificación

- [X] T048 Eliminar `legacy/services/cita.js` y `legacy/models/Cita.js` y actualizar `legacy/README.md`. **No tocar** los archivos v2 de las specs 004, 005 y 006 · `BACKEND/legacy/` · R-13
- [X] T049 Agregar a Postman la carpeta «008 - Citas», con éxito y errores 401/403/404/409/422 por historia, el calendario de festivos y el festivo rechazado. Usar fechas dinámicas (script que busca el próximo lunes hábil) y correr `npm run test:postman` sin fallos · `BACKEND/scripts/generar-postman.js`, `postman/` · C8
- [X] T050 [P] Actualizar el README: endpoints de citas y portales, festivos (Nager.Date, respaldo y ajustes), recordatorios y enlace al contrato de integración para las compañeras · `README.md`
- [X] T051 [P] Ejecutar `quickstart.md` contra el servidor real y `dentalcare_dev`, incluido `GET /citas/festivos` en modo `api` contra Nager.Date (con red) · `specs/008-citas/quickstart.md`
- [X] T052 `npm run test:coverage` en verde; RN-14, RN-15, RN-16 y RN-28 con caso de éxito y de rechazo · `BACKEND/`
- [X] T053 `/speckit.analyze` · `specs/008-citas/`
  - **Resultado del análisis (2026-11-28)**:
    - Los 27 FR tienen al menos una prueba, y los 44 escenarios de HU-56 a HU-70 tienen una prueba con su ID (`HU-xx esc.N`).
    - RN-14, RN-15, RN-16 y RN-28 se prueban con caso de éxito y de rechazo.
    - `cita.model` une PACIENTE y ESPECIALISTA solo por las columnas del contrato de integración.
    - Se agregaron las funciones del contrato §3 (`pendientesFuturasDeEspecialista`, `dePaciente`), que faltaban, y una prueba de integración de los recordatorios contra MySQL.
    - Queda para la 009 la regla v2 `CITA_CON_CONSULTA` (anotada en el contrato y en `legacy/README.md`).
    - Sin otras inconsistencias.
  - FR-001..027 con tarea y prueba; escenarios HU-56..70.
  - Sin SQL fuera de `models/`.
  - Ninguna consulta a ESPECIALISTA, HORARIO, NOVEDAD ni PACIENTE fuera de `integracion.model` (solo los puertos).
- [X] T054 Abrir el PR `feature/008-citas` → `develop` **después de fusionar la 003 y la 007** (research R-14), con la trazabilidad HU/RF y el contrato de integración destacado para las compañeras · GitHub · **Hecho: PR #8 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**

---

## Dependencias y orden

```
Fase 1 ──> Fase 2 (T003–T013) ──> US16 ──> US1 ──> US2 ──> US5, US7, US8 ──> US11, US12 ──> US13 ──> US14   (MVP)
                                                     └──> US3, US4, US9, US10, US6, US15 (P2/P3) ──> Fase 5
```

- **Festivos**: T006 → T007 → T016, porque la validación de festivos se usa en `crear`.
- **Puertos**: T008 → T009 → T011.
- **Compatibilidad**: T011 → T012, porque los verificadores reales cambian el comportamiento de 002 y 007.
- **Citas**: Las tareas de `cita.service.js` van en serie (mismo archivo).

## Cobertura FR → tareas

| FR | Tareas | | FR | Tareas |
|---|---|---|---|---|
| FR-001..004 | T016–T018 | | FR-015 | T026–T027 |
| FR-005, FR-006 | T019–T020 | | FR-016 | T040–T041 |
| FR-007 | T036–T037 | | FR-017 | T042–T043 |
| FR-008 | T038–T039 | | FR-018 | T028–T029 |
| FR-009, FR-010 | T021–T023 | | FR-019 | T030–T031 |
| FR-011, FR-012 | T044–T045 | | FR-020, FR-021 | T032–T033 |
| FR-013, FR-014 | T024–T025 | | FR-022, FR-023 | T034–T035 |
| FR-024, FR-025 | T046–T047 | | FR-026 (RN-28) | T006–T007, T016–T018, T021, T032, T034 |
| FR-027 (RN-28) | T006–T007, T014–T015 | | RN-14 / SC-001 | T016–T018, T026, T040 |
| RN-15 | T021, T024 | | RN-16 | T034–T035 |
| RNF-PRI-03 | T011, T016, T019, T024, T028–T031 | | RNF-SAF-01 | T009, T028, T036 |
