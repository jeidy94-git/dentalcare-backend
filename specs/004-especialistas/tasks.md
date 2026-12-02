# Tareas: Especialistas

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/especialistas.api.md](contracts/especialistas.api.md)
**Rama**: `feature/004-especialistas`

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[US#]**: Historia de la spec (US1 = HU-24 … US8 = HU-31).
- **Pruebas**: El nombre de cada prueba incluye su ID (`HU-24`, `RN-07`, `FR-008`…).
- **Marcado**: Al terminar una tarea se marca `[X]`.

## Fase 1: Base

- [X] T001 Ampliar ESPECIALISTA conservando las columnas del contrato 008 (columnas nuevas opcionales, CHECK de tipo y color, índice estado-tipo) · `schema.sql` · R-07
- [X] T002 Completar los datos profesionales de Roberto sin crear usuarios · `seed.sql` · R-06
- [X] T003 Registrar los cambios · `CAMBIOS.md`
- [X] T004 Modelo con listado/búsqueda, detalle, crear, editar con versión, estado, bloqueo, citas, horario y eliminación · `BACKEND/src/models/especialista.model.js`
- [X] T005 Servicio: puerto `especialistas`, registro `usos` y verificador de pendientes `especialista` · `BACKEND/src/services/especialista.service.js` · R-05, R-07
- [X] T006 Controlador y rutas, montadas después de `especialista-citas.routes` · `especialista.controller.js`, `especialista.routes.js`, `routes/index.js` · R-08

## Fase 2: Historias P1 (MVP)

- [X] T010 [US1] Pruebas y registro con usuario en transacción, duplicados (409), mayoría de edad y contrato ≤ 30 días (422), registro profesional del odontólogo · HU-24 · FR-001, FR-002, RN-07
- [X] T011 [US2] Pruebas y listado paginado con `acciones` · HU-25 · FR-003
- [X] T012 [US5] Pruebas y edición con bloqueo optimista, duplicados e inactivo no editable · HU-28 · FR-006
- [X] T013 [US6] Pruebas y cambio de estado sincronizado con el usuario; 409 `CITAS_POR_REASIGNAR` · HU-29 · FR-007, FR-008, RN-07

## Fase 3: Historias P2 y P3

- [X] T020 [US3] Búsqueda por nombre/documento, estado y tipo · HU-26 · FR-004
- [X] T021 [US4] Detalle con horario y próximas citas · HU-27 · FR-005
- [X] T022 [US7] Eliminación de inactivos sin citas ni usos · HU-30 · FR-009, RN-07
- [X] T023 [US8] `GET /especialistas/me` con alcance por identidad · HU-31 · FR-010, RNF-PRI-03

## Fase 4: Cierre

- [X] T030 Carpeta «004 - Especialistas» en el generador y regenerar la colección · `BACKEND/scripts/generar-postman.js`, `postman/`
- [X] T031 `npm test` completo (unitarias + integración) y `npm run test:postman` contra MySQL 8.0.46 · Definición de Terminado · 570/570 Jest, 272 peticiones Newman sin fallos (2026-11-29)
- [X] T032 Pull Request `feature/004-especialistas` → `develop` · **Hecho: PR #4 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**

## Cobertura FR → tareas

| FR | Tareas |
|---|---|
| FR-001, FR-002 | T010 |
| FR-003 | T011 |
| FR-004 | T020 |
| FR-005 | T021 |
| FR-006 | T012 |
| FR-007, FR-008 | T013 |
| FR-009 | T022 |
| FR-010 | T023 |
