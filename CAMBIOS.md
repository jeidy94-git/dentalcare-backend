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
| 2026-11-28 | `feature/008-citas` | ESPECIALISTA | **Nueva, mínima** (`id_especialista`, `id_usuario` UNIQUE, `estado`, timestamps). **Propiedad de la spec 004**, que la ampliará conservando estas columnas. Semilla: Roberto Martínez (usuario 3). | research R-01, contrato de integración |
| 2026-11-28 | `feature/008-citas` | HORARIO, NOVEDAD | **Nuevas, mínimas**, con los nombres de la spec 005 (antes HORARIO y NOVEDAD_OPERATIVA en la v2). **Propiedad de la spec 005**. Estados en MAYÚSCULAS. Semilla: 10 franjas (lunes a viernes) y 1 novedad VIGENTE el 2026-12-04. | research R-01 |
| 2026-11-28 | `feature/008-citas` | CITA | **Rediseño** frente a la v2: `fecha_hora` → **`fecha` + `hora_inicio` + `hora_fin`**; `id_servicio` → tratamientos N:M en CITA_TRATAMIENTO; `motivo` → `descripcion` VARCHAR(120); `estado_cita` (PENDIENTE_CONFIRMACION/PROGRAMADA/COMPLETADA/CANCELADA) → **`estado`** (PENDIENTE/REALIZADA/CANCELADA) + `motivo_cancelacion` (CHECK: obligatorio si CANCELADA); nuevas `origen` (RECEPCION/PACIENTE) y `recordatorio_intentos` (≤ 3); se retira `mensaje_alerta` (las alertas vienen del puerto `alertas`). Semilla: 6 citas (4 pendientes, 1 realizada, 1 cancelada). | RN-14..16, FR-001, FR-024/025 |
| 2026-11-28 | `feature/008-citas` | CITA_TRATAMIENTO | **Nueva**: PK (`id_cita`, `id_tratamiento`) y `precio` DECIMAL(12,2), el vigente al agregarlo; CASCADE desde CITA y sin ON DELETE hacia TRATAMIENTO (RN-13). | RN-14, FR-015 |
| 2026-11-28 | `feature/008-citas` | ROL_PERMISO (semilla) | RECEPCIONISTA recibe `citas.editar` (HU-60, HU-63). Pacientes y especialistas conservan sus permisos de transición, limitados por el alcance por identidad (RNF-PRI-03). | research R-03 |
| 2026-11-28 | `feature/010-cobros` | COBRO | **Nueva** (reemplaza VENTA de la v2): varios tratamientos por cobro (antes un `id_servicio`), **`numero`** consecutivo `CB-000001` UNIQUE, `id_cita` opcional con **`id_cita_vigente`** (columna generada UNIQUE: una cita se cobra una sola vez entre cobros no anulados), `subtotal`/`descuento`/`total` con CHECK, `forma_pago` (CONTADO/PLAN_PAGO; antes `modalidad_pago` CONTADO/CREDITO), `estado` (PAGADO/PENDIENTE/ANULADO; antes calculado por la BD) y columnas de **anulación y devolución**. Se retiran `monto_pagado` y `saldo_pendiente` (se calculan de PAGO y PLAN_PAGO). | RN-20, RN-22, FR-001, FR-012, FR-013 |
| 2026-11-28 | `feature/010-cobros` | COBRO_DETALLE | **Nueva**: tratamiento, `cantidad` (1–20), `precio_unitario` (≥ 1000) y `subtotal` con CHECK; UNIQUE (`id_cobro`, `id_tratamiento`); sin ON DELETE hacia TRATAMIENTO (RN-13). | FR-001, FR-008 |
| 2026-11-28 | `feature/010-cobros` | PAGO, PAGO_CUOTA | **Nuevas** (reemplazan PAGO_VENTA): `concepto` (CONTADO/CUOTA_INICIAL/ABONO), `metodo` con CHECK en lugar de la tabla **METODO_PAGO, que se retira**, `referencia` obligatoria si no es EFECTIVO. PAGO_CUOTA guarda la distribución de cada abono entre cuotas (antes `numero_cuota_actual`). | FR-003, FR-020, RN-21 |
| 2026-11-28 | `feature/010-cobros` | PLAN_PAGO, CUOTA | **Nuevas** (la v2 solo tenía `numero_cuotas` en VENTA): cuota inicial, número de cuotas, periodicidad, fecha de la primera cuota, saldo y estado (VIGENTE/PAGADO/EN_MORA/ANULADO); cuotas con vencimiento, valor pagado y estado (PENDIENTE/PAGADA/VENCIDA), índice (`estado`, `fecha_vencimiento`). | FR-017..FR-024, SC-003 |
| 2026-11-28 | `feature/010-cobros` | CONSECUTIVO | **Nueva**: contador del número de cobro, sin huecos aunque se revierta una transacción. | FR-001, research R-03 |
| 2026-11-28 | `feature/010-cobros` | COBRO… (semilla) | 5 cobros (2 de contado, uno con dos métodos; 2 a plazos, uno EN_MORA; 1 anulado), 2 planes, 7 cuotas, 7 pagos; solo se cobra la cita 5 y no se usan los tratamientos 2 ni 6 (pruebas de las specs 007 y 008). | Constitución VI |
| 2026-11-29 | `feature/006-pacientes` | PACIENTE_FICHA | **Nueva**, satélite 1:1 de PACIENTE (PK = FK, ON DELETE CASCADE): `fecha_nacimiento`, `sexo` (F/M/OTRO, opcional), `eps`, `contacto_emergencia`, `telefono_emergencia` (CHECK 7–13 dígitos). Sin fila = ficha incompleta (pacientes registrados en línea por la 003). **PACIENTE y USUARIO no se alteran** (regla de inmutabilidad). | HU-42, FR-001, research R-02, R-07 |
| 2026-11-29 | `feature/006-pacientes` | PACIENTE_ACUDIENTE | **Nueva**, satélite 1:1 de PACIENTE (ON DELETE CASCADE): `nombre`, `tipo_documento` (CC/CE/PAS), `numero_documento`, `parentesco`, `celular` (opcional). Obligatoria para menores de 18 años. | HU-42 esc. 3, FR-002, research R-06 |
| 2026-11-29 | `feature/006-pacientes` | — (limpieza) | Dos `DROP TABLE IF EXISTS` nuevos al inicio de `schema.sql` (PACIENTE_ACUDIENTE y PACIENTE_FICHA) para que el script siga siendo idempotente. `seed.sql` **no cambia**: las pruebas y Postman crean sus propios pacientes. | research R-08 de la 001 |

