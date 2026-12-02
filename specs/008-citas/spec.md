# Feature Specification: Citas

**Feature Branch**: `008-citas`  
**Created**: 2026-11-21  
**Status**: Clarificada (2026-11-28)  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.8 · **Historias**: HU-56 – HU-70  
**Input**: "Gestiona el agendamiento de citas sin duplicaciones dentro del horario de cada especialista, sus tratamientos y estados, la agenda de los especialistas y la solicitud, reprogramación y cancelación por parte de los pacientes. Actores: Administrador, Recepcionista, Especialista, Paciente."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

> **Nota (2026-12-01):** La integración con Nager.Date (consulta, caché, clasificación de fallas 502/503/504 y respaldo) se trasladó a la spec independiente [`013-api-festivos-nager`](../013-api-festivos-nager/spec.md). Esta spec conserva la regla de negocio RN-28 (FR-026: 422 `FECHA_FESTIVA`).

## Aclaraciones (Clarifications)

### Sesión 2026-11-28 (Product Owner)

- **Requerimiento nuevo del PO (festivos)**: Al crear o reprogramar una cita, si la fecha es festivo oficial en Colombia, se rechaza indicando el nombre del festivo. La fuente es la API pública **Nager.Date** (`https://date.nager.at/api/v3/PublicHolidays/{anio}/CO`), sin API key, consultada con `fetch` nativo y con caché en memoria por año. Además se expone `GET /api/v1/citas/festivos?anio=YYYY`. Se registra como **RN-28**, **FR-026** y **FR-027**.
- Q: ¿Cómo se desacopla la 008 de ESPECIALISTA (004), HORARIO y NOVEDAD (005) y PACIENTE ampliado (006), que se desarrollan en paralelo? → A: **Tablas mínimas y puertos.**
  - La 008 crea solo las columnas que esas specs ya definen, con sus mismos nombres, y las marca en `schema.sql` como propiedad de la spec dueña.
  - Todo acceso a datos de otras specs pasa por una sola capa de **puertos** (`src/integraciones/`), que cada spec reemplaza o amplía al fusionarse.
  - Un contrato de integración documenta qué usa la 008.
- Q: ¿Qué código responde una fecha festiva? → A: **422 `FECHA_FESTIVA`**, con `details.fecha` = «Es festivo: {localName}».
- Q: ¿Qué hacer si Nager.Date no responde y el año no está en caché? → A: **Cálculo local.**
  - El servidor calcula los 18 festivos de ley (fijos, Ley Emiliani y los que dependen de la Pascua).
  - No se cachea, para reintentar la API en la siguiente consulta, y la respuesta indica `fuente: "calculo-local"`.
  - Nunca se agenda un festivo por falta de red.
- Q: Nager.Date devuelve 19 festivos en 2026, incluida la «Virgen de Chiquinquirá» (13 de julio), que no figura entre los 18 de la Ley 51 de 1983. ¿Cómo se trata? → A: **Nager.Date como fuente, con ajustes en `.env`.**
  - `FESTIVOS_EXCLUIR` y `FESTIVOS_INCLUIR` corrigen la fuente sin tocar código.
  - Por defecto no se excluye nada **hasta que el PO confirme** esa fecha.
  - `GET /citas/festivos` informa los ajustes aplicados.
