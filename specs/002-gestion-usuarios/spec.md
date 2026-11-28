# Feature Specification: Gestión de usuarios

**Feature Branch**: `002-gestion-usuarios`  
**Created**: 2026-11-21  
**Status**: Clarificada (2026-11-28)  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.2 · **Historias**: HU-11 – HU-19  
**Input**: "Administra las cuentas del personal y de los pacientes. Las historias de la matriz para «Administrador» y «Usuario» sobre la misma acción se unifican. Actores: Administrador, Recepcionista, Especialista, Paciente."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Aclaraciones (Clarifications)

### Sesión 2026-11-28 (Product Owner)

- Q: ¿Dónde viven los datos personales: en USUARIO, como dice esta spec, o repartidos en PERSONAL y PACIENTE, como en la BD v2? → A: **Todo en USUARIO.**
  - USUARIO toma las columnas de esta spec: nombre, apellido, correo, tipo y número de documento, celular, dirección y ciudad.
  - La tabla PERSONAL de la v2 desaparece.
  - PACIENTE (spec 006) y ESPECIALISTA (spec 004) guardarán solo sus datos propios (EPS, especialidad…) enlazados por `id_usuario`.
- Q: HU-16 esc. 3 y HU-17 dependen de citas y cobros (specs 008 y 010), que aún no existen. ¿Qué se hace en esta spec? → A: **Punto de extensión.**
  - La spec 002 consulta los «pendientes» de un usuario mediante una función que hoy no encuentra ninguno; las specs 008 y 010 le registran sus verificaciones.
  - Se implementa y prueba ya la regla «usuario activo → 409».
  - HU-16 esc. 3 queda trazado hacia la spec 008.
- Q: ¿Qué protege las cuentas de administrador, si el Recepcionista puede editar y cambiar el estado de los usuarios? → A: **Dos reglas nuevas.**
  - **RN-26**: Cambiar el rol de un usuario, o crear, editar, inactivar o eliminar una cuenta con rol ADMINISTRADOR, exige además el permiso `roles.editar`; sin él → 403.
  - **RN-27**: No se puede inactivar ni eliminar al último administrador activo, ni quitarle el rol ADMINISTRADOR → 409.
- Q: ¿Cómo se exporta el reporte a PDF (HU-19) sin una librería fuera de la constitución? → A: El backend entrega **JSON y CSV** (`formato=json|csv`). El **PDF lo genera el frontend** con su vista de impresión (`window.print`). `formato=pdf` → 422 indicando usar la impresión. No se agregan dependencias.
- Decisiones derivadas (sin regla de negocio nueva):
  - **Nombres y tamaños de columna**: los de esta spec.
    - `correo` VARCHAR(40), `numero_documento` VARCHAR(13) y `celular` de 10–12 dígitos.
    - `tipo_documento` ∈ {CC, CE, TI, PAS}.
    - `contrasena_hash` en lugar de `password_hash`; `created_at`/`updated_at` en lugar de `fecha_creacion`.
  - **Bloqueo optimista**: `PUT /usuarios/:id` y `PUT /usuarios/me` usan el mismo mecanismo de la spec 001. Exigen `updatedAt` y responden 409 `DATOS_DESACTUALIZADOS` si el usuario cambió; el límite de 20 minutos lo aplica el frontend (FR-007).
  - **Permisos por actor**:
    - Administrador: los 5 permisos `usuarios.*`.
    - Recepcionista: `usuarios.ver`, `usuarios.editar` y `usuarios.cambiar_estado` (HU-12 a HU-16). Registrar y eliminar son solo del Administrador (HU-11, HU-17).
    - El reporte (HU-19, actor Administrador) exige `usuarios.ver` y `usuarios.crear`.
  - **`/usuarios/me`**: exige solo estar autenticado (FR-011, cualquier rol). Permite editar todos los datos personales excepto rol y estado.
  - **Contraseña**: Se define al registrar (8–30 caracteres, al menos una mayúscula y un número, bcrypt costo ≥ 10). Nunca se devuelve. Cambiarla o recuperarla es de la spec 003.
  - **Rol inactivo** (coherente con RN-03 de la spec 001):
    - No se puede asignar un rol inactivo → 422.
    - No se puede activar un usuario cuyo rol está inactivo → 409 `ROL_INACTIVO`.
  - **Respuestas**: El estado se guarda como `ACTIVO`/`INACTIVO`. `DELETE` responde 200 `{ eliminado: true }` (constitución v1.0.1).

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Registrar un usuario (Prioridad: P1) · HU-11

