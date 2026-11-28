# Feature Specification: Roles y permisos

**Feature Branch**: `001-roles-permisos`  
**Created**: 2026-11-21  
**Status**: Clarificada (2026-11-27)  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.1 · **Historias**: HU-01 – HU-10  
**Input**: "Administra los roles y los permisos que cada rol tiene sobre los módulos; un módulo puede tener varios permisos (ver, crear, editar, cambiar estado, eliminar). Actores: Administrador."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Aclaraciones (Clarifications)

### Sesión 2026-11-27 (Product Owner)

- Q: ¿Qué modelo de catálogo de permisos se usa, el de la spec (módulo + acción) o los 11 permisos gruesos de la BD actual? → A: El de la spec. `PERMISO` tiene `modulo` + `accion` y su `nombre` es `modulo.accion` (p. ej. `citas.ver`). El catálogo semilla actual se reemplaza y el cambio se registra en `CAMBIOS.md`.
- Q: ¿Cómo detecta el servidor que el rol cambió mientras el formulario de edición estaba abierto (FR-004)? → A: Por bloqueo optimista con `ROL.updated_at`. El cliente reenvía el `updatedAt` que recibió al abrir el formulario; si no coincide con el actual, el servidor responde 409 `DATOS_DESACTUALIZADOS`. El límite de 20 minutos lo aplica el frontend, que obliga a recargar.
- Q: ¿Se puede eliminar un rol que solo tiene usuarios inactivos (HU-07)? → A: No. Un rol se elimina físicamente solo si no tiene **ningún** usuario (ni activo ni inactivo), porque `USUARIO.id_rol` es obligatorio. En otro caso responde 409 indicando cuántos usuarios tiene.
- Q: ¿Cómo se cumple RNF-SEG-04 (403 sin permiso) si el inicio de sesión es de la spec 003? → A: Esta spec crea los middlewares transversales `autenticar` (verifica el JWT Bearer) y `autorizar('<modulo>.<accion>')`. Los permisos se leen de la BD en cada petición, no del token, para que FR-016 aplique en la siguiente petición. El endpoint de login llega en la spec 003; mientras tanto, las pruebas firman los tokens directamente.
- Q: ¿Se pueden retirar del rol ADMINISTRADOR los permisos de administración de roles? → A: No. Se agrega **RN-25**: los permisos `roles.*` del rol base ADMINISTRADOR están protegidos, porque sin ellos nadie podría volver a administrar roles.
  - *Nota 2026-11-28*: se había publicado como RN-04, pero las RN tienen numeración **global** en el proyecto (RN-01..RN-24 en las specs 001–012) y RN-04 pertenece a la spec 002. Se renumera a **RN-25**, el siguiente número libre. El código de error `PERMISO_PROTEGIDO` y FR-019 no cambian.
- Decisiones derivadas (sin regla de negocio nueva):
  - `DELETE` responde 200 con `{ "eliminado": true }` (constitución v1.0.1).
  - `PUT /roles/:id/permisos` reemplaza el conjunto completo de permisos del rol (seleccionar o deseleccionar en la misma vista, HU-08 y HU-10).
  - El estado se guarda como `ACTIVO`/`INACTIVO`, igual que el resto de la BD; la API acepta cualquier combinación de mayúsculas y minúsculas.
  - Los roles base se marcan con la columna `es_base`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Registrar un rol (Prioridad: P1) · HU-01

**Como** Administrador, **quiero** registrar un rol con nombre, descripción, estado y permisos, **para** configurar los accesos al aplicativo.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite configurar los accesos al aplicativo.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/roles` y en la pantalla «Configuración › Roles › Nuevo rol», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que ingreso el nombre «Auxiliar», una descripción de hasta 120 caracteres y selecciono al menos un permiso, **cuando** guardo, **entonces** el sistema crea el rol y muestra «Rol registrado».
2. **Dado** un nombre ya registrado, **cuando** guardo, **entonces** el sistema responde «Ya existe un rol con ese nombre» (409).
3. **Dado** campos vacíos, un nombre de más de 40 caracteres o ningún permiso, **cuando** guardo, **entonces** el sistema muestra el error junto al campo (422).

### Historia 2 — Editar un rol (Prioridad: P1) · HU-02

**Como** Administrador, **quiero** editar el nombre, la descripción y los permisos de un rol, **para** actualizar sus accesos.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite actualizar sus accesos.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/roles/:id`, `PUT /api/v1/roles/:id` y en la pantalla «Configuración › Roles › Editar», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un rol, **cuando** abro Editar, **entonces** el formulario muestra sus datos y permisos actuales y puedo seleccionar o deseleccionar permisos.
2. **Dado** cambios válidos, **cuando** guardo, **entonces** el sistema actualiza el rol y muestra «Rol actualizado».
3. **Dado** que el formulario lleva abierto más de 20 minutos y otro usuario modificó el rol, **cuando** guardo, **entonces** el sistema responde 409 y pide recargar los datos.
4. **Dado** un campo vacío o un nombre duplicado, **cuando** guardo, **entonces** el sistema lo indica (422/409).