- Decisiones derivadas (sin regla de negocio nueva; aplican la spec y la constitución):
  - **Alcance por identidad** (RNF-PRI-03): La semilla de transición da `citas.*` a pacientes y especialistas, y RN-02 impide dejarlos sin permisos. Por eso el servicio filtra por identidad:
    - Un **paciente** solo ve y gestiona sus citas (otra cita → 403, HU-67 esc. 2).
    - Un **especialista** solo ve su agenda y solo cambia el estado de **sus** citas (HU-62, HU-66).
    - Las escrituras de recepción (crear, editar, eliminar y tratamientos) quedan reservadas al personal sin ficha de paciente ni de especialista.
  - **Ventanas de tiempo**:
    - «Menos de 2 días» (RN-15) = menos de 48 h entre ahora y el inicio de la cita (hora del servidor, America/Bogota).
    - «Hasta 24 horas antes» (RN-16, TBD-07) = 24 h o más.
  - **Edición próxima**: Editar una cita a menos de 48 h → 409 `CITA_PROXIMA` con `sugerencia: "cancelar"` (HU-60 esc. 2). La recepción puede cancelar en cualquier momento; el paciente, solo hasta 24 h antes.
  - **Cruces**: El cruce con otra cita pendiente del especialista → 409 `CRUCE_ESPECIALISTA`. El de la misma persona con otro especialista → 409 `CRUCE_PACIENTE` (FR-002, caso límite).
  - **Concurrencia** (SC-001, HU-68 esc. 3): La creación y la reprogramación se serializan por especialista y por paciente, con bloqueos de fila en una transacción.
  - **Hora de fin** (FR-004): Si no se envía, se propone la de inicio más la suma de las duraciones de los tratamientos.
  - **Disponibilidad**: Espacios con la duración pedida, que empiezan cada 15 minutos dentro de las franjas del día. Excluye festivos, horas pasadas y citas pendientes. Rango máximo de 31 días.
  - **Recordatorio** (HU-70): Un proceso por hora envía el correo a las citas pendientes que empiezan dentro de 23 a 25 horas. Hasta 3 intentos por cita; si los tres fallan, queda marcada para que la recepción llame (FR-025).
  - **Alertas médicas** (RNF-SAF-01) **y estado de cobro** (HU-58, HU-61): Vienen de las specs 006/009 y 010, mediante puertos que hoy devuelven «sin alertas» y «no cobrada».

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Registrar una cita (Prioridad: P1) · HU-56

**Como** Administrador o Recepcionista, **quiero** agendar una cita a un paciente con especialista, fecha, horas, tratamientos y descripción, **para** organizar la atención sin duplicaciones.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite organizar la atención sin duplicaciones.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/citas`, `GET /api/v1/especialistas/:id/disponibilidad?fecha` y en la pantalla «Agenda › Nueva cita», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente activo, el especialista Dra. Gómez con horario el martes de 08:00 a 12:00 y el tratamiento «Profilaxis» activo, **cuando** agendo el martes 09:00–09:30, **entonces** el sistema crea la cita pendiente y muestra «Cita registrada».
2. **Dado** que la Dra. Gómez ya tiene una cita de 09:00 a 09:30 ese día, **cuando** agendo otra que se cruza, **entonces** el sistema la rechaza (409).
3. **Dado** una hora fuera del horario del especialista o en una novedad que lo excluye, **cuando** agendo, **entonces** el sistema la rechaza indicando el horario disponible.
4. **Dado** campos vacíos o sin tratamiento, **cuando** guardo, **entonces** el sistema lo señala (422).

### Historia 2 — Ver la agenda de citas (Prioridad: P1) · HU-57

**Como** Administrador o Recepcionista, **quiero** ver todas las citas organizadas en la agenda, **para** mantener el orden y el control.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantener el orden y el control.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/citas?desde&hasta&especialista&estado` y en la pantalla «Agenda (día, semana, lista)», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** citas registradas, **cuando** abro la Agenda del día, **entonces** veo por especialista cada cita con paciente, hora de inicio y fin, tratamientos y descripción, con color y etiqueta según estado (pendiente, realizada, cancelada).
2. **Dado** la agenda, **cuando** cambio a vista semanal o a lista, **entonces** veo las mismas citas en ese formato.
3. **Dado** una cita realizada o cancelada, **cuando** reviso sus acciones, **entonces** solo puedo ver su detalle.
4. **Dado** que no hay citas, **cuando** abro la agenda, **entonces** veo «No hay citas registradas para este periodo».

### Historia 3 — Ver el detalle de una cita (Prioridad: P2) · HU-58

**Como** Administrador o Recepcionista, **quiero** ver la información completa de una cita, **para** consultarla antes de atender o cobrar.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite consultarla antes de atender o cobrar.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/citas/:id` y en la pantalla «Agenda › Detalle de cita», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita, **cuando** abro su detalle, **entonces** veo paciente (con alertas médicas), especialista, fecha, horas, tratamientos con precio, descripción, estado y si ya fue cobrada.

### Historia 4 — Buscar citas (Prioridad: P2) · HU-59

**Como** Administrador o Recepcionista, **quiero** buscar citas por fecha, estado, paciente o especialista, **para** filtrarlas según la necesidad.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite filtrarlas según la necesidad.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/citas?q&fecha&estado&paciente&especialista` y en la pantalla «Agenda (buscador)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el buscador, **cuando** filtro por el paciente «Laura Pérez» y estado pendiente, **entonces** solo veo sus citas pendientes.
2. **Dado** filtros sin resultados, **cuando** busco, **entonces** veo un mensaje que lo indica.