**Como** Administrador, **quiero** registrar un usuario con sus datos, rol y contraseña, **para** crearle una cuenta.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite crearle una cuenta.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/usuarios` y en la pantalla «Configuración › Usuarios › Nuevo usuario», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** nombre, apellido, correo, tipo y número de documento, celular, dirección, ciudad, rol y contraseña válidos, **cuando** guardo, **entonces** el sistema crea el usuario activo y muestra «Usuario registrado».
2. **Dado** un correo, celular o documento ya registrados, **cuando** guardo, **entonces** el sistema responde 409 indicando cuál.
3. **Dado** un campo vacío o sin rol, **cuando** guardo, **entonces** el sistema lo señala (422).

### Historia 2 — Listar usuarios (Prioridad: P1) · HU-12

**Como** Administrador o Recepcionista, **quiero** ver la tabla de usuarios, **para** conocer los usuarios registrados.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite conocer los usuarios registrados.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/usuarios?page&limit` y en la pantalla «Configuración › Usuarios (listado)», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** usuarios, **cuando** abro Usuarios, **entonces** veo nombre, apellido, identificación, correo, teléfono, rol, estado y acciones, con los inactivos diferenciados y con acciones limitadas.

### Historia 3 — Buscar usuarios (Prioridad: P2) · HU-13

**Como** Administrador o Recepcionista, **quiero** buscar usuarios por nombre, apellido, identificación, correo, rol, teléfono o estado, **para** filtrar la información.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite filtrar la información.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/usuarios?q&rol&estado` y en la pantalla «Configuración › Usuarios (buscador)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el buscador, **cuando** escribo «1036», **entonces** la tabla muestra solo los usuarios cuyos campos contienen ese texto.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo «No se encontraron usuarios».

### Historia 4 — Ver el detalle de un usuario (Prioridad: P2) · HU-14

**Como** Administrador o Recepcionista, **quiero** ver toda la información de un usuario, **para** consultarla completa.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite consultarla completa.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/usuarios/:id` y en la pantalla «Configuración › Usuarios › Detalle», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un usuario, **cuando** abro su detalle, **entonces** veo todos sus datos excepto la contraseña.
2. **Dado** un error al cargar, **cuando** abro el detalle, **entonces** veo un mensaje de error claro.

### Historia 5 — Editar un usuario (Prioridad: P2) · HU-15

**Como** Administrador o Recepcionista, **quiero** editar los datos de un usuario, **para** mantener su información actualizada.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite mantener su información actualizada.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PUT /api/v1/usuarios/:id` y en la pantalla «Configuración › Usuarios › Editar», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un usuario activo, **cuando** cambio su celular y ciudad y guardo, **entonces** el sistema actualiza los datos y lo confirma.
2. **Dado** un usuario inactivo, **cuando** intento editarlo, **entonces** el sistema lo impide.
3. **Dado** campos vacíos o datos duplicados, **cuando** guardo, **entonces** el sistema lo indica (422/409).
4. **Dado** el formulario abierto más de 20 minutos, **cuando** guardo, **entonces** el sistema pide recargar (409).

### Historia 6 — Cambiar el estado de un usuario (Prioridad: P1) · HU-16

**Como** Administrador o Recepcionista, **quiero** activar o desactivar un usuario en cualquier momento, **para** controlar su acceso.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite controlar su acceso.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/usuarios/:id/estado` y en la pantalla «Configuración › Usuarios (acción Cambiar estado)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un usuario activo, **cuando** lo desactivo y confirmo, **entonces** queda inactivo y no puede iniciar sesión ni realizar acciones.
2. **Dado** un usuario inactivo, **cuando** lo activo y confirmo, **entonces** recupera el acceso.
3. **Dado** un especialista con citas futuras, **cuando** intento desactivarlo, **entonces** el sistema advierte y lista las citas a reasignar. *(Se habilita con la spec 008-citas a través del punto de extensión de pendientes; ver Aclaraciones.)*

### Historia 7 — Eliminar un usuario (Prioridad: P3) · HU-17

**Como** Administrador, **quiero** eliminar un usuario que ya no se necesita, **para** retirar información no útil.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite retirar información no útil.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `DELETE /api/v1/usuarios/:id` y en la pantalla «Configuración › Usuarios (acción Eliminar)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un usuario inactivo sin citas ni cobros pendientes, **cuando** lo elimino y confirmo, **entonces** se elimina y veo «Usuario eliminado».
2. **Dado** un usuario activo o con acciones pendientes, **cuando** intento eliminarlo, **entonces** el sistema lo impide con el motivo (409).

### Historia 8 — Ver y editar mi información (Prioridad: P2) · HU-18

