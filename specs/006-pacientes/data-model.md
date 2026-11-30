# Modelo de datos: Pacientes

MySQL 8 (InnoDB, `utf8mb4`). **Regla de inmutabilidad**: USUARIO (002) y PACIENTE (003) **no se alteran**. La 006 agrega dos tablas satélite uno a uno con PACIENTE, en una sección nueva al final de `schema.sql`. Los enumerados van en MAYÚSCULAS con `CHECK`.

## Diagrama

```
USUARIO (002, sin cambios) 1──1 PACIENTE (003, sin cambios) 1──0..1 PACIENTE_FICHA      (006, nueva)
  identidad y contacto                estado, autorización        1──0..1 PACIENTE_ACUDIENTE  (006, nueva)
                                                                  1──*    CITA (008) · COBRO (010)
```

## Dónde queda cada atributo del modelo lógico de la spec

| Atributo (spec) | Tabla.columna | Nota |
|---|---|---|
| id_paciente, id_usuario, autoriza_datos_sensibles, estado | PACIENTE (003) | Sin cambios; `id_usuario` sigue siendo obligatorio |
| nombre, apellido, tipo_documento, numero_documento, correo, celular, direccion, ciudad | USUARIO (002) | Sin cambios; restricciones heredadas (research R-03) |
| fecha_nacimiento, sexo, eps, contacto_emergencia, telefono_emergencia | **PACIENTE_FICHA** | Nueva |
| acudiente | **PACIENTE_ACUDIENTE** | Nueva; nombre y documento separados («el acudiente y su documento son obligatorios») |

## PACIENTE_FICHA

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_paciente` | INT | PK, FK → PACIENTE ON UPDATE CASCADE **ON DELETE CASCADE** |
| `fecha_nacimiento` | DATE | NOT NULL |
| `sexo` | VARCHAR(5) | NULL, CHECK IN ('F','M','OTRO') |
| `eps` | VARCHAR(60) | NOT NULL |
| `contacto_emergencia` | VARCHAR(80) | NOT NULL |
| `telefono_emergencia` | VARCHAR(13) | NOT NULL, CHECK `^[0-9]{7,13}$` |
| `created_at`, `updated_at` | DATETIME(3) | |

Si no existe la fila, `fichaCompleta = false` (pacientes registrados en línea, research R-07).

## PACIENTE_ACUDIENTE

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_paciente` | INT | PK, FK → PACIENTE ON UPDATE CASCADE **ON DELETE CASCADE** |
| `nombre` | VARCHAR(80) | NOT NULL |
| `tipo_documento` | VARCHAR(3) | NOT NULL, CHECK IN ('CC','CE','PAS') |
| `numero_documento` | VARCHAR(13) | NOT NULL |
| `parentesco` | VARCHAR(30) | NOT NULL (la API lo exige para menores, research R-06) |
| `celular` | VARCHAR(13) | NULL, CHECK `^[0-9]{10,13}$` |
| `created_at`, `updated_at` | DATETIME(3) | |

El CASCADE solo actúa sobre las tablas satélite. PACIENTE sigue sin poder borrarse si tiene citas o cobros, por las FK de la 008 y la 010, que no tienen ON DELETE.

## Reglas en la base y en el servicio

| Regla | Base de datos | Servicio |
|---|---|---|
| RN-10: documento y correo únicos | UNIQUE de USUARIO (sin cambios) | `usuarioService.verificarDuplicados` (002, se llama) → 409 `DUPLICADO` |
| RN-10: un inactivo no recibe citas ni cobros | — | Ya lo hacen la 008 y la 010 por el puerto (`PACIENTE_INACTIVO`) |
| RN-11: no eliminar con registros | FK sin ON DELETE de CITA y COBRO | Verificadores `usosPaciente` → 409 `PACIENTE_CON_REGISTROS` |
| Ley 1581 | CHECK de PACIENTE (003) | 422 si `autorizaDatosSensibles` no es `true` |
| Acudiente de menores | NOT NULL en PACIENTE_ACUDIENTE | 422 `details['acudiente.*']` si es menor y falta |

## Semilla

**No se modifica `seed.sql`**. Las pruebas y la colección de Postman crean sus propios pacientes con `POST /pacientes`, y usan los pacientes 1 y 2 de la semilla (que tienen citas y cobros) para los casos de RN-11 y HU-47 esc. 2. Los permisos `pacientes.*` ya están sembrados desde la 001.
