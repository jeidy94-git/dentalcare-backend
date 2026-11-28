# Feature Specification: Gestión de acceso

**Feature Branch**: `003-gestion-acceso`  
**Created**: 2026-11-21  
**Status**: Draft  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.3 · **Historias**: HU-20 – HU-23  
**Input**: "Controla el ingreso al sistema con correo y contraseña, el registro de pacientes y la recuperación de contraseña por correo. Actores: Administrador, Recepcionista, Especialista, Paciente."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Iniciar sesión (Prioridad: P1) · HU-20

**Como** Usuario registrado, **quiero** iniciar sesión con mi correo y contraseña, **para** usar las funciones del aplicativo.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite usar las funciones del aplicativo.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/auth/login` y en la pantalla «Inicio de sesión», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un correo registrado en una cuenta activa y la contraseña correcta, **cuando** ingreso, **entonces** el sistema crea la sesión y me lleva al inicio de mi rol.
2. **Dado** datos que no coinciden con los registrados, **cuando** ingreso, **entonces** veo «Correo o contraseña incorrectos» (401).
3. **Dado** una cuenta desactivada, **cuando** ingreso, **entonces** veo «Su cuenta está inactiva. Comuníquese con el consultorio».
4. **Dado** 5 intentos fallidos en 15 minutos, **cuando** intento de nuevo, **entonces** el sistema bloquea el correo 15 minutos.

### Historia 2 — Crear mi cuenta como paciente (Prioridad: P1) · HU-21

**Como** Paciente, **quiero** registrarme con mis datos y una contraseña, **para** agendar y consultar mis citas en línea.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite agendar y consultar mis citas en línea.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/auth/registro` y en la pantalla «Registro de paciente», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** nombre, apellido, tipo y número de documento, correo, celular, dirección, ciudad, contraseña válida y la autorización de datos sensibles, **cuando** me registro, **entonces** el sistema crea mi usuario con rol Paciente y mi ficha de paciente y muestra «Registro exitoso».
2. **Dado** una contraseña de menos de 8 caracteres o sin mayúscula, **cuando** me registro, **entonces** el sistema lo rechaza indicando la regla.
3. **Dado** un correo o documento ya registrado, **cuando** me registro, **entonces** el sistema responde 409.
4. **Dado** que la recepción ya me había registrado como paciente con el mismo documento, **cuando** creo la cuenta, **entonces** se vincula a mi ficha existente.

### Historia 3 — Cerrar sesión (Prioridad: P1) · HU-22

**Como** Usuario autenticado, **quiero** cerrar mi sesión, **para** finalizarla de forma segura.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite finalizarla de forma segura.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/auth/logout` y en la pantalla «Menú de usuario › Cerrar sesión», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una sesión activa, **cuando** cierro sesión, **entonces** el sistema la invalida y me redirige a Iniciar sesión.
2. **Dado** la sesión cerrada, **cuando** intento usar una función, **entonces** el sistema exige una nueva sesión (401).

### Historia 4 — Recuperar mi contraseña (Prioridad: P1) · HU-23

**Como** Usuario registrado, **quiero** recuperar mi contraseña con el correo de mi cuenta, **para** volver a tener acceso.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite volver a tener acceso.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/auth/recuperar`, `POST /api/v1/auth/restablecer` y en la pantalla «Recuperar contraseña; Restablecer contraseña», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el correo de una cuenta activa, **cuando** solicito recuperar, **entonces** recibo un enlace válido por 1 hora y de un solo uso.
2. **Dado** el enlace vigente, **cuando** ingreso la nueva contraseña y su confirmación iguales, **entonces** se actualiza y recibo un correo de confirmación del cambio.
3. **Dado** que la confirmación no coincide, el enlace ya se usó o venció, **cuando** intento cambiarla, **entonces** el sistema lo rechaza con el motivo.

### Casos límite (Edge Cases)

