# Plan de implementación: Insumos

**Rama**: `feature/011-insumos` (local, desde `origin/feature/010-cobros`; se traslada con `cherry-pick` cuando `develop` tenga fusionadas las specs anteriores) | **Fecha**: 2026-11-30 | **Spec**: [spec.md](spec.md)

## Resumen

Control básico de existencias (HU-89, HU-90):
- **Catálogo**: Con nombre único, unidad y mínimo, y alerta de los insumos por debajo del mínimo.
- **Movimientos**: Entradas, consumos (opcionalmente asociados a una cita realizada) y ajustes por inventario físico.
- **RN-23**: La existencia nunca queda negativa.
- **Para la 012**: Ofrece los insumos más consumidos y los que están bajo el mínimo (HU-95).

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Dependencias** | Ninguna nueva |
| **Almacenamiento** | 2 tablas nuevas, INSUMO y MOVIMIENTO_INSUMO ([data-model.md](data-model.md)). Lee CITA solo con `citaService.obtenerCita` (008) |
| **Acceso** | Permisos `insumos.*` para el personal. El especialista actúa por identidad, sin permisos sembrados ([research.md](research.md) R-02) |
| **Pruebas** | 17 unitarias + 18 de integración + carpeta «011 - Insumos» en Postman (22 peticiones) |

## Constitution Check

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Cada decisión cita su HU, FR o RN. Las columnas fuera del modelo lógico se justifican en R-04. TBD-05 confirmado (R-01) | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`. POST → 201, sobre C3 y listados paginados | ✅ |
| **III. Seguridad** | Permiso por endpoint, o identidad verificada en el servicio (R-02). SQL parametrizado y LIKE escapado | ✅ |
| **IV. Integridad** | Transacción con `FOR UPDATE` y CHECK de existencia, signo y observación. SC-001 verificado | ✅ |
| **VI. Pruebas** | Los 5 escenarios, el caso límite, RN-23 con concurrencia y SC-001 | ✅ |
| **VII. Simplicidad** | Sin `DELETE` y sin bloqueo optimista (decisiones del PO) | ✅ |

### Choques con las pruebas anteriores

| Prueba existente | Riesgo | Cómo se evita |
|---|---|---|
| 001 · `permisos.api`: los módulos del rol 3 son citas, historia-clinica y horarios | Sembrar `insumos.*` al especialista | No se siembra: el especialista actúa por identidad. Una prueba nueva lo confirma |
| 008 · eliminar citas (HU-61) | Que la FK `MOVIMIENTO_INSUMO.id_cita` bloquee un `DELETE` | Solo se asocian citas REALIZADAS, que la 008 no elimina. Verificado |
| Todas | Que cambie la semilla | `seed.sql` no se toca |

## Estructura

```
specs/011-insumos/  plan · research · data-model · quickstart · tasks · contracts/insumos.api.md
schema.sql          (+) DROP de 2 tablas y sección «Spec 011 · Insumos»
CAMBIOS.md          (+) 2 filas
BACKEND/src/        models/insumo.model.js · services/insumo.service.js · controllers/insumo.controller.js
                    routes/insumo.routes.js · routes/index.js (+1 línea)
BACKEND/tests/      unit/insumo.service.test.js · integration/insumos.api.test.js
BACKEND/scripts/    generar-postman.js (+) carpeta «011 - Insumos» → postman/ regenerado
```

## Fases

- **Phase 0**: [research.md](research.md), R-01 a R-07.
- **Phase 1**: [data-model.md](data-model.md), [contracts/insumos.api.md](contracts/insumos.api.md) y [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
