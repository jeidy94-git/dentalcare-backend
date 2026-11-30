# Plan de implementación: Tablero de indicadores

**Rama**: `feature/012-indicadores` (local, apilada sobre `feature/011-insumos` porque HU-95 usa la 011; se traslada con `cherry-pick` después de la 011) | **Fecha**: 2026-11-30 | **Spec**: [spec.md](spec.md)

## Resumen

Indicadores de solo lectura (HU-91 a HU-96):
- **Tablero del día**: Tratamientos del día por especialista, top 5 del mes, ingresos del día por método y tratamientos activos.
- **Insumos**: Los más consumidos de la semana y los que están en baja existencia.
- **Tablero mensual**: Ganancias, pagos totales, pagos por especialista, top y consumos, en series para gráficos.

Todo se calcula en cada consulta, con las reglas de ingresos de la 010 (RN-24: los cobros anulados no suman).

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Dependencias** | Ninguna nueva |
| **Almacenamiento** | Sin tablas nuevas ([data-model.md](data-model.md)). Lee las de la 007, la 008, la 010 y la 011 |
| **Acceso** | Validado en el servicio ([research.md](research.md) R-01). Sin cambios en `seed.sql` |
| **Rendimiento (SC-001)** | Consultas agregadas sobre los índices `(estado, fecha)` y `fecha` de COBRO y `fecha` de PAGO, que ya existían |
| **Pruebas** | 12 unitarias + 13 de integración con las fechas fijas de la semilla + carpeta «012» en Postman (16 peticiones) |

## Constitution Check

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Las 5 decisiones de interpretación están aprobadas por el PO (R-01 a R-05) | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`. Solo `GET`, sobre C3 | ✅ |
| **III. Seguridad** | Acceso por permisos en el servicio. SQL parametrizado | ✅ |
| **IV. Integridad** | Solo lectura. SC-002 verificado contra la suma de los pagos | ✅ |
| **VI. Pruebas** | 11 escenarios y el caso límite (Jest con montos exactos; Postman con estructura y reglas) | ✅ |
| **VII. Simplicidad** | Sin caché, sin tablas, sin dependencias | ✅ |

### Choques con las pruebas anteriores

| Prueba existente | Riesgo | Cómo se evita |
|---|---|---|
| 001 · permisos de los roles | Sembrar `tablero.ver` a la recepción | No se siembra (R-01). Una prueba confirma que el rol 2 sigue sin el módulo `tablero` |
| 010 · cobros y anulaciones | — | La 012 solo lee |
| Postman 001 a 011 | Datos que cambian durante la corrida | La carpeta 012 va al final y valida estructura y reglas; los montos exactos los verifica Jest |

## Estructura

```
specs/012-tablero-indicadores/  plan · research · data-model · quickstart · tasks · contracts/indicadores.api.md  (spec.md sin cambios)
BACKEND/src/      models/indicador.model.js · services/indicador.service.js · controllers/indicador.controller.js
                  routes/indicador.routes.js · routes/index.js (+1 línea)
BACKEND/tests/    unit/indicador.service.test.js · integration/indicadores.api.test.js
BACKEND/scripts/  generar-postman.js (+) carpeta «012 - Tablero de indicadores» → postman/ regenerado
```

## Fases

- **Phase 0**: [research.md](research.md).
- **Phase 1**: [data-model.md](data-model.md), [contracts/indicadores.api.md](contracts/indicadores.api.md) y [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
