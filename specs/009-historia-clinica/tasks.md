# Tareas: Historia clínica

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/historia-clinica.api.md](contracts/historia-clinica.api.md)
**Rama**: `feature/009-historia-clinica`

**Formato**: `- [ ] T### [US#] Descripción · archivo · trazabilidad` (US1 = HU-71 … US7 = HU-77). Las pruebas llevan el ID en su nombre.

## Fase 1: Base

- [X] T001 Siete tablas clínicas (sin CASCADE hacia datos maestros; `EVOLUCION.id_cita` ON DELETE SET NULL) y `TRATAMIENTO.requiere_consentimiento` · `schema.sql` · R-04, R-09
- [X] T002 Semilla compatible con las pruebas de la 007 y la 008 (Andrés sin alergias, sin planes ni consentimientos) · `seed.sql` · R-10
- [X] T003 `ARCHIVOS_CLINICOS_DIR` y la carpeta privada en `.gitignore` · `.env.example`, `.gitignore` · R-06
- [X] T004 Registrar los cambios · `CAMBIOS.md`
- [X] T005 Modelos · `historia-clinica`, `evolucion`, `odontograma`, `archivo-clinico`, `plan-tratamiento`, `consentimiento`
- [X] T006 Acceso (tratante o Administrador), bitácora, puerto `alertas` y verificador de la 004 · `historia-clinica.service.js` · RN-17, R-02, R-03, R-11
- [X] T007 Controlador y rutas (escrituras con `historia-clinica.crear`) · `historia-clinica.controller.js`, `historia-clinica.routes.js`, `routes/index.js` · R-08

## Fase 2: P1

- [X] T010 [US1] Apertura única con anamnesis, alertas en la cabecera y actualización versionada · HU-71 · FR-001..FR-003
- [X] T011 [US2] Evolución con cita (de mi agenda, no futura, una por cita) en transacción con la cita REALIZADA; inmutable con aclaraciones · HU-72 · FR-004..FR-006, RN-18
- [X] T012 [US3] Odontograma FDI con leyenda accesible, reemplazo del vigente e historial · HU-73 · FR-007..FR-009
- [X] T013 [US5] Vista completa, acceso restringido con bitácora y PDF reservado · HU-75 · FR-012..FR-014, RN-17
- [X] T014 [US6] Plan con total calculado, estados y avance · HU-76 · FR-015, FR-016

## Fase 3: P2

- [X] T020 [US4] Carga con firma verificada (≤ 10 MB) fuera de la carpeta pública y descarga autenticada · HU-74 · FR-010, FR-011
- [X] T021 [US7] Consentimiento con documento firmado y bloqueo de la evolución sin él · HU-77 · FR-017, FR-018, RN-19

## Fase 4: Cierre

- [X] T030 Carpeta «009 - Historia clínica» en el generador de Postman · `BACKEND/scripts/generar-postman.js`
- [X] T031 `npm test` completo y `npm run test:postman` contra MySQL 8.0.46 · 712/712 Jest, 343 peticiones / 1199 aserciones Newman sin fallos (2026-11-29)
- [X] T032 Pull Request `feature/009-historia-clinica` → `develop` · **Hecho: PR #6 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**

## Cobertura FR → tareas

| FR | Tareas | FR | Tareas |
|---|---|---|---|
| FR-001..003 | T010 | FR-012..014 | T013 |
| FR-004..006 | T011 | FR-015, 016 | T014 |
| FR-007..009 | T012 | FR-017, 018 | T021 |
| FR-010, 011 | T020 | | |
