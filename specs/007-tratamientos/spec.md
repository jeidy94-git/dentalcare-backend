# Feature Specification: Tratamientos

**Feature Branch**: `007-tratamientos`  
**Created**: 2026-11-21  
**Status**: Clarificada (2026-11-28)  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.7 · **Historias**: HU-50 – HU-55  
**Input**: "Mantiene el catálogo de tratamientos que ofrece el consultorio con su precio, descripción y duración estimada, base de las citas, los planes de tratamiento y los cobros. Actores: Administrador, Recepcionista."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Aclaraciones (Clarifications)

### Sesión 2026-11-28 (Product Owner)

- Q: ¿El catálogo se llama TRATAMIENTO, como en esta spec, o SERVICIO, como en la BD v2 (con `codigo_servicio`, `nombre_servicio` y `precio_base`)? → A: **TRATAMIENTO, como la spec.**
  - Se descarta `codigo_servicio`, porque no está en la spec (constitución, principio I).
  - Las specs 008, 009 y 010 referenciarán `id_tratamiento`.
  - Los 5 servicios de la v2 pasan a la semilla con duraciones de demostración.
- Decisiones derivadas (siguen precedentes aprobados; sin regla de negocio nueva):
  - **Uso en citas y cobros (HU-53, RN-13)**: CITA y VENTA son de las specs 008 y 010 y aún no existen. Se usa el mismo **punto de extensión** de la spec 002: un registro de verificadores de uso que hoy no encuentra ninguno y en el que esas specs registran los suyos.
    - Un tratamiento usado → 409 `TRATAMIENTO_EN_USO`, con `details.sugerencia = 'desactivar'` («ofrece desactivarlo»).
    - Sin uso → eliminación física.
  - **Solo activos (RN-12, SC-002)**: El servicio expone `exigirActivo(idTratamiento)` → 409 `TRATAMIENTO_INACTIVO`, para que citas y cobros lo usen al crear registros nuevos.
  - **Permisos por actor**:
    - Administrador: los 5 permisos `tratamientos.*`.
    - Recepcionista: recibe `tratamientos.ver` (HU-54 y HU-55 lo nombran como actor). Crear, editar, cambiar estado y eliminar son solo del Administrador (HU-50 a HU-53).
  - **Bloqueo optimista**: Se aplica a `PUT /tratamientos/:id` con `updated_at` y `updatedAt` obligatorio → 409 `DATOS_DESACTUALIZADOS`, por la regla transversal de la constitución («formularios abiertos más de 20 minutos deben recargarse»).
  - **Precio**:
    - Se guarda en COP como `DECIMAL(12,2)`: mínimo 1.000, máximo 9.999.999.999,99 y hasta 2 decimales.
    - La API lo recibe y lo devuelve como número.
  - **Búsqueda**: `q` busca por nombre (HU-55). `precioMin` ≤ `precioMax`; si no → 422.
  - **Nombre**: Es único sin distinguir mayúsculas y se guarda tal como se escribe, sin espacios a los lados.
  - **Caso límite del precio vigente**: Pertenece a la spec 010 (cobros), que decidirá entre el precio vigente o el pactado. Esta spec solo mantiene el precio actual.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Crear un tratamiento (Prioridad: P1) · HU-50

**Como** Administrador, **quiero** registrar un nuevo tratamiento con nombre, precio y descripción, **para** ofrecerlo en citas y cobros.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite ofrecerlo en citas y cobros.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/tratamientos` y en la pantalla «Tratamientos › Nuevo tratamiento», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el nombre «Resina en una superficie», precio $ 120.000, descripción y duración de 45 minutos, **cuando** guardo, **entonces** el tratamiento queda activo y veo «Tratamiento creado».
2. **Dado** un nombre ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** un precio menor a $ 1.000, **cuando** guardo, **entonces** el sistema lo rechaza (422).

### Historia 2 — Editar un tratamiento (Prioridad: P2) · HU-51

**Como** Administrador, **quiero** editar la información de un tratamiento, **para** mantener el catálogo actualizado.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite mantener el catálogo actualizado.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PUT /api/v1/tratamientos/:id` y en la pantalla «Tratamientos › Editar», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un tratamiento, **cuando** abro Editar, **entonces** veo sus datos actuales y al guardar cambios válidos se actualiza con mensaje de éxito.
2. **Dado** un precio menor a $ 1.000 o un nombre duplicado, **cuando** guardo, **entonces** el sistema lo rechaza.

### Historia 3 — Cambiar el estado de un tratamiento (Prioridad: P1) · HU-52

**Como** Administrador, **quiero** activar o desactivar un tratamiento, **para** saber cuáles están disponibles.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite saber cuáles están disponibles.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/tratamientos/:id/estado` y en la pantalla «Tratamientos (acción Cambiar estado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un tratamiento activo, **cuando** lo desactivo y confirmo, **entonces** deja de ofrecerse en citas y cobros nuevos.
2. **Dado** un tratamiento inactivo, **cuando** lo activo, **entonces** vuelve a ofrecerse.

### Historia 4 — Eliminar un tratamiento (Prioridad: P3) · HU-53

**Como** Administrador, **quiero** eliminar un tratamiento que no se ofrece, **para** evitar vender un servicio no disponible.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite evitar vender un servicio no disponible.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/tratamientos/:id` y en la pantalla «Tratamientos (acción Eliminar)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un tratamiento nunca usado, **cuando** lo elimino y confirmo, **entonces** se elimina del catálogo.
2. **Dado** un tratamiento usado en citas o cobros, **cuando** intento eliminarlo, **entonces** el sistema ofrece desactivarlo (409).

