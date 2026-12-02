# Tareas: Integración con la API externa de festivos (Nager.Date)

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [contracts/festivos.api.md](contracts/festivos.api.md), [quickstart.md](quickstart.md)
**Rama**: `feature/013-festivos-nager` (desde `develop`)

- **[US#]**: US1 = calendario con proveedor disponible, US2 = fallas visibles (502/503/504), US3 = respaldo explícito, US4 = agenda sin depender de la red.
- **Origen**: Retroalimentación de la evaluación (2026-12-01): separar la API externa de la spec 008 y exponer sus fallas.

## Fase 1: Diseño

- [X] T001 Spec independiente con aclaraciones (por qué separarla, códigos por falla, respaldo explícito) · `spec.md`
- [X] T002 Research R-01 a R-04 (mapeo de fallas, estricto vs. respaldo, caché, privacidad de `details`) · `research.md`
- [X] T003 Contrato del endpoint y de los errores del proveedor, plan y quickstart · `contracts/festivos.api.md`, `plan.md`, `quickstart.md`

## Fase 2: Pruebas primero

- [X] T004 [P] [US2] Unitarias con `fetch` simulado: timeout → 504; proveedor 504 → 504; sin conexión → 503 con `causa`; 503/429 → 503 con `Retry-After`; 500/404 → 502; JSON inválido, `[]` y formato inesperado → 502 · `BACKEND/tests/unit/festivos.service.test.js` · FR-002, SC-001
- [X] T005 [P] [US1] [US4] Unitarias: `errorProveedor` null con éxito y con el código en el respaldo; fallas no cacheadas y caché vigente usada en modo estricto; `FESTIVOS_MODO=local` sin red; Navidad → 422 con el proveedor caído · FR-004, FR-005, FR-006, SC-002
- [X] T006 [P] [US2] [US3] Integración contra la app real (`fetch` simulado): 504, 503 + `Retry-After`, 502 con el sobre C3; `respaldo=local` → 200 + `errorProveedor`; `respaldo=siempre` → 422 sin llamar al proveedor · `BACKEND/tests/integration/festivos.api.test.js` · FR-003

## Fase 3: Implementación

- [X] T007 [US2] `consultarNager` clasifica las fallas con `ErrorNegocio` (502/503/504, `details.proveedor`, reenvío de `Retry-After`) · `BACKEND/src/services/festivos.service.js` · FR-002
- [X] T008 [US4] `festivosDe(anio, { estricto })`: estricto relanza; por defecto respaldo con `errorProveedor` y log con el código · FR-006
- [X] T009 [US3] Controlador: valida `respaldo` (solo `local`) y llama en modo estricto salvo `respaldo=local` · `BACKEND/src/controllers/cita.controller.js` · FR-003

## Fase 4: Postman y documentación

- [X] T010 Carpeta «FR-027 · Calendario de festivos»: +2 peticiones (`respaldo=local` → 200, `respaldo=siempre` → 422). Los 502/503/504 se prueban en Jest (Newman no sale a la red) · `BACKEND/scripts/generar-postman.js`, `postman/`
- [X] T011 [P] README (sección de festivos), índice `specs/README.md` y nota de traslado en la 008 · `README.md`, `specs/README.md`, `specs/008-citas/spec.md`

## Fase 5: Verificación y entrega

- [X] T012 `npx jest --selectProjects unit festivos` y `--selectProjects integration --runInBand festivos.api`: todas pasan
- [X] T013 `npm test` completo: sin regresiones por esta spec (las 3 fallas de `citas.api.test.js` en `GET /citas` son previas: también fallan sin estos cambios)
- [X] T014 `npm run postman:generar` (415 peticiones) y `npm run test:postman`: 416 peticiones, 1459/1459 aserciones
- [ ] T015 PR `feature/013-festivos-nager` → `develop`
- [ ] T016 PR `develop` → `main` y tag `v1.0.0` sobre `main`