### Historia 5 — Editar una cita (Prioridad: P1) · HU-60

**Como** Administrador o Recepcionista, **quiero** modificar la fecha, las horas, los tratamientos o la descripción de una cita, **para** mantener los datos actualizados.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantener los datos actualizados.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PUT /api/v1/citas/:id` y en la pantalla «Agenda › Editar cita», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita pendiente a más de 2 días, **cuando** cambio su fecha y hora a un espacio libre del especialista, **entonces** el sistema la actualiza.
2. **Dado** una cita a menos de 2 días de su realización, **cuando** intento editarla, **entonces** el sistema lo impide y ofrece cancelarla.
3. **Dado** una nueva fecha y hora ya ocupada, **cuando** guardo, **entonces** el sistema la rechaza (409).
4. **Dado** el formulario de edición, **cuando** lo abro, **entonces** muestra la información actual y la lista de tratamientos de la cita.

### Historia 6 — Eliminar una cita (Prioridad: P3) · HU-61

**Como** Administrador, **quiero** eliminar una cita registrada por error, **para** evitar confusiones.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite evitar confusiones.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/citas/:id` y en la pantalla «Agenda › Detalle (Eliminar)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita cancelada registrada por error, **cuando** la elimino y confirmo, **entonces** se elimina y veo el mensaje de éxito.
2. **Dado** una cita pendiente, **cuando** intento eliminarla, **entonces** el sistema muestra el error y sugiere cancelarla.
3. **Dado** una cita realizada o cobrada, **cuando** intento eliminarla, **entonces** el sistema lo impide (409).

### Historia 7 — Cambiar el estado de una cita (Prioridad: P1) · HU-62

**Como** Administrador, Recepcionista o Especialista, **quiero** marcar una cita como realizada o cancelada, **para** saber si se completó o no.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite saber si se completó o no.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/citas/:id/estado` y en la pantalla «Agenda › Detalle (Cambiar estado)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita pendiente, **cuando** la marco realizada y confirmo, **entonces** queda realizada y disponible para cobrar.
2. **Dado** una cita pendiente, **cuando** la cancelo con motivo y confirmo, **entonces** queda cancelada y el espacio se libera en la agenda.
3. **Dado** una cita realizada o cancelada, **cuando** intento cambiar su estado, **entonces** el sistema lo impide.

### Historia 8 — Añadir tratamientos a una cita (Prioridad: P1) · HU-63

**Como** Administrador o Recepcionista, **quiero** agregar uno o más tratamientos a una cita, **para** registrar los tratamientos que se realizarán y cobrarán.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite registrar los tratamientos que se realizarán y cobrarán.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/citas/:id/tratamientos` y en la pantalla «Agenda › Editar cita › Tratamientos», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita pendiente, **cuando** agrego «Resina» y «Profilaxis» activos, **entonces** quedan en la cita con su precio vigente.
2. **Dado** que «Resina» ya está en la cita, **cuando** intento agregarla de nuevo, **entonces** el sistema lo impide.
3. **Dado** el selector de tratamientos, **cuando** lo abro, **entonces** solo muestra los activos.

### Historia 9 — Quitar un tratamiento de una cita (Prioridad: P2) · HU-64

**Como** Administrador o Recepcionista, **quiero** quitar un tratamiento de una cita, **para** evitar un cobro erróneo.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite evitar un cobro erróneo.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/citas/:id/tratamientos/:idTratamiento` y en la pantalla «Agenda › Editar cita › Tratamientos (Quitar)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita con dos tratamientos, **cuando** quito uno y confirmo, **entonces** se retira de la lista y veo el mensaje de éxito.
2. **Dado** que es el único tratamiento de la cita, **cuando** intento quitarlo, **entonces** el sistema lo impide (la cita requiere al menos uno).

### Historia 10 — Listar los tratamientos de una cita (Prioridad: P2) · HU-65

**Como** Administrador o Recepcionista, **quiero** ver los tratamientos agregados a una cita, **para** llevar el orden de lo que se cobrará.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite llevar el orden de lo que se cobrará.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/citas/:id/tratamientos` y en la pantalla «Agenda › Detalle de cita (tratamientos)», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita, **cuando** abro sus tratamientos, **entonces** veo cada uno con su precio y el total, verificando que exista al menos uno.