### Historia 5 — Listar los tratamientos (Prioridad: P1) · HU-54

**Como** Administrador o Recepcionista, **quiero** ver todos los tratamientos con nombre, precio y descripción, **para** conocer los servicios disponibles.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite conocer los servicios disponibles.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/tratamientos?page&limit&estado` y en la pantalla «Tratamientos (listado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** tratamientos registrados, **cuando** abro Tratamientos, **entonces** veo nombre, precio, descripción, duración y estado, diferenciando los inactivos.
2. **Dado** que no hay tratamientos, **cuando** abro la lista, **entonces** veo «No hay tratamientos registrados».

### Historia 6 — Buscar tratamientos (Prioridad: P2) · HU-55

**Como** Administrador o Recepcionista, **quiero** buscar tratamientos por nombre y rango de precio, **para** filtrarlos según la necesidad.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite filtrarlos según la necesidad.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/tratamientos?q&precioMin&precioMax` y en la pantalla «Tratamientos (buscador)», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el buscador, **cuando** escribo «resina» y un precio máximo de $ 200.000, **entonces** veo los tratamientos coincidentes.

### Casos límite (Edge Cases)

- Se cambia el precio de un tratamiento con citas pendientes: el cobro usa el precio vigente al momento del cobro, salvo que la cita tenga precio pactado en un plan de tratamiento.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar tratamientos con nombre (≤40, único), precio (mínimo $ 1.000), descripción (≤120) y duración en minutos. *(RF-TRT-01 · HU-50)*
- **FR-002**: El sistema DEBE mostrar un mensaje de éxito o de error al crear el tratamiento. *(RF-TRT-02 · HU-50)*
- **FR-003**: El sistema DEBE permitir editar un tratamiento con el formulario precargado y las validaciones de la creación. *(RF-TRT-03 · HU-51)*
- **FR-004**: El sistema DEBE cambiar el estado de un tratamiento con confirmación y excluir los inactivos de citas y cobros nuevos. *(RF-TRT-04 · HU-52)*
- **FR-005**: El sistema DEBE eliminar solo tratamientos sin uso, con confirmación, y ofrecer desactivar los usados. *(RF-TRT-05 · HU-53)*
- **FR-006**: El sistema DEBE listar los tratamientos con nombre, precio, descripción, duración y estado, diferenciando los inactivos e informando si no hay registros. *(RF-TRT-06 · HU-54)*
- **FR-007**: El sistema DEBE buscar tratamientos por nombre y rango de precio listando los coincidentes. *(RF-TRT-07 · HU-55)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5.

### Entidades clave (Key Entities)

- **Tratamiento**: Servicio odontológico. Atributos: id_tratamiento, nombre, descripcion, precio, duracion_min, estado, created_at, updated_at. Reemplaza la tabla SERVICIO de la v2.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: Recepción encuentra un tratamiento y su precio en menos de 5 segundos.
- **SC-002**: El 0 % de las citas o cobros incluye tratamientos inactivos.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 001-roles-permisos.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/tratamientos` | Crear un tratamiento | HU-50 |
| PUT | `/api/v1/tratamientos/:id` | Editar un tratamiento | HU-51 |
| PATCH | `/api/v1/tratamientos/:id/estado` | Cambiar el estado de un tratamiento | HU-52 |
| DELETE | `/api/v1/tratamientos/:id` | Eliminar un tratamiento | HU-53 |
| GET | `/api/v1/tratamientos?page&limit&estado` | Listar los tratamientos | HU-54 |
| GET | `/api/v1/tratamientos?q&precioMin&precioMax` | Buscar tratamientos | HU-55 |

**Pantallas (frontend vanilla):**

- Tratamientos › Nuevo tratamiento — HU-50
- Tratamientos › Editar — HU-51
- Tratamientos (acción Cambiar estado) — HU-52
- Tratamientos (acción Eliminar) — HU-53
- Tratamientos (listado) — HU-54
- Tratamientos (buscador) — HU-55

**Modelo de datos (lógico):**

*Tratamiento*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_tratamiento | INT | PK |
| nombre | VARCHAR(40) | obligatorio, único |
| descripcion | VARCHAR(120) |  |
| precio | DECIMAL(12,2) | ≥ 1000 |
| duracion_min | SMALLINT | 15–240, por defecto 30 |
| estado | ENUM('activo','inactivo') |  |

**Reglas de negocio:**

- **RN-12**: El precio mínimo de un tratamiento es $ 1.000 y su nombre es único; solo los tratamientos activos se agendan o cobran.
- **RN-13**: Un tratamiento usado en citas o cobros no se elimina: se inactiva.

**Validaciones de campos por historia:**

- HU-50: nombre (3–40, único); precio (≥ 1000); descripcion (≤120); duracion_min (15–240)

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-50 | RF-TRT-01, RF-TRT-02 | HU_09.1.1 |
| 2 | HU-51 | RF-TRT-03 | HU_09.1.2 |
| 3 | HU-52 | RF-TRT-04 | HU_09.1.3 |
| 4 | HU-53 | RF-TRT-05 | HU_09.1.4 |
| 5 | HU-54 | RF-TRT-06 | HU_09.1.5, HU_09.1.7 |
| 6 | HU-55 | RF-TRT-07 | HU_09.1.6 |

