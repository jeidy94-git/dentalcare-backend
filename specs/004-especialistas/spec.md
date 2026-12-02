# Feature Specification: Especialistas

**Feature Branch**: `004-especialistas`  
**Created**: 2026-11-21  
**Status**: Draft  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.4 · **Historias**: HU-24 – HU-31  
**Input**: "Gestiona la información del personal especializado: datos personales y de contacto, especialidad, registro profesional y fecha de contrato, con su cuenta de acceso. Actores: Administrador, Especialista."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Registrar un especialista (Prioridad: P1) · HU-24

**Como** Administrador, **quiero** registrar un especialista con sus datos personales, contrato y cuenta de acceso, **para** darle acceso al sistema y llevar el registro del personal.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite darle acceso al sistema y llevar el registro del personal.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/especialistas` y en la pantalla «Especialistas › Nuevo especialista», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** nombre, apellido, fecha de nacimiento, fecha de contrato, tipo y número de documento, celular, correo, contraseña, tipo odontólogo, especialidad y registro profesional, **cuando** guardo, **entonces** el sistema crea el especialista activo y su usuario con rol Especialista.
2. **Dado** un documento o correo ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** campos vacíos o datos incorrectos (menor de edad, fecha de contrato futura de más de 30 días), **cuando** guardo, **entonces** el sistema no crea el especialista (422).

### Historia 2 — Listar especialistas (Prioridad: P1) · HU-25

**Como** Administrador, **quiero** ver la lista de especialistas, **para** mantener la información accesible y organizada.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantener la información accesible y organizada.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/especialistas?page&limit&estado` y en la pantalla «Especialistas (listado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** especialistas, **cuando** abro Especialistas, **entonces** veo nombre, identificación, teléfono, correo, tipo, estado y acciones, diferenciando los inactivos.
2. **Dado** que no hay especialistas, **cuando** abro el listado, **entonces** veo «No hay especialistas registrados».

### Historia 3 — Buscar especialistas (Prioridad: P2) · HU-26

**Como** Administrador, **quiero** buscar especialistas por nombre, identificación y estado, **para** encontrar rápidamente la información.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite encontrar rápidamente la información.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/especialistas?q&estado&tipo` y en la pantalla «Especialistas (buscador)», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el buscador, **cuando** escribo un nombre o documento y filtro por estado, **entonces** veo los coincidentes o «No se encontraron especialistas».

### Historia 4 — Ver el detalle de un especialista (Prioridad: P2) · HU-27

**Como** Administrador, **quiero** ver toda la información de un especialista, **para** estar al tanto de sus datos.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite estar al tanto de sus datos.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/especialistas/:id` y en la pantalla «Especialistas › Detalle», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un especialista, **cuando** abro su detalle, **entonces** veo sus datos organizados por secciones (personales, profesionales, contacto), su horario semanal y sus próximas citas.

### Historia 5 — Editar un especialista (Prioridad: P1) · HU-28

**Como** Administrador, **quiero** editar la información de un especialista, **para** mantenerla organizada y actualizada.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantenerla organizada y actualizada.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PUT /api/v1/especialistas/:id` y en la pantalla «Especialistas › Editar», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un especialista, **cuando** cambio su celular y especialidad, **entonces** el sistema guarda los cambios.
2. **Dado** un nuevo documento o correo ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** campos vacíos o incorrectos, **cuando** guardo, **entonces** el sistema no edita (422).

### Historia 6 — Cambiar el estado de un especialista (Prioridad: P1) · HU-29

**Como** Administrador, **quiero** activar o desactivar un especialista, **para** limitar sus funciones cuando no esté trabajando.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite limitar sus funciones cuando no esté trabajando.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/especialistas/:id/estado` y en la pantalla «Especialistas (acción Cambiar estado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un especialista sin citas pendientes, **cuando** lo desactivo y confirmo, **entonces** queda inactivo, su usuario se inactiva y no aparece para agendar.
2. **Dado** un especialista con citas pendientes, **cuando** intento desactivarlo, **entonces** el sistema lista las citas y pide reasignarlas o cancelarlas primero (409).

### Historia 7 — Eliminar un especialista (Prioridad: P3) · HU-30

**Como** Administrador, **quiero** eliminar el registro de un especialista desactivado, **para** mantener el orden del sistema.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite mantener el orden del sistema.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/especialistas/:id` y en la pantalla «Especialistas (acción Eliminar)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un especialista inactivo sin citas, **cuando** lo elimino y confirmo, **entonces** se elimina y veo «Especialista eliminado».
2. **Dado** un especialista activo, con citas pendientes o con historias clínicas firmadas, **cuando** intento eliminarlo, **entonces** el sistema lo impide (409).

### Historia 8 — Ver mi información como especialista (Prioridad: P3) · HU-31

**Como** Especialista, **quiero** ver la información que el consultorio tiene sobre mí, **para** verificar que esté correcta.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite verificar que esté correcta.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/especialistas/me` y en la pantalla «Portal del especialista › Mi información», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que inicié sesión como Especialista, **cuando** abro Mi información, **entonces** veo mis datos organizados y mi horario.

### Casos límite (Edge Cases)

- Se desactiva un especialista con citas pendientes: el sistema lista las citas para reasignar antes de confirmar.
- El odontólogo no tiene registro profesional: se rechaza el registro (el higienista y el auxiliar no lo requieren).

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar especialistas con datos personales, fecha de contrato, documento, contacto, tipo, especialidad, registro profesional y contraseña, creando su usuario con rol Especialista. *(RF-ESP-01 · HU-24)*
- **FR-002**: El sistema DEBE validar campos obligatorios, mayoría de edad y unicidad de documento y correo. *(RF-ESP-02 · HU-24)*
- **FR-003**: El sistema DEBE listar los especialistas con nombre, identificación, teléfono, correo, tipo, estado y acciones, diferenciando y limitando los inactivos. *(RF-ESP-03 · HU-25)*
- **FR-004**: El sistema DEBE buscar especialistas por nombre, identificación y estado e informar cuando no haya coincidencias. *(RF-ESP-04 · HU-26)*
- **FR-005**: El sistema DEBE mostrar el detalle del especialista con datos personales, profesionales y de contacto, su horario y sus próximas citas. *(RF-ESP-05 · HU-27)*
- **FR-006**: El sistema DEBE permitir editar los datos del especialista con las validaciones del registro, incluida la unicidad de documento y correo. *(RF-ESP-06 · HU-28)*
- **FR-007**: El sistema DEBE cambiar el estado del especialista con confirmación, inactivando su usuario y excluyéndolo de la agenda. *(RF-ESP-07 · HU-29)*
- **FR-008**: El sistema DEBE impedir desactivar especialistas con citas pendientes. *(RF-ESP-08 · HU-29)*
- **FR-009**: El sistema DEBE eliminar especialistas inactivos sin citas ni anotaciones clínicas, con confirmación y mensaje de resultado. *(RF-ESP-09 · HU-30)*
- **FR-010**: El sistema DEBE mostrar al Especialista autenticado su información y su horario. *(RF-ESP-10 · HU-31)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-PRI-03**: Un Paciente solo ve sus datos, citas y pagos; un Especialista solo su agenda, sus novedades y las historias de sus pacientes.

### Entidades clave (Key Entities)

- **Especialista**: Profesional del consultorio. Atributos: id_especialista, id_usuario, nombre, apellido, fecha_nacimiento, fecha_contrato, tipo_documento, numero_documento, celular, correo, tipo, especialidad, registro_profesional, color_agenda, estado.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El 100 % de los especialistas activos tiene horario configurado antes de recibir citas.
- **SC-002**: El Administrador registra un especialista en menos de 2 minutos.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 002-gestion-usuarios.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/especialistas` | Registrar un especialista | HU-24 |
| GET | `/api/v1/especialistas?page&limit&estado` | Listar especialistas | HU-25 |
| GET | `/api/v1/especialistas?q&estado&tipo` | Buscar especialistas | HU-26 |
| GET | `/api/v1/especialistas/:id` | Ver el detalle de un especialista | HU-27 |
| PUT | `/api/v1/especialistas/:id` | Editar un especialista | HU-28 |
| PATCH | `/api/v1/especialistas/:id/estado` | Cambiar el estado de un especialista | HU-29 |
| DELETE | `/api/v1/especialistas/:id` | Eliminar un especialista | HU-30 |
| GET | `/api/v1/especialistas/me` | Ver mi información como especialista | HU-31 |

**Pantallas (frontend vanilla):**

- Especialistas › Nuevo especialista — HU-24
- Especialistas (listado) — HU-25
- Especialistas (buscador) — HU-26
- Especialistas › Detalle — HU-27
- Especialistas › Editar — HU-28
- Especialistas (acción Cambiar estado) — HU-29
- Especialistas (acción Eliminar) — HU-30
- Portal del especialista › Mi información — HU-31

**Modelo de datos (lógico):**

*Especialista*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_especialista | INT | PK |
| id_usuario | INT | FK, único |
| nombre | VARCHAR(50) |  |
| apellido | VARCHAR(50) |  |
| fecha_nacimiento | DATE | ≥ 18 años |
| fecha_contrato | DATE |  |
| tipo_documento | VARCHAR(2) |  |
| numero_documento | VARCHAR(14) | único |
| celular | VARCHAR(14) |  |
| correo | VARCHAR(40) | único |
| tipo | ENUM('odontologo','especialista','higienista','auxiliar') |  |
| especialidad | VARCHAR(60) | p. ej. ortodoncia |
| registro_profesional | VARCHAR(20) | obligatorio para odontólogos |
| color_agenda | CHAR(7) | hex |
| estado | ENUM('activo','inactivo') |  |

**Reglas de negocio:**

- **RN-07**: Documento y correo únicos; un especialista inactivo no recibe citas; solo se elimina un especialista inactivo sin citas pendientes.

**Validaciones de campos por historia:**

- HU-24: nombre y apellido (≤50); fecha_nacimiento (≥18 años); fecha_contrato; tipo_documento (CC, CE); numero_documento (≤14, único); celular (≤14); correo (≤40, único); tipo; especialidad (≤60); registro_profesional (obligatorio si tipo es odontólogo o especialista); contraseña

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-24 | RF-ESP-01, RF-ESP-02 | HU_13.1.4 |
| 2 | HU-25 | RF-ESP-03 | HU_13.1.1 |
| 3 | HU-26 | RF-ESP-04 | HU_13.1.2 |
| 4 | HU-27 | RF-ESP-05 | HU_13.1.3 |
| 5 | HU-28 | RF-ESP-06 | HU_13.1.5 |
| 6 | HU-29 | RF-ESP-07, RF-ESP-08 | HU_13.1.6 |
| 7 | HU-30 | RF-ESP-09 | HU_13.1.7 |
| 8 | HU-31 | RF-ESP-10 | HU_13.1.13 |

