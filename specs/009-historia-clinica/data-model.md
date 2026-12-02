# Modelo de datos (Phase 1): Historia clínica

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md)

MySQL 8 · InnoDB · `utf8mb4`. Ninguna tabla clínica tiene DELETE desde la API (RN-18). Sin ON DELETE CASCADE hacia PACIENTE, ESPECIALISTA ni TRATAMIENTO.

## HISTORIA_CLINICA

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_historia | INT | PK | `idHistoria` |
| id_paciente | INT | FK → PACIENTE, **UNIQUE** (FR-001) | `idPaciente` (+ `paciente` por el puerto) |
| fecha_apertura | DATE | del servidor | `fechaApertura` |
| antecedentes_medicos / antecedentes_odontologicos | TEXT | obligatorios en la API (≤ 2000) | `anamnesis.*` |
| alergias / medicamentos / habitos | VARCHAR(300) | opcionales | `anamnesis.*` (+ `alertas`) |
| id_especialista_apertura | INT | FK → ESPECIALISTA | `especialistaApertura` |
| created_at / updated_at | DATETIME(3) | `updated_at` = versión de la anamnesis | |

## ANAMNESIS_REGISTRO (nueva, FR-003)

Copia inmutable de la anamnesis en cada apertura o actualización: `id_registro`, `id_historia` (FK), las 5 columnas de la anamnesis, `id_especialista` (FK) y `created_at`. En la API es `actualizacionesAnamnesis[]` (`fechaHora`, `especialista`, `anamnesis`).

## EVOLUCION

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_evolucion | INT | PK | `idEvolucion` |
| id_historia | INT | FK | `idHistoria` |
| id_cita | INT | NULL, FK → CITA **ON DELETE SET NULL** | `idCita` |
| id_especialista | INT | FK | `especialista` |
| fecha_hora | DATETIME(3) | DEFAULT del servidor | `fechaHora` |
| motivo_consulta | VARCHAR(300) | NOT NULL | `motivoConsulta` |
| diagnostico / procedimiento / observaciones | TEXT | obligatorios los dos primeros en la API (salvo aclaraciones) | |
| codigo_cie10 | VARCHAR(10) | opcional, formato `K02.1` (research R-07) | `codigoCie10` |
| es_aclaracion_de | INT | FK → EVOLUCION | `esAclaracionDe` (en la vista: `aclaraciones[]`) |

## ODONTOGRAMA_REGISTRO

| Columna | Tipo | Restricciones |
|---|---|---|
| id_registro | INT | PK |
| id_historia, id_especialista | INT | FK |
| pieza | TINYINT | CHECK 11–48 o 51–85 (la validez FDI exacta la verifica el servicio) |
| superficie | VARCHAR(20) | CHECK VESTIBULAR, LINGUAL, MESIAL, DISTAL, OCLUSAL, COMPLETA |
| hallazgo | VARCHAR(30) | CHECK SANO, CARIES, OBTURADO, AUSENTE, EXTRACCION_INDICADA, ENDODONCIA, CORONA, SELLANTE, FRACTURA |
| fecha | DATETIME(3) | del servidor |
| vigente | TINYINT(1) | 1 = estado actual; índice (`id_historia`, `pieza`, `superficie`, `vigente`) |

## ARCHIVO_CLINICO

`id_archivo`, `id_historia` (FK), `tipo` (CHECK PERIAPICAL, PANORAMICA, BITE_WING, FOTO, OTRO), `descripcion` VARCHAR(200), `nombre_original`, `mime` (CHECK jpeg, png, pdf), `tamano_bytes` (CHECK 1 – 10 485 760), `ruta_privada` (UNIQUE; relativa a `ARCHIVOS_CLINICOS_DIR`, nunca sale por la API), `fecha`, `id_subido_por` (FK USUARIO ON DELETE SET NULL). En la API: `url = /api/v1/archivos-clinicos/:id`.

## PLAN_TRATAMIENTO y PLAN_TRATAMIENTO_DETALLE

- **PLAN_TRATAMIENTO**: `id_plan`, `id_historia`, `id_especialista`, `fecha`, `estado` (CHECK PROPUESTO, ACEPTADO, EN_CURSO, TERMINADO) y `total` DECIMAL(12,2), calculado por el backend.
- **DETALLE**: `id_detalle`, `id_plan` (FK CASCADE: es detalle del plan), `id_tratamiento` (FK **sin ON DELETE**, RN-13), `pieza` (NULL o FDI), `precio` (CHECK ≥ 1000), `realizado`, `fecha_realizado` e `id_evolucion` (FK opcional).
- **En la API**: `detalles[]` y `avance { realizados, total, porcentaje }`.

## CONSENTIMIENTO

`id_consentimiento`, `id_historia` (FK), `id_tratamiento` (FK sin ON DELETE), `texto_version` VARCHAR(20), `aceptado_por` VARCHAR(100), `fecha_hora` (del servidor), `id_archivo` (FK ARCHIVO_CLINICO, opcional) e `id_registrado_por` (FK USUARIO).

## TRATAMIENTO (spec 007, columna aditiva)

`requiere_consentimiento` TINYINT(1) NOT NULL DEFAULT 0, con CHECK 0/1. En la semilla vale 1 para los tratamientos 4 (conducto) y 5 (diseño de sonrisa).

## Semilla

- **Historias**: 1 (Andrés, sin alergias) y 2 (Carolina: penicilina y látex), abiertas por Roberto, cada una con su registro de anamnesis.
- **Evoluciones**: La 1 corresponde a la cita 5 (valoración inicial, `K02.1`); la 2 es una aclaración de la 1.
- **Odontograma**: 6 registros. En la pieza 36, la caries quedó en el historial y la obturación es la vigente.
- **Sin planes ni consentimientos**: Ver research R-10.
