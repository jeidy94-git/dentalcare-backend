# Feature Specification: Horarios, novedades y asistencia

**Feature Branch**: `005-horarios-novedades`  
**Created**: 2026-11-21  
**Status**: Draft  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.5 · **Historias**: HU-32 – HU-41  
**Input**: "Define el horario semanal de atención de cada especialista (base de la agenda), registra las novedades puntuales de horario y controla la asistencia del personal. Actores: Administrador, Recepcionista, Especialista."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Configurar el horario de un especialista (Prioridad: P1) · HU-32

**Como** Administrador, **quiero** registrar las franjas semanales de atención de un especialista, **para** que la agenda solo ofrezca citas cuando el especialista atiende.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite que la agenda solo ofrezca citas cuando el especialista atiende.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/horarios` y en la pantalla «Especialistas › Detalle › Horario semanal», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un especialista activo, **cuando** registro lunes de 08:00 a 12:00 y de 14:00 a 18:00 en el consultorio 2, **entonces** las dos franjas quedan activas y la agenda las muestra disponibles.
2. **Dado** una franja de 10:00 a 13:00 el mismo lunes, **cuando** la registro, **entonces** el sistema la rechaza por superposición (409).
3. **Dado** una hora de fin anterior o igual a la de inicio, **cuando** guardo, **entonces** el sistema la rechaza (422).

### Historia 2 — Consultar, editar e inactivar horarios (Prioridad: P1) · HU-33

**Como** Administrador o Recepcionista, **quiero** consultar los horarios de los especialistas y ajustarlos, **para** mantener la agenda alineada con la disponibilidad real.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantener la agenda alineada con la disponibilidad real.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/horarios?especialista&dia&estado`, `GET /api/v1/horarios/:id`, `PUT /api/v1/horarios/:id` y en la pantalla «Horarios (listado por especialista)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** horarios registrados, **cuando** filtro por especialista o por día, **entonces** veo las franjas con hora de inicio, fin, consultorio y estado.
2. **Dado** una franja sin citas futuras, **cuando** cambio su hora de fin o la inactivo, **entonces** el cambio se aplica a la agenda.
3. **Dado** una franja con citas futuras que quedarían por fuera, **cuando** intento reducirla o inactivarla, **entonces** el sistema lista las citas afectadas y lo impide hasta reasignarlas (409).

### Historia 3 — Registrar una novedad de horario (Prioridad: P2) · HU-34

**Como** Administrador, **quiero** registrar una novedad de entrada y salida de un especialista en una fecha con su motivo, **para** reflejar los cambios puntuales de horario.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite reflejar los cambios puntuales de horario.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/novedades` y en la pantalla «Horarios › Novedades › Nueva novedad», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un especialista, **cuando** registro para el 10/12/2026 entrada 13:00 y salida 18:00 con motivo «Capacitación en la mañana», **entonces** la novedad queda pendiente y la agenda de ese día usa ese horario.
2. **Dado** una jornada menor a 3 horas entre entrada y salida, **cuando** guardo, **entonces** el sistema la rechaza (422).
3. **Dado** citas agendadas fuera del nuevo horario, **cuando** guardo, **entonces** el sistema las lista para reprogramarlas.

### Historia 4 — Listar novedades (Prioridad: P2) · HU-35

**Como** Administrador o Especialista, **quiero** ver las novedades registradas, **para** tener conocimiento y orden sobre ellas.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite tener conocimiento y orden sobre ellas.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/novedades?page&limit`, `GET /api/v1/especialistas/me/novedades` y en la pantalla «Horarios › Novedades; Portal del especialista › Mis novedades», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** novedades, **cuando** abro la lista, **entonces** veo especialista, fecha, hora de entrada, hora de salida, motivo, estado y acciones, diferenciando las canceladas o terminadas.
2. **Dado** que soy Especialista, **cuando** abro Mis novedades, **entonces** solo veo las mías.
3. **Dado** que no hay novedades, **cuando** abro la lista, **entonces** veo un mensaje que lo indica.

