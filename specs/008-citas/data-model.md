# Modelo de datos (Phase 1): Citas

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md) · **Integración**: [contracts/integracion-004-005-006.md](contracts/integracion-004-005-006.md)

MySQL 8 · InnoDB · `utf8mb4`.

## Tablas propias de la spec 008

### CITA

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_cita | INT | PK, AUTO_INCREMENT | `idCita` |
| id_paciente | INT | NOT NULL, FK → PACIENTE (sin ON DELETE) | `idPaciente` (+ `paciente`) |
| id_especialista | INT | NOT NULL, FK → ESPECIALISTA (sin ON DELETE) | `idEspecialista` (+ `especialista`) |
| fecha | DATE | NOT NULL | `fecha` (YYYY-MM-DD) |
| hora_inicio | TIME | NOT NULL | `horaInicio` (HH:MM) |
| hora_fin | TIME | NOT NULL, CHECK `hora_fin > hora_inicio` | `horaFin` |
| descripcion | VARCHAR(120) | NULL | `descripcion` |
| estado | VARCHAR(20) | NOT NULL DEFAULT 'PENDIENTE', CHECK IN ('PENDIENTE','REALIZADA','CANCELADA') | `estado` |
| motivo_cancelacion | VARCHAR(200) | NULL; obligatorio si CANCELADA (CHECK) | `motivoCancelacion` |
| origen | VARCHAR(20) | NOT NULL DEFAULT 'RECEPCION', CHECK IN ('RECEPCION','PACIENTE') | `origen` |
| recordatorio_enviado | TINYINT(1) | NOT NULL DEFAULT 0 | parte de `recordatorio` |
| recordatorio_intentos | TINYINT UNSIGNED | NOT NULL DEFAULT 0, CHECK ≤ 3 | parte de `recordatorio` (`FALLIDO` si es 3 sin envío) |
| created_at / updated_at | DATETIME(3) | como el resto; `updated_at` para el bloqueo optimista | `createdAt` / `updatedAt` |

- **Índices**: `(id_especialista, fecha, hora_inicio)`, `(id_paciente, fecha)` y `(estado, fecha)`.
- **Cruces**: El no-cruce (RN-14) se garantiza en el servicio, dentro de una transacción con bloqueo de filas (research R-06). MySQL no tiene restricciones de exclusión por rango.

### CITA_TRATAMIENTO

| Columna | Tipo | Restricciones |
|---|---|---|
| id_cita | INT | PK(1), FK → CITA **ON DELETE CASCADE** |
| id_tratamiento | INT | PK(2), FK → TRATAMIENTO (sin ON DELETE: respalda RN-13), INDEX |
| precio | DECIMAL(12,2) | NOT NULL, CHECK ≥ 1000 (precio vigente al agregarlo, FR-015) |

La PK compuesta impide repetir un tratamiento en la misma cita (RN-14).

## Tablas mínimas de otras specs (creadas por la 008)

Llevan exactamente los nombres de las specs dueñas. Ellas las amplían al fusionar.

| Tabla | Columnas | Dueña |
|---|---|---|
| ESPECIALISTA | `id_especialista` PK · `id_usuario` INT NOT NULL UNIQUE FK → USUARIO · `estado` ACTIVO/INACTIVO · `created_at`, `updated_at` | 004 |
| HORARIO | `id_horario` PK · `id_especialista` FK · `dia_semana` TINYINT 1–7 (1 = lunes) · `hora_inicio`, `hora_fin` TIME (CHECK fin > inicio) · `consultorio` VARCHAR(20) NULL · `estado` ACTIVO/INACTIVO · timestamps | 005 |
| NOVEDAD | `id_novedad` PK · `id_especialista` FK · `fecha` DATE · `hora_entrada`, `hora_salida` TIME · `motivo` TEXT NOT NULL · `estado` PENDIENTE/VIGENTE/CANCELADA/TERMINADA · timestamps | 005 |

Las validaciones de negocio de esas tablas (RN-07, RN-08 y RN-09) son de sus specs. La 008 solo las lee.

## Semilla (pendientes en el futuro; realizada y cancelada en el pasado, respecto al 2026-11-28)

| Tabla | Datos |
|---|---|
| ESPECIALISTA | 1 = usuario 3 (Roberto Martínez, ACTIVO). Solo él: las pruebas de la spec 002 eliminan a Sofía (usuario 4) y una FK lo impediría. El caso «especialista inactivo» se prueba con datos creados en la prueba |
| HORARIO | Roberto: lunes a viernes de 08:00 a 12:00 y de 14:00 a 18:00 (10 franjas) |
| NOVEDAD | Roberto, 2026-12-04 (viernes): VIGENTE de 08:00 a 11:00, «Capacitación en la tarde» |
| CITA | 6 citas para mostrar la agenda: 4 PENDIENTES (diciembre de 2026, evitando el festivo del 8 de diciembre; pacientes 1 y 2), 1 REALIZADA y 1 CANCELADA con motivo (noviembre de 2026). Ninguna usa el tratamiento 6, que la spec 007 elimina en sus pruebas |
| CITA_TRATAMIENTO | Al menos 1 tratamiento por cita, con su precio |
| ROL_PERMISO | RECEPCIONISTA recibe `citas.editar` |

**Advertencia**: El usuario 3 (Roberto) debe conservarse como especialista 1 en la semilla de la 004. Si su semilla usa otros, se ajusta el puerto o la semilla de la 008, según el contrato de integración.
