# Registro de cambios de la base de datos

Entregable C9. Cada cambio en `schema.sql` o `seed.sql` se documenta aquí **en la misma rama y PR** que lo introduce.

| Fecha | Rama / Spec | Tabla(s) | Cambio | Trazabilidad |
|---|---|---|---|---|
| 2026-11-27 | `main` | — | Estructura inicial de entregables: `schema.sql` y `seed.sql` vacíos. Base de partida: `SRS/dentalCareBd.sql`. | — |
| 2026-11-27 | `feature/001-roles-permisos` | — | `schema.sql` deja de fijar la base (`CREATE DATABASE`/`USE`) y se vuelve idempotente (`DROP TABLE IF EXISTS` de sus tablas). Desarrollo en `dentalcare_dev`, pruebas en `dentalcare_test`; la base v2 `dentalcare_bd` no se toca. | research R-08 |
| 2026-11-27 | `feature/001-roles-permisos` | ROL | Desde la v2: `nombre_rol` pasa de VARCHAR(50) a **VARCHAR(40)**, `descripcion` de VARCHAR(255) a **VARCHAR(120)**; nuevas columnas **`es_base`** TINYINT(1), **`created_at`** y **`updated_at`** DATETIME(3), esta última para el bloqueo optimista. | FR-001, FR-004, RN-01 |
| 2026-11-27 | `feature/001-roles-permisos` | PERMISO | Rediseño del catálogo: `nombre_permiso` → **`modulo`** + **`accion`** (ENUM) + **`nombre`** = `modulo.accion` (UNIQUE y CHECK); UNIQUE (`modulo`, `accion`); `created_at`/`updated_at`. Se reemplazan los 11 permisos v2 (CREAR_CITA, GESTIONAR_USUARIOS…) por **52**: 10 módulos × 5 acciones + `cobros.anular` + `tablero.ver`. | HU-08, FR-014, research R-01 |
| 2026-11-27 | `feature/001-roles-permisos` | ROL_PERMISO | Nueva columna `created_at`. Semilla: asignación de transición de los permisos v2 al nuevo catálogo (research R-02). ADMINISTRADOR con los 52, incluidos los `roles.*` protegidos por RN-04; AUXILIAR (`citas.ver`, `pacientes.ver`) como rol de demostración no base. | RN-02, RN-04 |
| 2026-11-27 | `feature/001-roles-permisos` | USUARIO | Entra a `schema.sql` **sin cambios** respecto a la v2 (la usan `autenticar` y RN-03). Semilla: 5 usuarios v2 (ids 1, 2, 3, 16, 17), al menos uno por rol, con su hash bcrypt. CRUD y columnas nuevas: spec 002. | RN-03, RNF-SEG-04 |

## Formato de cada entrada

- **Fecha:** `AAAA-MM-DD`.
- **Rama / Spec:** p. ej. `feature/001-roles-permisos`.
- **Cambio:** qué se creó, modificó o eliminó y por qué.
- **Trazabilidad:** IDs `HU-`, `RF-`, `RN-` o `FR-` que lo justifican.