### Historia 11 — Ver mi agenda como especialista (Prioridad: P1) · HU-66

**Como** Especialista, **quiero** ver mis citas agendadas y su detalle, **para** mantenerme informado y prepararme para cada atención.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantenerme informado y prepararme para cada atención.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/especialistas/me/citas?desde&hasta` y en la pantalla «Portal del especialista › Mi agenda», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que inicié sesión como Especialista, **cuando** abro Mi agenda, **entonces** veo solo mis citas del día o la semana con paciente, horas, tratamientos y estado.
2. **Dado** una cita, **cuando** abro su detalle, **entonces** veo los datos del paciente, sus alertas médicas y un acceso a su historia clínica.

### Historia 12 — Ver mis citas como paciente (Prioridad: P1) · HU-67

**Como** Paciente, **quiero** ver mis citas agendadas y su detalle, **para** mantenerme informado.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantenerme informado.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes/me/citas` y en la pantalla «Portal del paciente › Mis citas», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que inicié sesión como Paciente, **cuando** abro Mis citas, **entonces** veo solo mis citas con especialista, fecha, horas, tratamientos y estado.
2. **Dado** una cita de otro paciente, **cuando** intento abrirla, **entonces** el sistema responde 403.

### Historia 13 — Solicitar una cita como paciente (Prioridad: P1) · HU-68

**Como** Paciente, **quiero** agendar una cita en línea eligiendo tratamiento, especialista y horario disponible, **para** no tener que llamar al consultorio.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite no tener que llamar al consultorio.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/disponibilidad?tratamiento&especialista&desde&hasta`, `POST /api/v1/pacientes/me/citas` y en la pantalla «Portal del paciente › Solicitar cita», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que elijo «Valoración» y la Dra. Gómez, **cuando** consulto la disponibilidad de la próxima semana, **entonces** veo solo los espacios libres dentro de su horario.
2. **Dado** un espacio libre, **cuando** lo confirmo, **entonces** el sistema crea la cita pendiente de origen paciente y me envía la confirmación por correo.
3. **Dado** que otro paciente tomó el espacio un instante antes, **cuando** confirmo, **entonces** el sistema responde 409 y me muestra otros espacios.
4. **Dado** que ya tengo una cita pendiente a esa hora, **cuando** confirmo, **entonces** el sistema lo impide.

### Historia 14 — Reprogramar o cancelar mi cita (Prioridad: P1) · HU-69

**Como** Paciente, **quiero** reprogramar o cancelar mis citas, **para** ajustar la atención a mis tiempos.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite ajustar la atención a mis tiempos.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PUT /api/v1/pacientes/me/citas/:id`, `PATCH /api/v1/pacientes/me/citas/:id/cancelacion` y en la pantalla «Portal del paciente › Mis citas › Reprogramar / Cancelar», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita pendiente a más de 24 horas, **cuando** la reprogramo a otro espacio libre, **entonces** se actualiza y recibo la confirmación.
2. **Dado** una cita pendiente a más de 24 horas, **cuando** la cancelo indicando el motivo, **entonces** queda cancelada y el espacio se libera.
3. **Dado** que faltan menos de 24 horas, **cuando** intento reprogramar o cancelar, **entonces** el sistema me indica que debo llamar al consultorio.

### Historia 15 — Recordar las citas a los pacientes (Prioridad: P2) · HU-70

**Como** Paciente, **quiero** recibir un recordatorio de mi cita, **para** no olvidarla.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite no olvidarla.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `(tarea programada` y en la pantalla «Agenda (indicador de recordatorio)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita pendiente para mañana a las 09:00, **cuando** corre el proceso a las 09:00 de hoy, **entonces** recibo un correo con fecha, hora, especialista, dirección y la opción de cancelar.
2. **Dado** que el envío falla, **cuando** el sistema reintenta 3 veces sin éxito, **entonces** la cita queda marcada sin recordatorio para que recepción llame.

### Casos límite (Edge Cases)

