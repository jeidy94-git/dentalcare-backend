# Plan de implementación: Especialistas

**Rama**: `feature/004-especialistas` (sale de `feature/010-cobros`: necesita ESPECIALISTA, CITA y los puertos de la 008; research R-01) | **Fecha**: 2026-11-29 | **Spec**: [spec.md](spec.md)

## Resumen

Gestión del personal especializado (HU-24 a HU-31):
- Registro con cuenta de acceso de rol Especialista, en una transacción.
- Listado y búsqueda.
- Detalle con horario semanal y próximas citas.
- Edición con bloqueo optimista.
- Cambio de estado sincronizado con el usuario y bloqueado por citas pendientes (RN-07).
- Eliminación de inactivos sin historial.
- «Mi información» del especialista.

**Integración**: Amplía la tabla mínima ESPECIALISTA de la 008 conservando sus columnas y reemplaza el puerto `especialistas` ([contrato 008](../008-citas/contracts/integracion-004-005-006.md)).

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | **Ninguna nueva** (`bcryptjs` ya está) |
| **Almacenamiento** | MySQL 8. ESPECIALISTA (ampliada). Datos personales en USUARIO (spec 002) |
| **Pruebas** | Jest unitarias (modelos y `cita.service` simulados) + integración contra `dentalcare_test` + carpeta «004 - Especialistas» en Postman/Newman |
| **Alcance** | 7 endpoints, 1 tabla ampliada, 1 puerto, 1 servicio nuevo |

## Constitution Check

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Todo HU-24..HU-31 implementado. Las desviaciones (longitudes de USUARIO, dirección y ciudad obligatorias, semilla) están justificadas en research R-02 y R-06. | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`; `/especialistas`, `PATCH /:id/estado`, POST → 201, DELETE → 200 `{eliminado:true}`, listados paginados, sobre C3. | ✅ |
| **III. Seguridad** | Permiso por endpoint; `/me` con alcance por identidad; contraseña con bcrypt (costo 10), nunca se devuelve; SQL parametrizado. | ✅ |
| **IV. Integridad** | Usuario + especialista y eliminación en transacción; `FOR UPDATE` al cambiar el estado; FK sin ON DELETE hacia USUARIO; cada RN con prueba de éxito y de rechazo. | ✅ |
| **V. Frontend** | Fuera del alcance; la API entrega `acciones` para diferenciar los inactivos. | N/A |
| **VI. Pruebas** | Escenarios en Jest y Postman. Semilla con 1 especialista (excepción justificada en R-06). | ⚠️ justificado |
| **VII. Simplicidad** | Reutiliza validaciones de la 002 y la fábrica de verificadores de la 007. | ✅ |

**Resultado**: APROBADO con la excepción de la semilla registrada en *Complexity Tracking*.

## Estructura

```
specs/004-especialistas/  spec.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md · contracts/especialistas.api.md
schema.sql (ESPECIALISTA ampliada) · seed.sql (datos de Roberto) · CAMBIOS.md
BACKEND/src/
├── models/       especialista.model.js
├── services/     especialista.service.js (configura el puerto `especialistas`; usos; verificador de pendientes)
├── controllers/  especialista.controller.js
└── routes/       especialista.routes.js (montado en /especialistas después de especialista-citas.routes)
BACKEND/tests/unit/especialista.service.test.js · BACKEND/tests/integration/especialistas.api.test.js
BACKEND/scripts/generar-postman.js (carpeta 004) · postman/
```

## Complexity Tracking

| Elemento | Por qué se necesita | Alternativa más simple descartada porque… |
|---|---|---|
| Semilla con 1 especialista (constitución VI pide 5) | Las pruebas de la 002 cuentan 6 usuarios y eliminan a Sofía (usuario 4). | Crear usuarios nuevos rompe esas pruebas; asociar a Sofía bloquea su eliminación por la FK. |

## Fases

- **Phase 0**: [research.md](research.md), R-01 a R-08.
- **Phase 1**: [data-model.md](data-model.md), [contracts/especialistas.api.md](contracts/especialistas.api.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