### Historia 3 — Listar roles (Prioridad: P2) · HU-03

**Como** Administrador, **quiero** ver los roles en una tabla con su estado y acciones, **para** visualizar la información de forma organizada.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite visualizar la información de forma organizada.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/roles?page&limit&estado` y en la pantalla «Configuración › Roles (listado)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** roles registrados, **cuando** abro Roles, **entonces** veo una tabla con nombre, estado y acciones (ver, editar, eliminar), con los inactivos diferenciados visualmente.
2. **Dado** un rol inactivo, **cuando** reviso sus acciones, **entonces** solo están habilitadas Ver y Activar.

### Historia 4 — Ver el detalle de un rol (Prioridad: P2) · HU-04

**Como** Administrador, **quiero** ver la información de un rol, **para** conocer sus usuarios, módulos y permisos.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite conocer sus usuarios, módulos y permisos.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/roles/:id` y en la pantalla «Configuración › Roles › Detalle», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un rol, **cuando** abro su detalle, **entonces** veo nombre, descripción, usuarios asociados, y módulos con sus permisos, y un botón Editar.
2. **Dado** un id inexistente, **cuando** abro el detalle, **entonces** veo «Rol no encontrado» (404).

### Historia 5 — Buscar roles (Prioridad: P2) · HU-05

**Como** Administrador, **quiero** buscar roles por nombre y estado, **para** encontrar la información que necesito.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite encontrar la información que necesito.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/roles?q&estado` y en la pantalla «Configuración › Roles (buscador)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** roles, **cuando** busco «aux» y filtro por activos, **entonces** la tabla muestra solo los que coinciden.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo «No se encontraron roles».

### Historia 6 — Cambiar el estado de un rol (Prioridad: P1) · HU-06

**Como** Administrador, **quiero** activar o desactivar un rol, **para** controlar su uso.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite controlar su uso.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/roles/:id/estado` y en la pantalla «Configuración › Roles (acción Cambiar estado)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un rol activo con 3 usuarios, **cuando** lo desactivo, **entonces** el sistema me pide confirmar indicando que se desactivarán 3 usuarios; al confirmar, rol y usuarios quedan inactivos.
2. **Dado** un rol inactivo, **cuando** lo activo y confirmo, **entonces** queda activo (sus usuarios se reactivan uno a uno desde Usuarios).
3. **Dado** un rol base, **cuando** intento desactivarlo, **entonces** el sistema lo impide.

### Historia 7 — Eliminar un rol (Prioridad: P2) · HU-07

**Como** Administrador, **quiero** eliminar un rol que no se usa, **para** mantener organizada la información.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite mantener organizada la información.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/roles/:id` y en la pantalla «Configuración › Roles (acción Eliminar)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un rol sin usuarios, **cuando** lo elimino y confirmo, **entonces** se elimina y la lista se actualiza.
2. **Dado** un rol con usuarios (activos o inactivos), **cuando** intento eliminarlo, **entonces** el sistema lo impide e indica cuántos usuarios tiene (409).
3. **Dado** un rol base, **cuando** intento eliminarlo, **entonces** el sistema lo impide.

### Historia 8 — Asignar permisos a un rol (Prioridad: P1) · HU-08

**Como** Administrador, **quiero** asignar permisos de los módulos a un rol, **para** autorizar el acceso a partes de la aplicación.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite autorizar el acceso a partes de la aplicación.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/permisos`, `PUT /api/v1/roles/:id/permisos` y en la pantalla «Configuración › Roles › Permisos», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un rol, **cuando** abro Asignar permisos, **entonces** veo todos los permisos del catálogo agrupados por módulo y puedo marcar más de uno por módulo.
2. **Dado** que marco «citas.ver» y «citas.crear», **cuando** guardo, **entonces** quedan asociados al rol.
3. **Dado** que intento guardar sin ningún permiso, **cuando** confirmo, **entonces** el sistema lo rechaza (422).

### Historia 9 — Retirar un permiso de un rol (Prioridad: P2) · HU-09

