# Tareas: Horarios, novedades y asistencia

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/horarios-novedades.api.md](contracts/horarios-novedades.api.md)
**Rama**: `feature/005-horarios-novedades`

**Formato**: `- [ ] T### [US#] Descripción · archivo · trazabilidad` (US1 = HU-32 … US10 = HU-41). Las pruebas llevan el ID en su nombre.

## Fase 1: Base

- [X] T001 ASISTENCIA (UNIQUE por especialista y día, FK sin ON DELETE, CHECK de horas) · `schema.sql` · R-04
- [X] T002 Permisos `horarios.editar` y `horarios.cambiar_estado` para la recepción; 4 novedades pasadas y 5 asistencias · `seed.sql` · R-05
- [X] T003 Registrar los cambios · `CAMBIOS.md`
- [X] T004 Modelos · `horario.model.js`, `novedad.model.js`, `asistencia.model.js`
- [X] T005 Puerto `agenda` con novedad PENDIENTE o VIGENTE · `horario.service.js` · R-02, FR-007
- [X] T006 Controlador y rutas (incluye `/especialistas/me/novedades`) · `horario.controller.js`, `horario.routes.js`, `routes/index.js` · R-05

## Fase 2: P1

- [X] T010 [US1] Pruebas y registro de franjas: superposición (409), horas (422), especialista activo · HU-32 · FR-001, FR-002, RN-08
- [X] T011 [US2] Pruebas y consulta con filtros, edición con versión e inactivación con citas afectadas (409) · HU-33 · FR-003, FR-004, RN-08

## Fase 3: P2 y P3

- [X] T020 [US3] Registro de novedad PENDIENTE, jornada ≥ 3 h, única por día, citas fuera de horario · HU-34 · FR-005..FR-007, RN-09
- [X] T021 [US4] Listado (activas primero) y «mis novedades» · HU-35 · FR-008, FR-009
- [X] T022 [US5] Detalle con las citas del día · HU-36 · FR-010
- [X] T023 [US6] Búsqueda por especialista, rango y estado · HU-37 · FR-011
- [X] T024 [US7] Edición de pendientes y vigentes · HU-38 · FR-012
- [X] T025 [US8] Eliminación solo de pendientes · HU-39 · FR-013
- [X] T026 [US9] Transiciones de estado que solo avanzan · HU-40 · FR-014, RN-09
- [X] T027 [US10] Llegada y salida con hora del servidor, retraso ≥ 15 min, resumen con inasistencias · HU-41 · FR-015, FR-016

## Fase 4: Cierre

- [X] T030 Carpeta «005 - Horarios y novedades» en el generador de Postman · `BACKEND/scripts/generar-postman.js`
- [X] T031 `npm test` completo y `npm run test:postman` contra MySQL 8.0.46 · 641/641 Jest, 308 peticiones Newman sin fallos (2026-11-29)
- [X] T032 Pull Request `feature/005-horarios-novedades` → `develop` · **Hecho: PR #5 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**