**Como** Usuario autenticado, **quiero** ver y actualizar mis datos personales, **para** mantenerlos al día.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite mantenerlos al día.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/usuarios/me`, `PUT /api/v1/usuarios/me` y en la pantalla «Mi perfil», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que inicié sesión, **cuando** abro Mi perfil, **entonces** veo mis datos completos.
2. **Dado** Mi perfil, **cuando** edito mi celular y dirección y guardo, **entonces** se actualizan; mi rol no es editable.
3. **Dado** un campo vacío, **cuando** guardo, **entonces** el sistema lo impide.

### Historia 9 — Generar el reporte de usuarios (Prioridad: P3) · HU-19

**Como** Administrador, **quiero** generar un reporte de usuarios por rol y estado, **para** revisar las cuentas del consultorio.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite revisar las cuentas del consultorio.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/reportes/usuarios?rol&estado&formato` y en la pantalla «Configuración › Usuarios › Reporte», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** usuarios, **cuando** genero el reporte filtrando por rol, **entonces** veo la lista con totales por estado y puedo exportarla a PDF o CSV.

### Casos límite (Edge Cases)

- El usuario es un especialista con citas futuras: inactivarlo exige reasignar o cancelar las citas (spec 008).
- Formulario de edición abierto más de 20 minutos: 409 y recarga.
- Un Recepcionista intenta asignar el rol ADMINISTRADOR o editar una cuenta de administrador: 403 (RN-26).
- Se intenta inactivar o eliminar al último administrador activo, o quitarle ese rol: 409 (RN-27).
- Se intenta activar un usuario cuyo rol está inactivo: 409.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar usuarios con nombre, apellido, correo, tipo y número de documento, celular, dirección, ciudad, rol y contraseña. *(RF-USR-01 · HU-11)*
- **FR-002**: El sistema DEBE rechazar correo, celular o documento duplicados y usuarios sin rol, mostrando mensaje de éxito o error. *(RF-USR-02 · HU-11)*
- **FR-003**: El sistema DEBE listar los usuarios con nombre, apellido, identificación, correo, teléfono, rol, estado y acciones, distinguiendo y limitando los inactivos. *(RF-USR-03 · HU-12)*
- **FR-004**: El sistema DEBE buscar usuarios por nombre, apellido, identificación, correo, rol, teléfono y estado, mostrando solo los coincidentes o un mensaje si no hay. *(RF-USR-04 · HU-13)*
- **FR-005**: El sistema DEBE mostrar el detalle completo de un usuario sin datos de autenticación y un mensaje claro si no se puede cargar. *(RF-USR-05 · HU-14)*
- **FR-006**: El sistema DEBE permitir editar los datos de usuarios activos con las validaciones del registro. *(RF-USR-06 · HU-15)*
- **FR-007**: El sistema DEBE impedir editar usuarios inactivos y aplicar el límite de 20 minutos del formulario. *(RF-USR-07 · HU-15)*
- **FR-008**: El sistema DEBE cambiar el estado de un usuario entre activo e inactivo, con confirmación, en cualquier momento. *(RF-USR-08 · HU-16)*
- **FR-009**: El sistema DEBE impedir el acceso y las acciones de los usuarios inactivos. *(RF-USR-09 · HU-16)*
- **FR-010**: El sistema DEBE eliminar solo usuarios inactivos sin acciones pendientes, con confirmación y mensaje de resultado. *(RF-USR-10 · HU-17)*
- **FR-011**: El sistema DEBE permitir a cada usuario ver y editar sus datos personales, excepto el rol, con las validaciones del registro. *(RF-USR-11 · HU-18)*
- **FR-012**: El sistema DEBE generar el reporte de usuarios por rol y estado con totales, en JSON y CSV desde el backend; el PDF lo produce el frontend con su vista de impresión. *(RF-USR-12 · HU-19)*
- **FR-013**: El sistema DEBE exigir el permiso `roles.editar`, además del permiso del endpoint, para cambiar el rol de un usuario o para crear, editar, inactivar o eliminar una cuenta con rol ADMINISTRADOR (403). *(RN-26 · HU-11, HU-15, HU-16, HU-17)*
- **FR-014**: El sistema DEBE impedir inactivar o eliminar al último administrador activo, o quitarle el rol ADMINISTRADOR (409 `ULTIMO_ADMINISTRADOR`). *(RN-27 · HU-15, HU-16, HU-17)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-SEG-02**: Las contraseñas deben almacenarse con bcrypt (costo 10 o mayor) y nunca devolverse ni registrarse.
- **RNF-USA-02**: Los registros inactivos deben distinguirse visualmente (color y etiqueta de texto) y sus acciones no permitidas deben aparecer deshabilitadas.