### Historia 5 — Ver el detalle de una novedad (Prioridad: P3) · HU-36

**Como** Administrador o Especialista, **quiero** ver la información completa de una novedad, **para** conocer los cambios de horario.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite conocer los cambios de horario.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/novedades/:id` y en la pantalla «Horarios › Novedades › Detalle», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una novedad, **cuando** abro su detalle, **entonces** veo todos sus datos y las citas del día.

### Historia 6 — Buscar novedades (Prioridad: P3) · HU-37

**Como** Administrador, **quiero** buscar novedades por especialista, fecha y estado, **para** filtrarlas rápidamente.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite filtrarlas rápidamente.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/novedades?especialista&desde&hasta&estado` y en la pantalla «Horarios › Novedades (buscador)», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el buscador, **cuando** filtro por especialista y rango de fechas, **entonces** veo solo las coincidentes o un mensaje si no hay.

### Historia 7 — Editar una novedad (Prioridad: P2) · HU-38

**Como** Administrador, **quiero** modificar los datos de una novedad, **para** mantenerla actualizada.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite mantenerla actualizada.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PUT /api/v1/novedades/:id` y en la pantalla «Horarios › Novedades › Editar», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una novedad pendiente, **cuando** cambio su hora de salida y guardo, **entonces** se actualiza y veo «Novedad modificada exitosamente».
2. **Dado** una novedad cancelada o terminada, **cuando** intento editarla, **entonces** el sistema lo impide.

### Historia 8 — Eliminar una novedad (Prioridad: P3) · HU-39

**Como** Administrador, **quiero** eliminar una novedad registrada por error, **para** evitar confusiones.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite evitar confusiones.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/novedades/:id` y en la pantalla «Horarios › Novedades (acción Eliminar)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una novedad pendiente, **cuando** la elimino y confirmo, **entonces** se elimina y la agenda vuelve al horario semanal.
2. **Dado** una novedad vigente o terminada, **cuando** intento eliminarla, **entonces** el sistema sugiere cancelarla en su lugar (409).

### Historia 9 — Cambiar el estado de una novedad (Prioridad: P2) · HU-40

**Como** Administrador, **quiero** marcar una novedad como vigente, cancelada o terminada, **para** registrar si sigue aplicando.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite registrar si sigue aplicando.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/novedades/:id/estado` y en la pantalla «Horarios › Novedades (acción Cambiar estado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una novedad pendiente, **cuando** la cambio a vigente y confirmo, **entonces** queda vigente.
2. **Dado** una novedad en estado distinto de pendiente, **cuando** intento cambiar su estado a uno anterior, **entonces** el sistema lo impide y limita sus acciones.

### Historia 10 — Registrar la asistencia del personal (Prioridad: P2) · HU-41

**Como** Recepcionista o Especialista, **quiero** registrar la hora de llegada y de salida de cada especialista, **para** monitorear la asistencia del personal.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite monitorear la asistencia del personal.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/asistencias/llegada`, `POST /api/v1/asistencias/salida`, `GET /api/v1/asistencias?especialista&desde&hasta` y en la pantalla «Horarios › Asistencia», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que el especialista llega, **cuando** registro su llegada, **entonces** queda la hora del servidor; si llega 15 minutos o más tarde que su horario, se marca como retraso.
2. **Dado** una llegada registrada, **cuando** registro la salida, **entonces** se calcula el tiempo trabajado.
3. **Dado** un periodo, **cuando** el Administrador consulta la asistencia, **entonces** ve por especialista días trabajados, retrasos e inasistencias.

### Casos límite (Edge Cases)