**Como** Administrador, **quiero** retirar un permiso asignado a un rol, **para** quitarle un acceso.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite quitarle un acceso.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/roles/:id/permisos/:idPermiso` y en la pantalla «Configuración › Roles › Permisos (Retirar)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un permiso asociado, **cuando** lo retiro, **entonces** se desasocia del rol y los usuarios con ese rol pierden la función en su siguiente petición.
2. **Dado** que es el último permiso del rol, **cuando** intento retirarlo, **entonces** el sistema lo impide (409).

### Historia 10 — Listar los permisos de un rol (Prioridad: P2) · HU-10

**Como** Administrador, **quiero** ver los permisos asociados a un rol con su módulo, **para** visualizar sus accesos.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite visualizar sus accesos.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/roles/:id/permisos` y en la pantalla «Configuración › Roles › Permisos», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un rol, **cuando** abro Permisos, **entonces** veo una tabla con permiso y nombre del módulo, y casillas para seleccionar o deseleccionar cada permiso del módulo.

### Casos límite (Edge Cases)

- Formulario de edición abierto más de 20 minutos: al guardar, el sistema informa que los datos pudieron cambiar y pide recargar (409).
- Se intenta retirar el último permiso del rol: se rechaza.
- Se intenta quitar al rol ADMINISTRADOR un permiso `roles.*`, ya sea retirándolo o reemplazando su lista: se rechaza (409, RN-25).

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar roles con nombre (máximo 40), descripción (máximo 120), estado y uno o más permisos. *(RF-ROL-01 · HU-01)*
- **FR-002**: El sistema DEBE rechazar nombres de rol duplicados y mostrar mensaje de éxito o de error. *(RF-ROL-02 · HU-01)*
- **FR-003**: El sistema DEBE permitir editar nombre, descripción y permisos de un rol con el formulario precargado. *(RF-ROL-03 · HU-02)*
- **FR-004**: El sistema DEBE rechazar la edición (409 `DATOS_DESACTUALIZADOS`) cuando el `updatedAt` enviado no coincida con el del rol, es decir, cuando el rol cambió desde que se abrió el formulario. El frontend DEBE recargar el formulario cuando supere 20 minutos abierto. *(RF-ROL-04 · HU-02)*
- **FR-005**: El sistema DEBE validar campos vacíos, tipos y nombres duplicados al editar. *(RF-ROL-05 · HU-02)*
- **FR-006**: El sistema DEBE listar todos los roles con nombre, estado y acciones, diferenciando visualmente los inactivos y limitando sus acciones. *(RF-ROL-06 · HU-03)*
- **FR-007**: El sistema DEBE mostrar el detalle de un rol con nombre, descripción, usuarios asociados, módulos y permisos, con acceso directo a su edición. *(RF-ROL-07 · HU-04)*
- **FR-008**: El sistema DEBE buscar roles por nombre y estado mostrando los resultados en la tabla e informando cuando no haya coincidencias. *(RF-ROL-08 · HU-05)*
- **FR-009**: El sistema DEBE cambiar el estado de un rol con confirmación previa. *(RF-ROL-09 · HU-06)*
- **FR-010**: El sistema DEBE desactivar los usuarios asociados al desactivar un rol, informando cuántos se afectarán antes de confirmar. *(RF-ROL-10 · HU-06)*
- **FR-011**: El sistema DEBE impedir desactivar roles base. *(RF-ROL-11 · HU-06)*
- **FR-012**: El sistema DEBE eliminar roles sin usuarios, con confirmación, y retornar la lista actualizada. *(RF-ROL-12 · HU-07)*
- **FR-013**: El sistema DEBE impedir eliminar roles con usuarios (activos o inactivos) o roles base. *(RF-ROL-13 · HU-07)*
- **FR-014**: El sistema DEBE mostrar todos los permisos existentes y asociar al rol los seleccionados, admitiendo varios permisos por módulo. *(RF-ROL-14 · HU-08)*
- **FR-015**: El sistema DEBE exigir al menos un permiso asociado al rol. *(RF-ROL-15 · HU-08)*
- **FR-016**: El sistema DEBE desasociar permisos de un rol y limitar inmediatamente las funciones de sus usuarios; por eso los permisos se consultan en la BD en cada petición autenticada. *(RF-ROL-16 · HU-09)*
- **FR-017**: El sistema DEBE impedir retirar el último permiso de un rol. *(RF-ROL-17 · HU-09)*
- **FR-018**: El sistema DEBE listar los permisos de un rol con su módulo y permitir seleccionarlos o deseleccionarlos desde la misma vista. *(RF-ROL-18 · HU-10)*
- **FR-019**: El sistema DEBE impedir que el rol base ADMINISTRADOR pierda cualquiera de los permisos `roles.*`, al retirar un permiso, al reemplazar sus permisos o al editar el rol, y responder 409 `PERMISO_PROTEGIDO`. *(RN-25 · HU-02, HU-08, HU-09)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-SEG-04**: Cada operación debe verificar en el servidor el permiso del rol y responder 403 cuando no lo tenga.

