# Registro de cambios de la base de datos

Entregable C9. Cada cambio en `schema.sql` o `seed.sql` se documenta aquí **en la misma rama y PR** que lo introduce.

| Fecha | Rama / Spec | Tabla(s) | Cambio | Trazabilidad |
|---|---|---|---|---|
| 2026-11-27 | `main` | — | Estructura inicial de entregables: `schema.sql` y `seed.sql` vacíos. Base de partida: `SRS/dentalCareBd.sql`. | — |
| 2026-11-27 | `feature/001-roles-permisos` | — | `schema.sql` deja de fijar la base (`CREATE DATABASE`/`USE`) y se vuelve idempotente (`DROP TABLE IF EXISTS` de sus tablas). Desarrollo en `dentalcare_dev`, pruebas en `dentalcare_test`; la base v2 `dentalcare_bd` no se toca. | research R-08 |
| 2026-11-27 | `feature/001-roles-permisos` | ROL | Desde la v2: `nombre_rol` pasa de VARCHAR(50) a **VARCHAR(40)**, `descripcion` de VARCHAR(255) a **VARCHAR(120)**; nuevas columnas **`es_base`** TINYINT(1), **`created_at`** y **`updated_at`** DATETIME(3), esta última para el bloqueo optimista. | FR-001, FR-004, RN-01 |
| 2026-11-27 | `feature/001-roles-permisos` | PERMISO | Rediseño del catálogo: `nombre_permiso` → **`modulo`** + **`accion`** (ENUM) + **`nombre`** = `modulo.accion` (UNIQUE y CHECK); UNIQUE (`modulo`, `accion`); `created_at`/`updated_at`. Se reemplazan los 11 permisos v2 (CREAR_CITA, GESTIONAR_USUARIOS…) por **52**: 10 módulos × 5 acciones + `cobros.anular` + `tablero.ver`. | HU-08, FR-014, research R-01 |
| 2026-11-27 | `feature/001-roles-permisos` | ROL_PERMISO | Nueva columna `created_at`. Semilla: asignación de transición de los permisos v2 al nuevo catálogo (research R-02). ADMINISTRADOR con los 52, incluidos los `roles.*` protegidos por RN-25; AUXILIAR (`citas.ver`, `pacientes.ver`) como rol de demostración no base. | RN-02, RN-25 |
| 2026-11-27 | `feature/001-roles-permisos` | USUARIO | Entra a `schema.sql` **sin cambios** respecto a la v2 (la usan `autenticar` y RN-03). Semilla: 5 usuarios v2 (ids 1, 2, 3, 16, 17), al menos uno por rol, con su hash bcrypt. CRUD y columnas nuevas: spec 002. | RN-03, RNF-SEG-04 |
| 2026-11-28 | `feature/002-gestion-usuarios` | USUARIO | Rediseño según la spec 002: **datos personales** `nombre` VARCHAR(20), `apellido` VARCHAR(40), `tipo_documento` ENUM('CC','CE','TI','PAS'), `numero_documento` VARCHAR(13), `celular` VARCHAR(12) (CHECK 10–12 dígitos), `direccion` VARCHAR(50), `ciudad` VARCHAR(40). Renombres: `email` → **`correo`** VARCHAR(40), `password_hash` → **`contrasena_hash`**, `fecha_creacion` → **`created_at`** DATETIME(3); nueva **`updated_at`** DATETIME(3) (bloqueo optimista). UNIQUE en correo, documento y celular. | RN-04, FR-001, FR-007, research R-01 |
| 2026-11-28 | `feature/002-gestion-usuarios` | PERSONAL | **Se retira** (existía en la v2): sus datos pasan a USUARIO. PACIENTE y ESPECIALISTA (specs 006 y 004) guardarán solo sus datos propios. | Aclaración del PO (spec 002) |
| 2026-11-28 | `feature/002-gestion-usuarios` | USUARIO (semilla) | 6 usuarios con datos personales de PERSONAL/PACIENTE v2 (ids 1, 2, 3, 4, 16, 17); `dra.sofia` (4) queda INACTIVA para la demo de HU-17. | Constitución VI |
| 2026-11-28 | `feature/002-gestion-usuarios` | ROL_PERMISO (semilla) | RECEPCIONISTA recibe `usuarios.ver`, `usuarios.editar` y `usuarios.cambiar_estado` (confirma la asignación de transición R-02 de la spec 001 para el módulo usuarios). | HU-12..HU-16, research R-02 |
| 2026-11-28 | `feature/002-gestion-usuarios` | — (API 001) | `GET /roles/:id` devuelve `usuarios[]` con `{ idUsuario, nombre, apellido, correo, estado }` en lugar de `{ idUsuario, email, estado }`. | research R-01 |
| 2026-11-28 | `feature/003-gestion-acceso` | USUARIO | Nueva columna **`version_sesion`** INT UNSIGNED DEFAULT 0: viaja en el JWT (`ver`) y sube al cerrar sesión o restablecer la contraseña, lo que invalida los tokens anteriores. | FR-007, research R-01 |
| 2026-11-28 | `feature/003-gestion-acceso` | PACIENTE | **Nueva (mínima)**: `id_usuario` (UNIQUE, FK sin ON DELETE), `autoriza_datos_sensibles` (CHECK = 1, Ley 1581), `fecha_autorizacion`, `estado`, `created_at`/`updated_at`. La spec 006 la amplía. Semilla: fichas de los usuarios 16 y 17. | FR-004, FR-006, research R-04 |
| 2026-11-28 | `feature/003-gestion-acceso` | TOKEN_RECUPERACION | **Nueva** (equivale a PASSWORD_RESET de la v2, renombrada como la entidad de la spec): `token_hash` CHAR(64) UNIQUE (SHA-256; el token en claro no se guarda), `expira_en` (+1 h), `usado_en` (uso único). | RN-06, FR-008, research R-05 |
| 2026-11-28 | `feature/003-gestion-acceso` | LOG_AUDITORIA | **Nueva** (rediseño de la v2): `correo` intentado, `accion`, `entidad`/`id_entidad`, `detalle`, `ip`, `created_at` DATETIME(3); índice (`correo`, `accion`, `created_at`) para el bloqueo de intentos; FK a USUARIO con ON DELETE SET NULL. Solo se inserta. | FR-003, RNF-SEG-05, research R-02/R-03 |
| 2026-11-28 | `feature/003-gestion-acceso` | USUARIO (semilla) | Se regeneran los hashes de los usuarios 2, 3, 4, 16 y 17 con contraseñas de demo documentadas (`Recepcion2026*`, `Especialista2026*`, `Paciente2026*`); las de la v1 no estaban documentadas. El administrador conserva `Admin2026*`. | research R-10 |
| 2026-11-28 | `feature/007-tratamientos` | TRATAMIENTO | **Nueva** (reemplaza SERVICIO de la v2, decisión del PO): `nombre_servicio` → **`nombre`** VARCHAR(40) UNIQUE; `descripcion` TEXT → **VARCHAR(120)**; `precio_base` → **`precio`** DECIMAL(12,2) con CHECK **≥ 1000** (antes ≥ 0); nueva **`duracion_min`** SMALLINT (15–240, por defecto 30); `created_at`/`updated_at` DATETIME(3). **Se descarta `codigo_servicio`** (no está en la spec). | RN-12, FR-001, research R-01 |
| 2026-11-28 | `feature/007-tratamientos` | TRATAMIENTO (semilla) | Los 5 servicios de la v2 (nombres normalizados y duraciones de demostración) + «Blanqueamiento en consultorio» INACTIVO para la demo de HU-52/HU-54. | Constitución VI |
| 2026-11-28 | `feature/007-tratamientos` | ROL_PERMISO (semilla) | RECEPCIONISTA recibe `tratamientos.ver` (HU-54 y HU-55 la nombran como actor). | research R-05 |

## Formato de cada entrada

- **Fecha:** `AAAA-MM-DD`.
- **Rama / Spec:** p. ej. `feature/001-roles-permisos`.
- **Cambio:** qué se creó, modificó o eliminó y por qué.
- **Trazabilidad:** IDs `HU-`, `RF-`, `RN-` o `FR-` que lo justifican.