- Novedad que deja fuera citas ya agendadas: el sistema lista las citas afectadas para reprogramarlas.
- Especialista con dos franjas el mismo día (mañana y tarde): se permiten si no se superponen.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar franjas de horario por especialista con día de la semana, hora de inicio, hora de fin y consultorio. *(RF-HOR-01 · HU-32)*
- **FR-002**: El sistema DEBE impedir franjas superpuestas del mismo especialista y día y validar que la hora de fin sea posterior a la de inicio. *(RF-HOR-02 · HU-32)*
- **FR-003**: El sistema DEBE listar los horarios filtrando por especialista, día y estado. *(RF-HOR-03 · HU-33)*
- **FR-004**: El sistema DEBE permitir editar e inactivar franjas sin citas futuras afectadas. *(RF-HOR-04 · HU-33)*
- **FR-005**: El sistema DEBE registrar novedades con especialista, fecha, hora de entrada, hora de salida y motivo, con un id único. *(RF-HOR-05 · HU-34)*
- **FR-006**: El sistema DEBE exigir una jornada mínima de 3 horas y todos los campos diligenciados. *(RF-HOR-06 · HU-34)*
- **FR-007**: El sistema DEBE aplicar la novedad a la agenda de esa fecha y listar las citas que queden fuera. *(RF-HOR-07 · HU-34)*
- **FR-008**: El sistema DEBE listar las novedades con especialista, fecha, horas, motivo, estado y acciones, diferenciando y limitando las no vigentes. *(RF-HOR-08 · HU-35)*
- **FR-009**: El sistema DEBE mostrar al Especialista solo sus propias novedades. *(RF-HOR-09 · HU-35)*
- **FR-010**: El sistema DEBE mostrar el detalle de una novedad con las citas del especialista en esa fecha. *(RF-HOR-10 · HU-36)*
- **FR-011**: El sistema DEBE buscar novedades por especialista, fecha y estado e informar cuando no haya coincidencias. *(RF-HOR-11 · HU-37)*
- **FR-012**: El sistema DEBE permitir editar especialista, fecha, horas y motivo de novedades pendientes o vigentes, con las validaciones del registro. *(RF-HOR-12 · HU-38)*
- **FR-013**: El sistema DEBE eliminar novedades pendientes con confirmación y mensaje de resultado. *(RF-HOR-13 · HU-39)*
- **FR-014**: El sistema DEBE cambiar el estado de novedades pendientes con confirmación y limitar las acciones de las canceladas o terminadas. *(RF-HOR-14 · HU-40)*
- **FR-015**: El sistema DEBE registrar la llegada y la salida de los especialistas con la hora del servidor, marcando retrasos de 15 minutos o más respecto a su horario. *(RF-HOR-15 · HU-41)*
- **FR-016**: El sistema DEBE mostrar el resumen de asistencia por periodo y especialista. *(RF-HOR-16 · HU-41)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5.

### Entidades clave (Key Entities)

