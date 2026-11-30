# Modelo de datos (Phase 1): Especialistas

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md) · **Integración**: [../008-citas/contracts/integracion-004-005-006.md](../008-citas/contracts/integracion-004-005-006.md)

MySQL 8 · InnoDB · `utf8mb4`.

## ESPECIALISTA (amplía la tabla mínima de la spec 008)

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_especialista | INT | PK, AUTO_INCREMENT (**contrato 008**) | `idEspecialista` |
| id_usuario | INT | NOT NULL, UNIQUE, FK → USUARIO sin ON DELETE (**contrato 008**) | `idUsuario` |
| tipo | VARCHAR(20) | NOT NULL DEFAULT 'ODONTOLOGO', CHECK IN ('ODONTOLOGO','ESPECIALISTA','HIGIENISTA','AUXILIAR') | `tipo` |
| especialidad | VARCHAR(60) | NULL (obligatoria en la API) | `especialidad` |
| registro_profesional | VARCHAR(20) | NULL (obligatorio en la API para ODONTOLOGO y ESPECIALISTA) | `registroProfesional` |
| fecha_nacimiento | DATE | NULL (en la API: obligatoria, ≥ 18 años) | `fechaNacimiento` |
| fecha_contrato | DATE | NULL (en la API: obligatoria, ≤ hoy + 30 días) | `fechaContrato` |
| color_agenda | CHAR(7) | NULL, CHECK `#RRGGBB` (por defecto en la API: `#0F766E`) | `colorAgenda` |
| estado | VARCHAR(20) | NOT NULL DEFAULT 'ACTIVO', CHECK IN ('ACTIVO','INACTIVO') (**contrato 008**) | `estado` |
| created_at / updated_at | DATETIME(3) | `updated_at` es la versión del bloqueo optimista (**contrato 008**) | `createdAt` / `updatedAt` |

- **Índices**: UNIQUE (`id_usuario`) y (`estado`, `tipo`) para el listado filtrado.
- **Datos personales**: Vienen de USUARIO (research R-01): `nombre`, `apellido`, `tipoDocumento`, `numeroDocumento`, `celular`, `correo`, `direccion`, `ciudad`. La unicidad de documento, correo y celular (RN-07) la garantizan los UNIQUE de USUARIO.

## Relaciones

```
USUARIO 1 ── 0..1 ESPECIALISTA 1 ── * HORARIO (005)
                               1 ── * NOVEDAD (005)
                               1 ── * CITA (008, sin ON DELETE: con citas no se borra)
```

## Estados

| Estado | Acciones (`acciones`) | Efecto |
|---|---|---|
| ACTIVO | ver, editar, cambiar_estado | Recibe citas; su usuario está activo |
| INACTIVO | ver, cambiar_estado, eliminar | No recibe citas (puerto `especialistas`); su usuario está inactivo y no inicia sesión |

## Semilla

Solo el especialista 1 (Roberto, usuario 3): ODONTOLOGO, Endodoncia, RP-05-123456, nacido el 1984-03-15, contratado el 2019-02-01, color `#0F766E`. No se agregan usuarios nuevos (research R-06).
