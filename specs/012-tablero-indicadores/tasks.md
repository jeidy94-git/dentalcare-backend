# Tareas: Tablero de indicadores

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/indicadores.api.md](contracts/indicadores.api.md)
**Rama**: `feature/012-indicadores` (local, sobre `feature/011-insumos`)

- **[US#]**: US1 = HU-91, US2 = HU-92, US3 = HU-93, US4 = HU-94, US5 = HU-95 y US6 = HU-96.
- **Regla de inmutabilidad**: Ningún archivo de las specs 001 a 011 cambia, ni `schema.sql`, `seed.sql` o `CAMBIOS.md`.

## Fase 1: Diseño

- [X] T001 Research R-01 a R-07 y aprobación del PO (acceso de la recepción, fuente de HU-91, ganancias, ingreso bruto y umbral de insumos) · `research.md`
- [X] T002 Data model (solo lectura), contrato y quickstart

## Fase 2: Implementación (archivos nuevos)

- [X] T003 `indicador.model.js`: consultas agregadas con las reglas de la 010 §4 y `insumosEnAlerta` con GREATEST(5, mínimo)
- [X] T004 [US1] `tratamientosPorEspecialista`: todos los activos con 0, `esMayor` y nombres por el puerto · HU-91
- [X] T005 [US2] `tratamientosTop` con ingreso bruto y límite · HU-92
- [X] T006 [US3] `ingresosDia` con los tres métodos siempre presentes · HU-93, SC-002
- [X] T007 [US4] Reutilizar `GET /tratamientos?estado=activo` (007) y probarlo · HU-94
- [X] T008 [US5] `insumos`: más consumidos (011) y alerta · HU-95, FR-005
- [X] T009 [US6] `mensual`: ganancias, pagos totales, pagos por especialista, top y consumos; `sinDatos` · HU-96, FR-006, FR-007
- [X] T010 Acceso en el servicio (R-01), controlador, rutas y +1 línea en `routes/index.js`

## Fase 3: Pruebas y Postman

- [X] T011 12 pruebas unitarias con el modelo, la 011 y el puerto simulados · `tests/unit/indicador.service.test.js`
- [X] T012 13 pruebas de integración con los montos exactos de la semilla, recálculo tras cobrar y anular, SC-002 y semilla intacta · `tests/integration/indicadores.api.test.js`
- [X] T013 Carpeta «012 - Tablero de indicadores» (16 peticiones) en el generador, y colección regenerada

## Fase 4: Verificación

- [X] T014 `npm test`: 579/579 (554 + 25) · `npm run test:postman`: 286/286
- [X] T015 `git diff` sin líneas borradas ni alteradas en archivos existentes
- [X] T016 Trasladar con `cherry-pick` después de la 011, cuando `develop` tenga las specs anteriores, y abrir el PR · **Hecho: PR #12 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**