- **Horario**: Franja semanal de atención. Atributos: id_horario, id_especialista, dia_semana, hora_inicio, hora_fin, consultorio, estado, UNIQUE sin superposición por especialista y día.
- **Novedad**: Cambio puntual de horario. Atributos: id_novedad, id_especialista, fecha, hora_entrada, hora_salida, motivo, estado.
- **Asistencia**: Registro de llegada y salida. Atributos: id_asistencia, id_especialista, fecha, hora_llegada, hora_salida, observacion, id_registrado_por.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El 100 % de las citas nuevas cae dentro del horario vigente del especialista.
- **SC-002**: El Administrador configura el horario semanal de un especialista en menos de 3 minutos.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 004-especialistas.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/horarios` | Configurar el horario de un especialista | HU-32 |
| GET | `/api/v1/horarios?especialista&dia&estado` | Consultar, editar e inactivar horarios | HU-33 |
| GET | `/api/v1/horarios/:id` | Consultar detalle (horarios) | HU-33 |
| PUT | `/api/v1/horarios/:id` | Actualizar (horarios) | HU-33 |
| DELETE | `/api/v1/horarios/:id` | (inactivación lógica) | HU-33 |
| POST | `/api/v1/novedades` | Registrar una novedad de horario | HU-34 |
| GET | `/api/v1/novedades?page&limit` | Listar novedades | HU-35 |
| GET | `/api/v1/especialistas/me/novedades` | Listar o consultar novedades | HU-35 |
| GET | `/api/v1/novedades/:id` | Ver el detalle de una novedad | HU-36 |
| GET | `/api/v1/novedades?especialista&desde&hasta&estado` | Buscar novedades | HU-37 |
| PUT | `/api/v1/novedades/:id` | Editar una novedad | HU-38 |
| DELETE | `/api/v1/novedades/:id` | Eliminar una novedad | HU-39 |
| PATCH | `/api/v1/novedades/:id/estado` | Cambiar el estado de una novedad | HU-40 |
| POST | `/api/v1/asistencias/llegada` | Registrar la asistencia del personal | HU-41 |
| POST | `/api/v1/asistencias/salida` | Registrar (salida) | HU-41 |
| GET | `/api/v1/asistencias?especialista&desde&hasta` | Listar o consultar asistencias | HU-41 |

**Pantallas (frontend vanilla):**

- Especialistas › Detalle › Horario semanal — HU-32
- Horarios (listado por especialista) — HU-33
- Horarios › Novedades › Nueva novedad — HU-34
- Horarios › Novedades; Portal del especialista › Mis novedades — HU-35
- Horarios › Novedades › Detalle — HU-36
- Horarios › Novedades (buscador) — HU-37
- Horarios › Novedades › Editar — HU-38
- Horarios › Novedades (acción Eliminar) — HU-39
- Horarios › Novedades (acción Cambiar estado) — HU-40
- Horarios › Asistencia — HU-41

**Modelo de datos (lógico):**

*Horario*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_horario | INT | PK |
| id_especialista | INT | FK |
| dia_semana | TINYINT | 1 (lunes) a 7 |
| hora_inicio | TIME |  |
| hora_fin | TIME | > hora_inicio |
| consultorio | VARCHAR(20) | opcional |
| estado | ENUM('activo','inactivo') |  |
| UNIQUE sin superposición por especialista y día |  |  |

*Novedad*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_novedad | INT | PK |
| id_especialista | INT | FK |
| fecha | DATE |  |
| hora_entrada | TIME |  |
| hora_salida | TIME | ≥ entrada + 3 horas |
| motivo | TEXT | obligatorio |
| estado | ENUM('pendiente','vigente','cancelada','terminada') |  |

*Asistencia*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_asistencia | INT | PK |
| id_especialista | INT | FK |
| fecha | DATE |  |
| hora_llegada | TIME |  |
| hora_salida | TIME |  |
| observacion | VARCHAR(200) |  |
| id_registrado_por | INT | FK |

**Reglas de negocio:**

- **RN-08**: Las franjas de horario de un mismo especialista y día no se superponen; una franja con citas futuras no se reduce sin reasignar esas citas.
- **RN-09**: La jornada de una novedad (entre hora de entrada y de salida) debe ser de al menos 3 horas; solo se cambia el estado de novedades pendientes.

**Validaciones de campos por historia:**

- HU-32: id_especialista (activo); dia_semana (1–7); hora_inicio y hora_fin (HH:MM, fin > inicio, dentro de 06:00–21:00); consultorio (≤20)

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-32 | RF-HOR-01, RF-HOR-02 | Inferida (ficha) |
| 2 | HU-33 | RF-HOR-03, RF-HOR-04 | Inferida (ficha) |
| 3 | HU-34 | RF-HOR-05, RF-HOR-06, RF-HOR-07 | HU_08.1.4 |
| 4 | HU-35 | RF-HOR-08, RF-HOR-09 | HU_08.1.1, HU_08.1.15 |
| 5 | HU-36 | RF-HOR-10 | HU_08.1.2, HU_08.1.14 |
| 6 | HU-37 | RF-HOR-11 | HU_08.1.3 |
| 7 | HU-38 | RF-HOR-12 | HU_08.1.5 |
| 8 | HU-39 | RF-HOR-13 | HU_08.1.6 |
| 9 | HU-40 | RF-HOR-14 | HU_08.1.7 |
| 10 | HU-41 | RF-HOR-15, RF-HOR-16 | Inferida (ficha) |