- Paciente con alergia registrada: la ficha de la cita muestra la alerta al especialista.
- Se solicitan dos citas del mismo paciente a la misma hora con especialistas distintos: se rechaza la segunda.
- Eliminación de una cita pendiente: la matriz la prohíbe; solo se eliminan citas canceladas registradas por error.
- Fecha festiva (p. ej. 25 de diciembre): se rechaza con 422 indicando «Navidad», también si Nager.Date no responde (cálculo local).
- Dos solicitudes simultáneas por el mismo espacio: solo una se crea; la otra recibe 409 (bloqueo de fila).

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar citas con paciente activo, especialista activo, fecha, hora de inicio, hora de fin, uno o más tratamientos y descripción. *(RF-CIT-01 · HU-56)*
- **FR-002**: El sistema DEBE impedir citas que se crucen con otra del mismo especialista o del mismo paciente. *(RF-CIT-02 · HU-56)*
- **FR-003**: El sistema DEBE validar que la cita quede dentro del horario vigente del especialista considerando sus novedades. *(RF-CIT-03 · HU-56)*
- **FR-004**: El sistema DEBE proponer la hora de fin según la duración de los tratamientos seleccionados. *(RF-CIT-04 · HU-56)*
- **FR-005**: El sistema DEBE mostrar las citas en una agenda diaria, semanal y de lista con paciente, especialista, fecha, horas, tratamientos y descripción. *(RF-CIT-05 · HU-57)*
- **FR-006**: El sistema DEBE diferenciar visualmente las citas por estado y limitar las acciones de las realizadas y canceladas. *(RF-CIT-06 · HU-57)*
- **FR-007**: El sistema DEBE mostrar el detalle de la cita con paciente y alertas médicas, especialista, horario, tratamientos con precio, estado y estado de cobro. *(RF-CIT-07 · HU-58)*
- **FR-008**: El sistema DEBE buscar citas por fecha, estado, paciente y especialista listando solo las coincidentes o un mensaje si no hay. *(RF-CIT-08 · HU-59)*
- **FR-009**: El sistema DEBE permitir editar fecha, horas, tratamientos y descripción de citas pendientes con el formulario precargado. *(RF-CIT-09 · HU-60)*
- **FR-010**: El sistema DEBE impedir editar citas a menos de 2 días de su realización y mover citas a horarios ocupados o fuera del horario del especialista. *(RF-CIT-10 · HU-60)*
- **FR-011**: El sistema DEBE eliminar solo citas canceladas sin cobro, con confirmación y mensaje de resultado. *(RF-CIT-11 · HU-61)*
- **FR-012**: El sistema DEBE impedir eliminar citas pendientes, realizadas o cobradas. *(RF-CIT-12 · HU-61)*
- **FR-013**: El sistema DEBE permitir cambiar el estado solo de citas pendientes, a realizada o cancelada (con motivo), previa confirmación. *(RF-CIT-13 · HU-62)*
- **FR-014**: El sistema DEBE limitar las acciones de las citas realizadas o canceladas. *(RF-CIT-14 · HU-62)*
- **FR-015**: El sistema DEBE permitir agregar a una cita varios tratamientos activos, sin repetir el mismo tratamiento, guardando su precio vigente. *(RF-CIT-15 · HU-63)*
- **FR-016**: El sistema DEBE quitar tratamientos de una cita con confirmación, manteniendo al menos uno. *(RF-CIT-16 · HU-64)*
- **FR-017**: El sistema DEBE listar los tratamientos de una cita con su precio y el total. *(RF-CIT-17 · HU-65)*
- **FR-018**: El sistema DEBE mostrar al Especialista solo sus citas, por día o semana, con su detalle, las alertas médicas del paciente y acceso a la historia clínica. *(RF-CIT-18 · HU-66)*
- **FR-019**: El sistema DEBE mostrar al Paciente únicamente sus citas con su detalle. *(RF-CIT-19 · HU-67)*
- **FR-020**: El sistema DEBE mostrar al Paciente los espacios disponibles por tratamiento, especialista y fecha según horarios, novedades y citas existentes. *(RF-CIT-20 · HU-68)*
- **FR-021**: El sistema DEBE crear la cita solicitada por el Paciente con las mismas validaciones del registro y enviar la confirmación por correo. *(RF-CIT-21 · HU-68)*
- **FR-022**: El sistema DEBE permitir al Paciente reprogramar o cancelar sus citas pendientes hasta 24 horas antes, con las validaciones de disponibilidad. *(RF-CIT-22 · HU-69)*
- **FR-023**: El sistema DEBE notificar por correo la reprogramación o cancelación. *(RF-CIT-23 · HU-69)*
- **FR-024**: El sistema DEBE enviar un recordatorio por correo 24 horas antes de cada cita pendiente. *(RF-CIT-24 · HU-70)*
- **FR-025**: El sistema DEBE marcar las citas cuyo recordatorio no se pudo enviar para seguimiento de recepción. *(RF-CIT-25 · HU-70)*
- **FR-026**: El sistema DEBE rechazar con 422 `FECHA_FESTIVA`, indicando el nombre del festivo, la creación o reprogramación de una cita en un festivo oficial de Colombia, y excluir los festivos de la disponibilidad. *(RN-28 · HU-56, HU-60, HU-68, HU-69 · requerimiento del PO 2026-11-28)*
- **FR-027**: El sistema DEBE exponer el calendario de festivos de un año (`GET /api/v1/citas/festivos?anio=YYYY`), consultado en Nager.Date con caché por año, cálculo local de respaldo y ajustes configurables. *(RN-28 · requerimiento del PO 2026-11-28)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-REN-01**: La agenda del día con todos los especialistas debe cargar en 2 s o menos (p95) con 20 usuarios concurrentes y 50 000 citas almacenadas (valor de referencia, TBD-06).
- **RNF-SAF-01**: El sistema debe mostrar en la cabecera de la historia clínica y al agendar las alergias y alertas médicas registradas del paciente, porque un procedimiento con un anestésico o material al que el paciente es alérgico puede causarle daño.
- **RNF-PRI-03**: Un Paciente solo ve sus datos, citas y pagos; un Especialista solo su agenda, sus novedades y las historias de sus pacientes.

