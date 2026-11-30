# Modelo de datos (Phase 1): Horarios, novedades y asistencia

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md)

MySQL 8 · InnoDB · `utf8mb4`.

## HORARIO (creada por la 008, sin cambios de columnas)

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_horario | INT | PK | `idHorario` |
| id_especialista | INT | FK → ESPECIALISTA sin ON DELETE | `idEspecialista` (+ `especialista`) |
| dia_semana | TINYINT | CHECK 1 (lunes) – 7 | `diaSemana` |
| hora_inicio / hora_fin | TIME | CHECK fin > inicio; en la API, 06:00 – 21:00 | `horaInicio` / `horaFin` |
| consultorio | VARCHAR(20) | NULL | `consultorio` |
| estado | VARCHAR(20) | ACTIVO / INACTIVO | `estado` (+ `acciones`) |
| created_at / updated_at | DATETIME(3) | `updated_at` = versión | `createdAt` / `updatedAt` |

- **No superposición (RN-08)**: La garantiza el servicio en una transacción con `FOR UPDATE` sobre ESPECIALISTA; MySQL no tiene restricciones de exclusión por rango. Las franjas que solo se tocan (08–12 y 12–14) sí conviven.

## NOVEDAD (creada por la 008, sin cambios de columnas)

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_novedad | INT | PK | `idNovedad` |
| id_especialista | INT | FK → ESPECIALISTA | `idEspecialista` (+ `especialista`) |
| fecha | DATE | en la API: no pasada | `fecha` |
| hora_entrada / hora_salida | TIME | CHECK salida > entrada; en la API, ≥ 3 h (RN-09) | `horaEntrada` / `horaSalida` |
| motivo | TEXT | obligatorio (5–500 en la API) | `motivo` |
| estado | VARCHAR(20) | PENDIENTE / VIGENTE / CANCELADA / TERMINADA | `estado` (+ `acciones`) |

- **Activa** = PENDIENTE o VIGENTE: reemplaza el horario de su fecha. Máximo una activa por especialista y fecha (research R-02, R-03).

## ASISTENCIA (nueva)

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_asistencia | INT | PK | `idAsistencia` |
| id_especialista | INT | FK → ESPECIALISTA sin ON DELETE | `idEspecialista` (+ `especialista`) |
| fecha | DATE | UNIQUE (`id_especialista`, `fecha`) | `fecha` |
| hora_llegada | TIME | NOT NULL, hora del servidor | `horaLlegada` |
| hora_salida | TIME | NULL, CHECK ≥ llegada | `horaSalida` |
| minutos_retraso | SMALLINT UNSIGNED | 0 si llegó a tiempo; minutos tarde si fueron ≥ 15 | `minutosRetraso` (+ `retraso`) |
| observacion | VARCHAR(200) | NULL | `observacion` |
| id_registrado_por | INT | FK → USUARIO ON DELETE SET NULL | `idRegistradoPor` |
| created_at / updated_at | DATETIME(3) | | |

- **Calculados**: `retraso` (bool) y `minutosTrabajados` (salida − llegada, o null).
- **`minutos_retraso`**: No está en el modelo lógico de la spec. Se guarda para el resumen de retrasos sin recalcular el horario histórico.

## Semilla

- **Recepcionista**: Recibe `horarios.editar` y `horarios.cambiar_estado`.
- **Novedades pasadas**: Se agregan 4 (TERMINADA o CANCELADA, en octubre y noviembre de 2026), que no cambian la agenda. Con la VIGENTE de la 008 suman 5.
- **Asistencias de Roberto**: 5 registros (20, 23, 24, 25 y 26 de noviembre de 2026). El 24 llegó 20 minutos tarde y el 27 no hay registro (inasistencia de demostración).
