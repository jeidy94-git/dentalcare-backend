# Plan de implementación: Tratamientos

**Rama**: `feature/007-tratamientos` (sale de `feature/003-gestion-acceso`, ver research R-09) | **Fecha**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Resumen

Catálogo de tratamientos (HU-50 a HU-55):
- **Operaciones**: Crear, editar (con bloqueo optimista), activar/inactivar, eliminar solo si no tiene uso, listar y buscar por nombre y rango de precio.
- **Tabla**: TRATAMIENTO reemplaza SERVICIO de la v2 (decisión del PO).
- **Para las specs siguientes**:
  - `exigirActivo()`, para que citas y cobros nunca usen tratamientos inactivos (RN-12, SC-002).
  - El registro de verificadores de uso, para que RN-13 se cumpla cuando existan citas y cobros.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | **Ninguna nueva** |
| **Almacenamiento** | MySQL 8: TRATAMIENTO (nueva) y ROL_PERMISO (`tratamientos.ver` para recepción) |
| **Pruebas** | Jest unitarias (modelo simulado; RN-12 y RN-13 con éxito y rechazo) + integración contra `dentalcare_test` + carpeta «007 - Tratamientos» en Postman/Newman |
| **Rendimiento** | SC-001: búsqueda en menos de 5 s. Índice `(estado, nombre)` y catálogo pequeño |
| **Alcance** | 6 endpoints, 1 tabla, 1 utilidad compartida (registro de verificadores) |

## Constitution Check

*Compuerta: debe pasar antes de la fase 0 y se revisa de nuevo después del diseño.*

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Spec clarificada con el PO (TRATAMIENTO). Se descarta `codigo_servicio` por no estar en la spec. Trazabilidad HU/RF/RN/FR. | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`; `/api/v1/tratamientos` en plural; `PATCH /:id/estado`; POST → 201; DELETE → 200 `{eliminado:true}`; sobre C3; listado paginado. `GET /:id` se justifica con HU-51 esc. 1 (R-05). | ✅ |
| **III. Seguridad** | Permiso por endpoint con denegación por defecto; validación en el servidor; SQL parametrizado. | ✅ |
| **IV. Integridad** | Precio en COP `DECIMAL(12,2)` ≥ 1.000 (CHECK en la BD y validación en el servidor, como pide la constitución: «mínimo $ 1.000 por tratamiento»); nombre UNIQUE; un registro con uso no se elimina (RN-13); `created_at`/`updated_at`. | ✅ |
| **V. Frontend** | Fuera del alcance. | N/A |
| **VI. Pruebas** | Todos los escenarios en Jest y Postman; semilla con 6 tratamientos (al menos 5). | ✅ |
| **VII. Simplicidad** | Sin dependencias. El registro de verificadores **se extrae** del código de la spec 002 en lugar de duplicarse. | ✅ |

**Resultado**: APROBADO sin excepciones nuevas.

## Estructura

```
specs/007-tratamientos/   spec.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md · contracts/tratamientos.api.md
schema.sql · seed.sql · CAMBIOS.md
BACKEND/src/
├── utils/registro-verificadores.js         # fábrica extraída (R-03)
├── services/pendientes.service.js          # usa la fábrica (mismo comportamiento)
├── models/tratamiento.model.js
├── services/tratamiento.service.js         # + exigirActivo() y el registro `usos`
├── controllers/tratamiento.controller.js
└── routes/tratamiento.routes.js (+ index.js)
BACKEND/tests/unit/          registro-verificadores.test.js, tratamiento.service.test.js
BACKEND/tests/integration/   tratamientos.api.test.js
BACKEND/scripts/generar-postman.js           # + carpeta «007 - Tratamientos»
```

## Complexity Tracking

Sin excepciones.

## Fases

- **Phase 0**: [research.md](research.md), decisiones R-01 a R-09.
- **Phase 1**: [data-model.md](data-model.md), [contracts/tratamientos.api.md](contracts/tratamientos.api.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
