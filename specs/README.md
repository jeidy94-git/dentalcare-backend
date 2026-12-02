# Specs de spec-kit — Sistema de Gestión del Consultorio Odontológico

Una spec por módulo, generadas desde `SRS-Centro_Odontologico-v2.0.md` y `historias-usuario-Centro_Odontologico.md` (2026-11-21). Cada carpeta corresponde a una rama de spec-kit (`NNN-modulo`).

## Cómo usarlas con GitHub spec-kit

1. Inicialice spec-kit en el repositorio del proyecto: `specify init . --ai <agente>` (o `uvx --from git+https://github.com/github/spec-kit.git specify init .`).
2. La constitución ya está en `.specify/memory/constitution.md`.
3. Las specs ya están en `specs/`. Para cada módulo cree la rama desde `develop` con el nombre `feature/<carpeta>`: `git checkout develop && git checkout -b feature/001-...`.
4. En la rama del módulo: `/speckit.clarify` (si hay `[NEEDS CLARIFICATION]`) → `/speckit.plan` → `/speckit.tasks` → `/speckit.analyze` → `/speckit.implement`.
5. No use `/speckit.specify` para reescribir estas specs: si algo cambia, edítelas a mano y registre el cambio en el SRS (los IDs `RF-` son la trazabilidad).

## Índice y orden sugerido

El orden sigue las dependencias: primero seguridad y datos maestros, luego operación, al final reportes. Dentro de cada spec, las historias P1 forman el MVP del módulo.

| Spec | Módulo | Prioridad | Historias | P1 / P2 / P3 | Puntos | Depende de |
|---|---|---|---|---|---|---|
| [`001-roles-permisos`](001-roles-permisos/spec.md) | Roles y permisos | Alta | 10 | 4 / 6 / 0 | 21 | — |
| [`002-gestion-usuarios`](002-gestion-usuarios/spec.md) | Gestión de usuarios | Alta | 9 | 3 / 4 / 2 | 19 | 001-roles-permisos |
| [`003-gestion-acceso`](003-gestion-acceso/spec.md) | Gestión de acceso | Alta | 4 | 4 / 0 / 0 | 10 | 002-gestion-usuarios |
| [`004-especialistas`](004-especialistas/spec.md) | Especialistas | Alta | 8 | 4 / 2 / 2 | 14 | 002-gestion-usuarios |
| [`005-horarios-novedades`](005-horarios-novedades/spec.md) | Horarios, novedades y asistencia | Alta | 10 | 2 / 5 / 3 | 20 | 004-especialistas |
| [`006-pacientes`](006-pacientes/spec.md) | Pacientes | Alta | 8 | 3 / 4 / 1 | 17 | 002-gestion-usuarios |
| [`007-tratamientos`](007-tratamientos/spec.md) | Tratamientos | Alta | 6 | 3 / 2 / 1 | 9 | 001-roles-permisos |
| [`008-citas`](008-citas/spec.md) | Citas | Alta | 15 | 9 / 5 / 1 | 35 | 005-horarios-novedades, 006-pacientes, 007-tratamientos |
| [`009-historia-clinica`](009-historia-clinica/spec.md) | Historia clínica | Alta | 7 | 5 / 2 / 0 | 30 | 006-pacientes, 008-citas |
| [`010-cobros-pagos`](010-cobros-pagos/spec.md) | Cobros y planes de pago | Alta | 11 | 6 / 5 / 0 | 32 | 007-tratamientos, 008-citas |
| [`011-insumos`](011-insumos/spec.md) | Insumos | Baja | 2 | 0 / 0 / 2 | 6 | 007-tratamientos |
| [`012-tablero-indicadores`](012-tablero-indicadores/spec.md) | Tablero de indicadores | Media | 6 | 0 / 4 / 2 | 14 | 008-citas, 010-cobros-pagos |
| [`013-api-festivos-nager`](013-api-festivos-nager/spec.md) | Integración con la API externa de festivos (Nager.Date) | Alta | 4 | 3 / 1 / 0 | — | 008-citas |