## Formato de cada entrada

- **Fecha:** `AAAA-MM-DD`.
- **Rama / Spec:** p. ej. `feature/001-roles-permisos`.
- **Cambio:** qué se creó, modificó o eliminó y por qué.
- **Trazabilidad:** IDs `HU-`, `RF-`, `RN-` o `FR-` que lo justifican.

## Spec 006 · Desviaciones heredadas de USUARIO y ajuste sugerido para la spec 002

Por la **regla de inmutabilidad** (ningún archivo de las specs 001, 002, 003, 007, 008 y 010 se modifica), la identidad del paciente sigue en USUARIO, con las restricciones de la spec 002. La 006 responde con errores de validación claros y **no inventa** correos ni celulares de relleno (aprobado por el PO el 2026-11-29). Detalle en `specs/006-pacientes/research.md` (R-03).

| Spec 006 pide | USUARIO hoy (spec 002) | Respuesta de la 006 |
|---|---|---|
| `correo` único **si existe** (opcional) | `correo` VARCHAR(40) **NOT NULL** UNIQUE | 422 `details.correo = 'Obligatorio'` · 409 `DUPLICADO` |
| `celular` sin unicidad (hermanos y acudientes lo comparten) | `celular` VARCHAR(12) **UNIQUE**, CHECK 10–12 dígitos | 409 `DUPLICADO` `details.celular` · 422 si no tiene 10–12 dígitos |
| `tipo_documento` con **RC** (registro civil) | ENUM('CC','CE','TI','PAS') | 422 «El registro civil (RC) aún no está soportado…» |
| `nombre` hasta 30 caracteres | `nombre` VARCHAR(20) | 422 «Máximo 20 caracteres» |

**Ajuste sugerido para la dueña de la spec 002** (cambio coordinado; la 006 **no necesita cambios de código** porque reutiliza `usuarioService.validarDatosPersonales` y `verificarDuplicados`):

1. `USUARIO.nombre` → VARCHAR(30) y `.texto('nombre', …, { max: 30 })` en `validarDatosPersonales`.
2. Agregar `'RC'` a `TIPOS_DOCUMENTO` y al ENUM de `USUARIO.tipo_documento`.
3. Permitir celular compartido: quitar `uq_usuario_celular`, o limitarlo a los roles distintos de PACIENTE, y ajustar `verificarDuplicados`.
4. Permitir pacientes sin correo propio: `correo` NULL con UNIQUE (MySQL admite varios NULL). Esto también requiere revisar el inicio de sesión (003), que usa el correo como usuario.

Los puntos 1 y 2 son de bajo riesgo. Los puntos 3 y 4 afectan el inicio de sesión y la recuperación de contraseña (003), por lo que conviene acordarlos con el PO.
