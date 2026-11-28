# Feature Specification: Pacientes

**Feature Branch**: `006-pacientes`  
**Created**: 2026-11-21  
**Status**: Draft  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.6 · **Historias**: HU-42 – HU-49  
**Input**: "Captura y mantiene la información personal de los pacientes y su contacto de emergencia. Unifica las historias de la matriz para Administrador, Recepcionista y Paciente sobre la misma acción. Actores: Administrador, Recepcionista, Paciente."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Registrar un paciente (Prioridad: P1) · HU-42

**Como** Administrador o Recepcionista, **quiero** registrar un nuevo paciente con sus datos personales y de contacto, **para** usar su información en citas, historia clínica y cobros.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite usar su información en citas, historia clínica y cobros.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/pacientes` y en la pantalla «Pacientes › Nuevo paciente», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** nombre, apellido, tipo y número de documento, fecha de nacimiento, correo, dirección, ciudad, celular, EPS, contacto de emergencia y la autorización de datos sensibles, **cuando** guardo, **entonces** el sistema crea el paciente activo y muestra «Paciente registrado».
2. **Dado** un documento o correo ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** un paciente menor de 18 años sin acudiente, **cuando** guardo, **entonces** el sistema exige los datos del acudiente (422).
4. **Dado** campos obligatorios vacíos, **cuando** guardo, **entonces** el sistema los señala.

### Historia 2 — Listar pacientes (Prioridad: P1) · HU-43

**Como** Administrador o Recepcionista, **quiero** ver la lista de pacientes, **para** mantener el orden de los pacientes.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantener el orden de los pacientes.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes?page&limit&estado` y en la pantalla «Pacientes (listado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** pacientes, **cuando** abro Pacientes, **entonces** veo nombre, apellido, documento, celular, estado y acciones, con los inactivos diferenciados y acciones limitadas.
2. **Dado** que no hay pacientes, **cuando** abro la lista, **entonces** veo «No hay pacientes registrados».

### Historia 3 — Buscar pacientes (Prioridad: P1) · HU-44

**Como** Administrador o Recepcionista, **quiero** buscar pacientes por nombre, documento, celular o estado, **para** encontrarlos rápidamente.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite encontrarlos rápidamente.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes?q&estado` y en la pantalla «Pacientes (buscador)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el buscador, **cuando** escribo «1.036.555» o un nombre, **entonces** solo se listan los pacientes coincidentes.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo «No se encontraron pacientes».

### Historia 4 — Ver el detalle de un paciente (Prioridad: P2) · HU-45

**Como** Administrador o Recepcionista, **quiero** ver la información completa de un paciente, **para** conocerla antes de atenderlo o cobrarle.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite conocerla antes de atenderlo o cobrarle.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes/:id` y en la pantalla «Pacientes › Detalle», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente, **cuando** abro su detalle, **entonces** veo sus datos personales, contacto de emergencia, alertas médicas (alergias), próximas citas y saldo pendiente.
2. **Dado** que soy Recepcionista, **cuando** abro el detalle, **entonces** no veo diagnósticos ni evoluciones de la historia clínica.

### Historia 5 — Editar un paciente (Prioridad: P2) · HU-46

**Como** Administrador o Recepcionista, **quiero** editar la información de un paciente, **para** mantenerla actualizada.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite mantenerla actualizada.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PUT /api/v1/pacientes/:id` y en la pantalla «Pacientes › Editar», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente, **cuando** abro Editar, **entonces** veo sus datos actuales; al cambiar el celular y guardar, se actualiza y veo el mensaje de éxito.
2. **Dado** campos vacíos o un documento duplicado, **cuando** guardo, **entonces** el sistema lo indica.

### Historia 6 — Cambiar el estado de un paciente (Prioridad: P2) · HU-47

**Como** Administrador o Recepcionista, **quiero** activar o desactivar un paciente, **para** restringirlo en caso de alguna eventualidad.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite restringirlo en caso de alguna eventualidad.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/pacientes/:id/estado` y en la pantalla «Pacientes (acción Cambiar estado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente activo, **cuando** lo desactivo y confirmo, **entonces** queda inactivo y no se le pueden crear citas ni cobros.
2. **Dado** un paciente con citas pendientes, **cuando** lo desactivo, **entonces** el sistema advierte que esas citas se cancelarán y pide confirmación.

### Historia 7 — Eliminar un paciente (Prioridad: P3) · HU-48

**Como** Administrador, **quiero** eliminar un paciente registrado por error, **para** mantener limpia la información de pacientes.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite mantener limpia la información de pacientes.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/pacientes/:id` y en la pantalla «Pacientes (acción Eliminar)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente sin citas, cobros ni historia clínica, **cuando** lo elimino y confirmo, **entonces** se elimina.
2. **Dado** un paciente con citas o historia clínica, **cuando** intento eliminarlo, **entonces** el sistema lo impide e indica que la historia clínica se conserva 15 años; ofrece desactivarlo (409).

### Historia 8 — Ver y editar mi información como paciente (Prioridad: P2) · HU-49

**Como** Paciente, **quiero** ver y actualizar mis datos, **para** verificar que estén correctos y al día.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite verificar que estén correctos y al día.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes/me`, `PUT /api/v1/pacientes/me` y en la pantalla «Portal del paciente › Mis datos», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que inicié sesión como Paciente, **cuando** abro Mis datos, **entonces** veo mi información personal y de contacto.
2. **Dado** que cambio mi celular y dirección y guardo, **entonces** se actualizan; el documento no es editable por mí.

### Casos límite (Edge Cases)

- Paciente menor de edad: el acudiente y su documento son obligatorios.
- Búsqueda por documento con o sin puntos de miles: se normaliza a dígitos.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar pacientes con datos personales, de contacto, EPS, contacto de emergencia y autorización de datos sensibles, asignando un id único. *(RF-PAC-01 · HU-42)*
- **FR-002**: El sistema DEBE rechazar documentos o correos ya registrados y exigir acudiente para menores de edad. *(RF-PAC-02 · HU-42)*
- **FR-003**: El sistema DEBE mostrar un mensaje de éxito o de error al registrar. *(RF-PAC-03 · HU-42)*
- **FR-004**: El sistema DEBE listar los pacientes con nombre, apellido, documento, celular, estado y acciones, diferenciando y limitando los inactivos. *(RF-PAC-04 · HU-43)*
- **FR-005**: El sistema DEBE buscar pacientes por nombre, apellido, documento (normalizado a dígitos), celular y estado, listando solo los coincidentes o un mensaje si no hay. *(RF-PAC-05 · HU-44)*
- **FR-006**: El sistema DEBE mostrar el detalle del paciente con datos personales, contacto de emergencia, alertas médicas, próximas citas y saldo pendiente. *(RF-PAC-06 · HU-45)*
- **FR-007**: El sistema DEBE ocultar a la Recepcionista la información clínica del paciente. *(RF-PAC-07 · HU-45)*
- **FR-008**: El sistema DEBE permitir editar los datos del paciente con el formulario precargado y las validaciones del registro, mostrando el resultado. *(RF-PAC-08 · HU-46)*
- **FR-009**: El sistema DEBE cambiar el estado del paciente con confirmación y limitar las acciones de los inactivos. *(RF-PAC-09 · HU-47)*
- **FR-010**: El sistema DEBE impedir crear citas o cobros a pacientes inactivos. *(RF-PAC-10 · HU-47)*
- **FR-011**: El sistema DEBE eliminar solo pacientes sin citas, cobros ni historia clínica, con confirmación. *(RF-PAC-11 · HU-48)*
- **FR-012**: El sistema DEBE impedir eliminar pacientes con historia clínica u operaciones y ofrecer su desactivación. *(RF-PAC-12 · HU-48)*
- **FR-013**: El sistema DEBE permitir al Paciente ver y editar sus datos de contacto, sin modificar su documento. *(RF-PAC-13 · HU-49)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-PRI-01**: El registro de pacientes debe solicitar la autorización expresa para el tratamiento de datos sensibles de salud (Ley 1581 de 2012).
- **RNF-PRI-03**: Un Paciente solo ve sus datos, citas y pagos; un Especialista solo su agenda, sus novedades y las historias de sus pacientes.
- **RNF-USA-02**: Los registros inactivos deben distinguirse visualmente (color y etiqueta de texto) y sus acciones no permitidas deben aparecer deshabilitadas.

### Entidades clave (Key Entities)

- **Paciente**: Persona atendida. Atributos: id_paciente, id_usuario, nombre, apellido, tipo_documento, numero_documento, fecha_nacimiento, sexo, correo, direccion, ciudad, celular, eps, contacto_emergencia, telefono_emergencia, acudiente, autoriza_datos_sensibles, estado.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: La recepción registra un paciente nuevo en menos de 90 segundos.
- **SC-002**: El 0 % de las citas se crea con pacientes inactivos.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 002-gestion-usuarios.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/pacientes` | Registrar un paciente | HU-42 |
| GET | `/api/v1/pacientes?page&limit&estado` | Listar pacientes | HU-43 |
| GET | `/api/v1/pacientes?q&estado` | Buscar pacientes | HU-44 |
| GET | `/api/v1/pacientes/:id` | Ver el detalle de un paciente | HU-45 |
| PUT | `/api/v1/pacientes/:id` | Editar un paciente | HU-46 |
| PATCH | `/api/v1/pacientes/:id/estado` | Cambiar el estado de un paciente | HU-47 |
| DELETE | `/api/v1/pacientes/:id` | Eliminar un paciente | HU-48 |
| GET | `/api/v1/pacientes/me` | Ver y editar mi información como paciente | HU-49 |
| PUT | `/api/v1/pacientes/me` | Actualizar (me) | HU-49 |

**Pantallas (frontend vanilla):**

- Pacientes › Nuevo paciente — HU-42
- Pacientes (listado) — HU-43
- Pacientes (buscador) — HU-44
- Pacientes › Detalle — HU-45
- Pacientes › Editar — HU-46
- Pacientes (acción Cambiar estado) — HU-47
- Pacientes (acción Eliminar) — HU-48
- Portal del paciente › Mis datos — HU-49

**Modelo de datos (lógico):**

*Paciente*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_paciente | INT | PK |
| id_usuario | INT | FK, opcional |
| nombre | VARCHAR(30) |  |
| apellido | VARCHAR(30) |  |
| tipo_documento | ENUM('CC','TI','RC','CE','PAS') |  |
| numero_documento | VARCHAR(13) | único |
| fecha_nacimiento | DATE |  |
| sexo | ENUM('F','M','otro') |  |
| correo | VARCHAR(40) | único si existe |
| direccion | VARCHAR(50) |  |
| ciudad | VARCHAR(30) |  |
| celular | VARCHAR(13) |  |
| eps | VARCHAR(60) |  |
| contacto_emergencia | VARCHAR(80) |  |
| telefono_emergencia | VARCHAR(13) |  |
| acudiente | VARCHAR(80) | obligatorio si es menor de edad |
| autoriza_datos_sensibles | BOOLEAN | obligatorio |
| estado | ENUM('activo','inactivo') |  |

**Reglas de negocio:**

- **RN-10**: Documento y correo del paciente son únicos; un paciente inactivo no puede recibir citas ni cobros.
- **RN-11**: Un paciente con citas o historia clínica no se elimina (conservación de 15 años): solo se inactiva.

**Validaciones de campos por historia:**

- HU-42: nombre y apellido (≤30); tipo_documento; numero_documento (≤13, único); fecha_nacimiento (pasada); correo (≤40); direccion (≤50); ciudad (≤30); celular (10–13 dígitos); eps (≤60); contacto y teléfono de emergencia; acudiente (si < 18 años); autorización de datos sensibles (obligatoria)

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-42 | RF-PAC-01, RF-PAC-02, RF-PAC-03 | HU_07.1.4, HU_07.1.8 |
| 2 | HU-43 | RF-PAC-04 | HU_07.1.1, HU_07.1.9 |
| 3 | HU-44 | RF-PAC-05 | HU_07.1.3, HU_07.1.11 |
| 4 | HU-45 | RF-PAC-06, RF-PAC-07 | HU_07.1.2, HU_07.1.12 |
| 5 | HU-46 | RF-PAC-08 | HU_07.1.5, HU_07.1.10 |
| 6 | HU-47 | RF-PAC-09, RF-PAC-10 | HU_07.1.6, HU_07.1.13 |
| 7 | HU-48 | RF-PAC-11, RF-PAC-12 | HU_07.1.7 |
| 8 | HU-49 | RF-PAC-13 | HU_07.1.14, HU_07.1.15 |

