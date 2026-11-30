# Plan de implementación: Horarios, novedades y asistencia

**Rama**: `feature/005-horarios-novedades` (sale de `feature/004-especialistas`; research R-01) | **Fecha**: 2026-11-29 | **Spec**: [spec.md](spec.md)

## Resumen

Base de la agenda (HU-32 a HU-41):
- Franjas semanales sin superposición (RN-08).
- Edición e inactivación protegidas por las citas futuras.
- Novedades puntuales que reemplazan el horario de su fecha, con jornada mínima de 3 horas y estados que solo avanzan (RN-09).
- Registro de llegada y salida con la hora del servidor, retrasos y resumen de asistencia.

**Integración**: Reemplaza el puerto `agenda` de la 008 y confirma su supuesto sobre NOVEDAD con un ajuste: la novedad PENDIENTE también aplica (research R-02). Registra el verificador `asistencias` de la 004.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | **Ninguna nueva** |
| **Almacenamiento** | MySQL 8. HORARIO y NOVEDAD (de la 008, sin cambios de columnas) y ASISTENCIA (nueva) |
| **Pruebas** | Jest unitarias (modelos y puertos simulados, reloj inyectado) + integración contra `dentalcare_test` (fechas relativas sin festivos) + carpeta «005 - Horarios y novedades» en Postman |
| **Alcance** | 16 endpoints, 1 tabla nueva, 1 puerto, 3 servicios |

## Constitution Check

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | HU-32..HU-41 implementadas. Las interpretaciones (novedad PENDIENTE aplica, transiciones de VIGENTE, cálculo de inasistencias) están en research R-02, R-04 y R-07. | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`; `/horarios`, `/novedades`, `/asistencias`; `PATCH /:id/estado`; DELETE lógico en horarios; sobre C3; listados paginados. | ✅ |
| **III. Seguridad** | Permisos `horarios.*` por endpoint y alcance por identidad (RNF-PRI-03): el especialista solo ve lo suyo y no escribe horarios ni novedades. | ✅ |
| **IV. Integridad** | Transacción con `FOR UPDATE` para la no-superposición y la novedad única; UNIQUE de asistencia por día; hora del servidor; cada RN con prueba de éxito y de rechazo. | ✅ |
| **V. Frontend** | Fuera del alcance; la API entrega `acciones`, `citasFueraDeHorario` y `citasDelDia`. | N/A |
| **VI. Pruebas** | Escenarios en Jest y Postman; semilla con 10 franjas, 5 novedades y 5 asistencias. | ✅ |
| **VII. Simplicidad** | Un controlador y un archivo de rutas para los tres recursos; reutiliza `cita.service`, `festivos.service` y los puertos. | ✅ |

**Resultado**: APROBADO.

## Estructura

```
specs/005-horarios-novedades/  plan.md · research.md · data-model.md · quickstart.md · tasks.md · contracts/horarios-novedades.api.md
schema.sql (ASISTENCIA) · seed.sql (permisos de recepción, novedades y asistencias) · CAMBIOS.md
BACKEND/src/
├── models/       horario.model.js · novedad.model.js · asistencia.model.js
├── services/     horario.service.js (puerto `agenda`) · novedad.service.js · asistencia.service.js (verificador de la 004)
├── controllers/  horario.controller.js (horarios, novedades, asistencias)
└── routes/       horario.routes.js (/horarios, /novedades, /asistencias, /especialistas/me/novedades)
BACKEND/tests/unit/        horario.service · novedad.service · asistencia.service
BACKEND/tests/integration/ horarios-novedades.api
```

## Fases

- **Phase 0**: [research.md](research.md), R-01 a R-07.
- **Phase 1**: [data-model.md](data-model.md), [contracts/horarios-novedades.api.md](contracts/horarios-novedades.api.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