### Entidades clave (Key Entities)

- **Cita**: Atención programada. Atributos: id_cita, id_paciente, id_especialista, fecha, hora_inicio, hora_fin, descripcion, estado, motivo_cancelacion, origen, recordatorio_enviado, recordatorio_intentos (HU-70 esc. 2: hasta 3), created_at, updated_at.
- **Festivo** (no persistente): fecha y nombre (`localName`) de Nager.Date o del cálculo local, en caché por año.
- **CitaTratamiento**: Tratamientos de la cita. Atributos: id_cita, id_tratamiento, precio, PK compuesta.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El 0 % de las citas queda duplicada para el mismo especialista y horario.
- **SC-002**: Un paciente solicita su cita en línea en menos de 2 minutos.
- **SC-003**: Las inasistencias se reducen gracias al recordatorio enviado 24 horas antes al 100 % de las citas pendientes.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 005-horarios-novedades, 006-pacientes, 007-tratamientos.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/citas` | Registrar una cita | HU-56 |
| GET | `/api/v1/especialistas/:id/disponibilidad?fecha` | Listar o consultar disponibilidad | HU-56 |
| GET | `/api/v1/citas?desde&hasta&especialista&estado` | Ver la agenda de citas | HU-57 |
| GET | `/api/v1/citas/:id` | Ver el detalle de una cita | HU-58 |
| GET | `/api/v1/citas?q&fecha&estado&paciente&especialista` | Buscar citas | HU-59 |
| PUT | `/api/v1/citas/:id` | Editar una cita | HU-60 |
| DELETE | `/api/v1/citas/:id` | Eliminar una cita | HU-61 |
| PATCH | `/api/v1/citas/:id/estado` | Cambiar el estado de una cita | HU-62 |
| POST | `/api/v1/citas/:id/tratamientos` | Añadir tratamientos a una cita | HU-63 |
| DELETE | `/api/v1/citas/:id/tratamientos/:idTratamiento` | Quitar un tratamiento de una cita | HU-64 |
| GET | `/api/v1/citas/:id/tratamientos` | Listar los tratamientos de una cita | HU-65 |
| GET | `/api/v1/especialistas/me/citas?desde&hasta` | Ver mi agenda como especialista | HU-66 |
| GET | `/api/v1/pacientes/me/citas` | Ver mis citas como paciente | HU-67 |
| GET | `/api/v1/disponibilidad?tratamiento&especialista&desde&hasta` | Solicitar una cita como paciente | HU-68 |
| POST | `/api/v1/pacientes/me/citas` | Registrar (citas) | HU-68 |
| PUT | `/api/v1/pacientes/me/citas/:id` | Reprogramar o cancelar mi cita | HU-69 |
| PATCH | `/api/v1/pacientes/me/citas/:id/cancelacion` | Actualizar cancelacion | HU-69 |
| (tarea | `programada` | cada hora) | HU-70 |

**Pantallas (frontend vanilla):**

- Agenda › Nueva cita — HU-56
- Agenda (día, semana, lista) — HU-57
- Agenda › Detalle de cita — HU-58
- Agenda (buscador) — HU-59
- Agenda › Editar cita — HU-60
- Agenda › Detalle (Eliminar) — HU-61
- Agenda › Detalle (Cambiar estado) — HU-62
- Agenda › Editar cita › Tratamientos — HU-63
- Agenda › Editar cita › Tratamientos (Quitar) — HU-64
- Agenda › Detalle de cita (tratamientos) — HU-65
- Portal del especialista › Mi agenda — HU-66
- Portal del paciente › Mis citas — HU-67
- Portal del paciente › Solicitar cita — HU-68
- Portal del paciente › Mis citas › Reprogramar / Cancelar — HU-69
- Agenda (indicador de recordatorio) — HU-70

**Modelo de datos (lógico):**

*Cita*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cita | INT | PK |
| id_paciente | INT | FK |
| id_especialista | INT | FK |
| fecha | DATE |  |
| hora_inicio | TIME |  |
| hora_fin | TIME | > hora_inicio |
| descripcion | VARCHAR(120) |  |
| estado | ENUM('pendiente','realizada','cancelada') |  |
| motivo_cancelacion | VARCHAR(200) |  |
| origen | ENUM('recepcion','paciente') |  |
| recordatorio_enviado | BOOLEAN |  |
| updated_at | DATETIME |  |

*CitaTratamiento*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cita | INT | FK |
| id_tratamiento | INT | FK |
| precio | DECIMAL(12,2) | precio vigente al agregarlo |
| PK compuesta |  |  |

**Reglas de negocio:**

- **RN-14**: Una cita debe tener al menos un tratamiento activo, sin repetir el mismo tratamiento, y caer dentro del horario vigente del especialista sin cruzarse con otra cita suya.
- **RN-15**: Una cita no se edita si faltan menos de 2 días para su realización, ni si está realizada o cancelada; solo las pendientes cambian de estado.
- **RN-16**: El paciente puede reprogramar o cancelar su cita hasta 24 horas antes (TBD-07).
- **RN-28**: No se agendan ni se reprograman citas en festivos oficiales de Colombia. La fuente es Nager.Date, con caché por año, cálculo local de los festivos de ley como respaldo y ajustes por configuración.

**Validaciones de campos por historia:**

- HU-56: id_paciente (activo); id_especialista (activo); fecha (≥ hoy); hora_inicio y hora_fin (fin > inicio, dentro del horario); tratamientos (≥1, activos, sin repetir); descripcion (≤120)

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-56 | RF-CIT-01, RF-CIT-02, RF-CIT-03, RF-CIT-04 | HU_07.2.4 |
| 2 | HU-57 | RF-CIT-05, RF-CIT-06 | HU_07.2.1 |
| 3 | HU-58 | RF-CIT-07 | HU_07.2.2 |
| 4 | HU-59 | RF-CIT-08 | HU_07.2.3 |
| 5 | HU-60 | RF-CIT-09, RF-CIT-10 | HU_07.2.5 |
| 6 | HU-61 | RF-CIT-11, RF-CIT-12 | HU_07.2.6 |
| 7 | HU-62 | RF-CIT-13, RF-CIT-14 | HU_07.2.7 |
| 8 | HU-63 | RF-CIT-15 | HU_07.2.8 |
| 9 | HU-64 | RF-CIT-16 | HU_07.2.9 |
| 10 | HU-65 | RF-CIT-17 | HU_07.2.10 |
| 11 | HU-66 | RF-CIT-18 | HU_07.2.20, HU_07.2.21 |
| 12 | HU-67 | RF-CIT-19 | HU_07.2.22, HU_07.2.23 |
| 13 | HU-68 | RF-CIT-20, RF-CIT-21 | Inferida (ficha) |
| 14 | HU-69 | RF-CIT-22, RF-CIT-23 | Inferida (ficha) |
| 15 | HU-70 | RF-CIT-24, RF-CIT-25 | Inferida (ficha) |

