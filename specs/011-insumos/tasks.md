# Tareas: Insumos

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/insumos.api.md](contracts/insumos.api.md)
**Rama**: `feature/011-insumos` (local)

- **[US#]**: US1 = HU-89 y US2 = HU-90.
- **Regla de inmutabilidad**: Ningún archivo de las specs 001 a 010 se modifica. Los archivos compartidos solo reciben inserciones.

## Fase 1: Diseño

- [X] T001 Research R-01 a R-07 y aprobación del PO (alcance TBD-05, acceso del especialista, solo citas REALIZADAS, insumo inactivo y sin bloqueo optimista) · `research.md`
- [X] T002 Data model, contrato y quickstart · `specs/011-insumos/`

## Fase 2: Base de datos

- [X] T003 Tablas INSUMO y MOVIMIENTO_INSUMO con sus CHECK (RN-23, signo por tipo, observación del ajuste), más 2 `DROP` aditivos · `schema.sql`
- [X] T004 Dos filas en `CAMBIOS.md`

## Fase 3: Implementación (archivos nuevos)

- [X] T005 [P] `insumo.model.js`: catálogo, `bloquear` (FOR UPDATE), `registrarMovimiento`, historial, `sumaVariaciones`, `masConsumidos` y `bajoMinimo`
- [X] T006 [US1] `insumo.service`: `listar` (el especialista ve solo los activos), `obtener`, `crear`, `actualizar` (sin editar la existencia) y `cambiarEstado` · HU-89, FR-001, FR-002
- [X] T007 [US2] `insumo.service.registrarMovimiento`: entrada, consumo y ajuste en centésimas, con el orden 422 → 403 → cita → bloqueo, y R-02/R-03 · HU-90, FR-003, FR-004, RN-23
- [X] T008 [US2] `listarMovimientos` con filtros por tipo y fechas · HU-90
- [X] T009 [P] Controlador, rutas y +1 línea en `routes/index.js`

## Fase 4: Pruebas y Postman

- [X] T010 17 pruebas unitarias con el modelo, la base y la 008 simulados · `tests/unit/insumo.service.test.js`
- [X] T011 18 pruebas de integración contra MySQL: seguridad, HU-89, HU-90, concurrencia, SC-001, compatibilidad con la 001 y la 008, y los métodos para la 012 · `tests/integration/insumos.api.test.js`
- [X] T012 Carpeta «011 - Insumos» (22 peticiones) en el generador, y colección regenerada · `scripts/generar-postman.js`, `postman/`

## Fase 5: Verificación

- [X] T013 `npm test`: 554/554 (519 + 35) · `npm run test:postman`: 270/270
- [X] T014 `git diff` sin líneas borradas en archivos existentes
- [X] T015 Trasladar con `cherry-pick` a una rama desde `develop` cuando estén fusionadas las specs anteriores y abrir el PR (revisión de @jeidy94-git por CODEOWNERS en `schema.sql`, `routes/index.js`, `scripts/`, `postman/`, `tests/` y `CAMBIOS.md`) · **Hecho: PR #11 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**