### Entidades clave (Key Entities)

- **Usuario**: Cuenta de acceso y datos personales de cualquier rol. Atributos: id_usuario, nombre, apellido, correo, tipo_documento, numero_documento, celular, direccion, ciudad, id_rol, contrasena_hash, estado, created_at, updated_at. Reemplaza la tabla PERSONAL de la v2.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El 100 % de los usuarios inactivos es rechazado al iniciar sesión.
- **SC-002**: Recepción encuentra un usuario por documento en menos de 5 segundos.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 001-roles-permisos.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/usuarios` | Registrar un usuario | HU-11 |
| GET | `/api/v1/usuarios?page&limit` | Listar usuarios | HU-12 |
| GET | `/api/v1/usuarios?q&rol&estado` | Buscar usuarios | HU-13 |
| GET | `/api/v1/usuarios/:id` | Ver el detalle de un usuario | HU-14 |
| PUT | `/api/v1/usuarios/:id` | Editar un usuario | HU-15 |
| PATCH | `/api/v1/usuarios/:id/estado` | Cambiar el estado de un usuario | HU-16 |
| DELETE | `/api/v1/usuarios/:id` | Eliminar un usuario | HU-17 |
| GET | `/api/v1/usuarios/me` | Ver y editar mi información | HU-18 |
| PUT | `/api/v1/usuarios/me` | Actualizar (me) | HU-18 |
| GET | `/api/v1/reportes/usuarios?rol&estado&formato` | Generar el reporte de usuarios | HU-19 |

**Pantallas (frontend vanilla):**

- Configuración › Usuarios › Nuevo usuario — HU-11
- Configuración › Usuarios (listado) — HU-12
- Configuración › Usuarios (buscador) — HU-13
- Configuración › Usuarios › Detalle — HU-14
- Configuración › Usuarios › Editar — HU-15
- Configuración › Usuarios (acción Cambiar estado) — HU-16
- Configuración › Usuarios (acción Eliminar) — HU-17
- Mi perfil — HU-18
- Configuración › Usuarios › Reporte — HU-19

**Modelo de datos (lógico):**

*Usuario*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_usuario | INT | PK |
| nombre | VARCHAR(20) | obligatorio |
| apellido | VARCHAR(40) | obligatorio |
| correo | VARCHAR(40) | único |
| tipo_documento | ENUM('CC','CE','TI','PAS') |  |
| numero_documento | VARCHAR(13) | único |
| celular | VARCHAR(12) | único |
| direccion | VARCHAR(50) |  |
| ciudad | VARCHAR(40) |  |
| id_rol | INT | FK, obligatorio |
| contrasena_hash | VARCHAR(255) |  |
| estado | ENUM('activo','inactivo') |  |
| updated_at | DATETIME |  |

**Reglas de negocio:**

- **RN-04**: Correo, número de documento y celular son únicos; todo usuario tiene un rol.
- **RN-05**: Solo se elimina un usuario inactivo sin acciones pendientes (citas o cobros pendientes); un usuario inactivo no puede editarse ni iniciar sesión.
- **RN-26**: Cambiar el rol de un usuario, o crear, editar, inactivar o eliminar una cuenta con rol ADMINISTRADOR, exige además el permiso `roles.editar`.
- **RN-27**: Siempre debe quedar al menos un administrador activo: no se puede inactivar ni eliminar al último, ni quitarle el rol ADMINISTRADOR.

**Validaciones de campos por historia:**

- HU-11: nombre (≤20); apellido (≤40); correo (≤40, único); tipo_documento; numero_documento (≤13, único); celular (10–12 dígitos, único); direccion (≤50); ciudad (≤40); id_rol (activo); contraseña (8–30, al menos una mayúscula y un número)

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-11 | RF-USR-01, RF-USR-02 | HU02.1.2 |
| 2 | HU-12 | RF-USR-03 | HU02.1.4, HU02.1.8 |
| 3 | HU-13 | RF-USR-04 | HU02.1.1, HU02.1.10 |
| 4 | HU-14 | RF-USR-05 | HU02.1.0, HU02.1.7 |
| 5 | HU-15 | RF-USR-06, RF-USR-07 | HU02.1.3, HU02.1.9 |
| 6 | HU-16 | RF-USR-08, RF-USR-09 | HU02.1.5, HU02.1.11 |
| 7 | HU-17 | RF-USR-10 | HU02.1.6 |
| 8 | HU-18 | RF-USR-11 | HU02.1.12, HU02.1.13 |
| 9 | HU-19 | RF-USR-12 | Inferida (ficha) |