- Recuperación pedida para una cuenta inactiva: el sistema responde el mensaje genérico y no envía enlace.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE autenticar con correo y contraseña a usuarios de cuentas activas y crear la sesión (token JWT). *(RF-ACC-01 · HU-20)*
- **FR-002**: El sistema DEBE informar cuando las credenciales no coinciden o la cuenta está desactivada. *(RF-ACC-02 · HU-20)*
- **FR-003**: El sistema DEBE bloquear temporalmente un correo tras 5 intentos fallidos en 15 minutos. *(RF-ACC-03 · HU-20)*
- **FR-004**: El sistema DEBE permitir a los pacientes crear su cuenta con sus datos personales, contraseña y autorización de datos sensibles. *(RF-ACC-04 · HU-21)*
- **FR-005**: El sistema DEBE validar la política de contraseña y la unicidad de correo y documento. *(RF-ACC-05 · HU-21)*
- **FR-006**: El sistema DEBE crear o vincular la ficha de paciente con la cuenta. *(RF-ACC-06 · HU-21)*
- **FR-007**: El sistema DEBE cerrar la sesión invalidando el token, exigir una nueva sesión y redirigir al inicio de sesión. *(RF-ACC-07 · HU-22)*
- **FR-008**: El sistema DEBE enviar un enlace de recuperación de un solo uso válido por 1 hora al correo de una cuenta activa. *(RF-ACC-08 · HU-23)*
- **FR-009**: El sistema DEBE verificar que la nueva contraseña coincida con su confirmación y cumpla la política. *(RF-ACC-09 · HU-23)*
- **FR-010**: El sistema DEBE enviar un correo de confirmación al cambiar la contraseña. *(RF-ACC-10 · HU-23)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-SEG-02**: Las contraseñas deben almacenarse con bcrypt (costo 10 o mayor) y nunca devolverse ni registrarse.
- **RNF-SEG-03**: Todo endpoint, salvo inicio de sesión, registro y recuperación de contraseña, debe exigir un token JWT válido; el token expira a las 8 horas.
- **RNF-SEG-05**: Tras 5 intentos fallidos de inicio de sesión en 15 minutos para un mismo correo, el sistema debe bloquear nuevos intentos durante 15 minutos.

### Entidades clave (Key Entities)

- **TokenRecuperacion**: Enlace de recuperación. Atributos: id_token, id_usuario, token_hash, expira_en, usado.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El 95 % de los inicios de sesión responde en menos de 2 segundos.
- **SC-002**: Un paciente crea su cuenta en menos de 2 minutos.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 002-gestion-usuarios.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/auth/login` | Iniciar sesión | HU-20 |
| POST | `/api/v1/auth/registro` | Crear mi cuenta como paciente | HU-21 |
| POST | `/api/v1/auth/logout` | Cerrar sesión | HU-22 |
| POST | `/api/v1/auth/recuperar` | Recuperar mi contraseña | HU-23 |
| POST | `/api/v1/auth/restablecer` | Registrar (restablecer) | HU-23 |

**Pantallas (frontend vanilla):**

- Inicio de sesión — HU-20
- Registro de paciente — HU-21
- Menú de usuario › Cerrar sesión — HU-22
- Recuperar contraseña; Restablecer contraseña — HU-23

**Modelo de datos (lógico):**

*TokenRecuperacion*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_token | INT | PK |
| id_usuario | INT | FK |
| token_hash | VARCHAR(255) |  |
| expira_en | DATETIME | creación + 1 hora |
| usado | BOOLEAN |  |

**Reglas de negocio:**

- **RN-06**: La contraseña tiene mínimo 8 caracteres con al menos una mayúscula; el enlace de recuperación vale 1 hora y un solo uso.

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-20 | RF-ACC-01, RF-ACC-02, RF-ACC-03 | HU02.2.1 |
| 2 | HU-21 | RF-ACC-04, RF-ACC-05, RF-ACC-06 | HU02.2.2, HU_07.1.16 |
| 3 | HU-22 | RF-ACC-07 | HU02.2.3 |
| 4 | HU-23 | RF-ACC-08, RF-ACC-09, RF-ACC-10 | HU02.2.4 |

