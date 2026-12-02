# Tareas: Pacientes

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/pacientes.api.md](contracts/pacientes.api.md)
**Rama**: `feature/006-pacientes` (limpia desde `develop` cuando se fusionen la 003, la 007, la 008 y la 010; research R-01)

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[US#]**: US1 = HU-42, US2 = HU-43, US3 = HU-44, US4 = HU-45, US5 = HU-46, US6 = HU-47, US7 = HU-48 y US8 = HU-49.
- **Regla de inmutabilidad**: Ninguna tarea modifica archivos de las specs 001, 002, 003, 007, 008 ni 010. Las únicas ediciones de archivos existentes son aditivas: `schema.sql`, `routes/index.js`, `scripts/generar-postman.js`, `postman/` y `CAMBIOS.md`.
- **Marcado**: Al terminar una tarea se marca `[X]`.

---

## Fase 1: Diseño

- [X] T001 Research R-01 a R-12, data model, contrato y quickstart · `specs/006-pacientes/` · constitución I
- [X] T002 Aprobación del PO: tablas satélite, desviaciones R-03 y reglas R-05 y R-08 · `research.md`

## Fase 2: Base de datos

- [X] T003 Tablas PACIENTE_FICHA y PACIENTE_ACUDIENTE al final de `schema.sql`, más 2 `DROP TABLE IF EXISTS` para que siga siendo idempotente · `schema.sql` · data-model
- [X] T004 Entradas en la tabla de `CAMBIOS.md` y sección «Desviaciones heredadas de USUARIO y ajuste sugerido para la spec 002» · `CAMBIOS.md` · R-03

## Fase 3: Modelos (archivos nuevos)

- [X] T005 [P] `paciente-ficha.model.js`: `guardarFicha` y `guardarAcudiente` (upsert), y `actualizarContactoFicha` · `BACKEND/src/models/paciente-ficha.model.js` · R-07
- [X] T006 [P] `paciente-gestion.model.js`: `listar`/`contar` con `q` normalizado y LIKE escapado, `buscarPorId`, `bloquear`, `actualizarIdentidad`, `actualizarContacto`, `cambiarEstado`, `eliminar` y `eliminarCuenta` · `BACKEND/src/models/paciente-gestion.model.js` · R-11

## Fase 4: Servicio, controladores y rutas

- [X] T007 Pruebas unitarias primero (35), con las validaciones reales de la 002 · `BACKEND/tests/unit/paciente.service.test.js`
- [X] T008 [US1] `crear`: transacción USUARIO (rol PACIENTE, contraseña aleatoria) + `crearFichaMinima` + satélites; acudiente para menores; mensaje claro para RC · `paciente.service.js` · HU-42, R-03, R-04, R-06
- [X] T009 [US2][US3] `listar` con filtros y paginación · HU-43, HU-44
- [X] T010 [US4] `obtener`: alertas (puerto), próximas citas (008), saldo (010) y acciones · HU-45, FR-007
- [X] T011 [US5] `actualizar`: identidad + upsert de la ficha; inactivo → 409 · HU-46, R-07
- [X] T012 [US6] `cambiarEstado`: 409 con la lista de citas; con `confirmar`, cancela con `citaService.cambiarEstado` · HU-47, R-09
- [X] T013 [US7] `eliminar` con el registro `usos` (`citas`, `cobros`; la 009 agrega `historia_clinica`); borra la cuenta solo si su rol es PACIENTE · HU-48, RN-11, R-10
- [X] T014 [US8] `misDatos` / `actualizarMisDatos`: campos permitidos, 409 `FICHA_INCOMPLETA` antes de validar los valores · HU-49, R-08
- [X] T015 [P] Controladores `paciente.controller.js` y `portal-paciente.controller.js` · constitución II
- [X] T016 `paciente.routes.js` (`/me` antes de `/:id`) y +1 línea en `routes/index.js`, después de `paciente-cobros` · contrato

## Fase 5: Pruebas de integración y Postman

- [X] T017 [US1–US7] `pacientes.api.test.js` contra MySQL: seguridad, HU-42 a HU-48, R-05 de punta a punta (registro → 409, recuperar → restablecer → login) y compatibilidad con las rutas de la 008 y la 010 · `BACKEND/tests/integration/pacientes.api.test.js`
- [X] T018 [US8] `portal-paciente.api.test.js` · `BACKEND/tests/integration/portal-paciente.api.test.js`
- [X] T019 Carpeta «006 - Pacientes» (33 peticiones, fecha dinámica `{{fechaPacientes}}`) en el generador y en la colección · `BACKEND/scripts/generar-postman.js`, `postman/DentalCare.postman_collection.json`

## Fase 6: Verificación y PR

- [X] T020 `npm test`: 585/585 (519 anteriores + 66 nuevas) · `npm run test:postman`: 281/281
- [X] T021 Revisar que `git diff` no borre líneas de archivos existentes (solo inserciones)
- [X] T022 Cuando `develop` tenga la 003, la 007, la 008 y la 010: crear `feature/006-pacientes` desde `develop`, pasar los commits de la 006 con `cherry-pick`, repetir T020 y abrir el PR hacia `develop` (revisión de @jeidy94-git por CODEOWNERS de `schema.sql`, `routes/index.js`, `scripts/`, `postman/`, `tests/` y `CAMBIOS.md`) · **Hecho: PR #10 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**