### Entidades clave (Key Entities)

- **Rol**: Perfil de acceso. Atributos: id_rol, nombre_rol, descripcion, es_base, estado, created_at, updated_at.
- **Permiso**: Permiso del catálogo. Atributos: id_permiso, modulo, accion, nombre (`modulo.accion`), descripcion.
- **RolPermiso**: Permisos del rol (tabla intermedia). Atributos: id_rol, id_permiso, PK compuesta.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El Administrador configura un rol con sus permisos en menos de 2 minutos.
- **SC-002**: El 100 % de las peticiones sin el permiso requerido responde 403.

## Supuestos (Assumptions)

- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/roles` | Registrar un rol | HU-01 |
| GET | `/api/v1/roles/:id` | Editar un rol | HU-02, HU-04 |
| PUT | `/api/v1/roles/:id` | Actualizar (roles) | HU-02 |
| GET | `/api/v1/roles?page&limit&estado` | Listar roles | HU-03 |
| GET | `/api/v1/roles?q&estado` | Buscar roles | HU-05 |
| PATCH | `/api/v1/roles/:id/estado` | Cambiar el estado de un rol | HU-06 |
| DELETE | `/api/v1/roles/:id` | Eliminar un rol | HU-07 |
| GET | `/api/v1/permisos` | Asignar permisos a un rol | HU-08 |
| PUT | `/api/v1/roles/:id/permisos` | Actualizar (permisos) | HU-08 |
| DELETE | `/api/v1/roles/:id/permisos/:idPermiso` | Retirar un permiso de un rol | HU-09 |
| GET | `/api/v1/roles/:id/permisos` | Listar los permisos de un rol | HU-10 |

**Pantallas (frontend vanilla):**

- Configuración › Roles › Nuevo rol — HU-01
- Configuración › Roles › Editar — HU-02
- Configuración › Roles (listado) — HU-03
- Configuración › Roles › Detalle — HU-04
- Configuración › Roles (buscador) — HU-05
- Configuración › Roles (acción Cambiar estado) — HU-06
- Configuración › Roles (acción Eliminar) — HU-07
- Configuración › Roles › Permisos — HU-08, HU-10
- Configuración › Roles › Permisos (Retirar) — HU-09

**Modelo de datos (lógico):**

*Rol*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_rol | INT | PK |
| nombre | VARCHAR(40) | obligatorio, único |
| descripcion | VARCHAR(120) |  |
| es_base | BOOLEAN |  |
| estado | ENUM('activo','inactivo') |  |
| updated_at | DATETIME | para control de concurrencia |

*Permiso*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_permiso | INT | PK |
| modulo | VARCHAR(40) |  |
| accion | ENUM('ver','crear','editar','cambiar_estado','eliminar','anular') |  |
| nombre | VARCHAR(80) | único |

*RolPermiso*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_rol | INT | FK |
| id_permiso | INT | FK |
| PK compuesta |  |  |

**Reglas de negocio:**

- **RN-01**: El sistema arranca con los roles base Administrador, Recepcionista, Especialista y Paciente; los roles base no se eliminan.
- **RN-02**: Todo rol tiene al menos un permiso; el nombre del rol es único.
- **RN-03**: Al inactivar un rol se inactivan sus usuarios (previa confirmación); no se elimina un rol con usuarios (activos o inactivos) ni un rol base.
- **RN-25**: El rol base ADMINISTRADOR conserva siempre los permisos `roles.ver`, `roles.crear`, `roles.editar`, `roles.cambiar_estado` y `roles.eliminar`; no se le pueden retirar.

**Validaciones de campos por historia:**

- HU-01: nombre (3–40, único); descripcion (≤120); estado (activo | inactivo); permisos (≥1)

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-01 | RF-ROL-01, RF-ROL-02 | HU01.1.1 |
| 2 | HU-02 | RF-ROL-03, RF-ROL-04, RF-ROL-05 | HU01.1.2 |
| 3 | HU-03 | RF-ROL-06 | HU01.1.3 |
| 4 | HU-04 | RF-ROL-07 | HU0.1.1.0 |
| 5 | HU-05 | RF-ROL-08 | HU01.1.9 |
| 6 | HU-06 | RF-ROL-09, RF-ROL-10, RF-ROL-11 | HU01.1.5 |
| 7 | HU-07 | RF-ROL-12, RF-ROL-13 | HU01.1.4 |
| 8 | HU-08 | RF-ROL-14, RF-ROL-15 | HU01.1.6 |
| 9 | HU-09 | RF-ROL-16, RF-ROL-17 | HU01.1.7 |
| 10 | HU-10 | RF-ROL-18 | HU01.1.8 |

