# Tareas: Tratamientos

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/tratamientos.api.md](contracts/tratamientos.api.md)
**Rama**: `feature/007-tratamientos`

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[US#]**: Historia de la spec (US1 = HU-50 … US6 = HU-55).
- **Pruebas primero**: Las pruebas se escriben antes y deben fallar. El nombre de cada prueba incluye su ID (`HU-50`, `RN-12`, `FR-005`…).
- **Marcado**: Al terminar una tarea se marca `[X]`.

---

## Fase 1: Base (bloquea todas las historias)

- [X] T001 Crear la tabla `TRATAMIENTO` en `schema.sql` según data-model.md (CHECK de precio ≥ 1000 y de duración 15–240, UNIQUE de nombre, índice `(estado, nombre)`) e incluirla en el `DROP` · `schema.sql` · R-01, RN-12
- [X] T002 Actualizar la semilla · `seed.sql` · R-01, R-05
  - 6 tratamientos (1 inactivo).
  - RECEPCIONISTA recibe `tratamientos.ver`.
- [X] T003 [P] Registrar en `CAMBIOS.md` TRATAMIENTO (reemplaza SERVICIO de la v2, sin `codigo_servicio`), la semilla y el permiso de recepción · `CAMBIOS.md`
- [X] T004 [P] Pruebas unitarias de la fábrica de verificadores · `BACKEND/tests/unit/registro-verificadores.test.js` · R-03
  - Registros independientes entre sí.
  - Sin verificadores → `[]`.
  - Tipo duplicado → error.
  - Solo devuelve los tipos con resultados.
- [X] T005 Extraer `utils/registro-verificadores.js` y hacer que `pendientes.service` la use sin cambiar su API: `pendientes.service.test.js` debe seguir en verde · `BACKEND/src/utils/registro-verificadores.js`, `BACKEND/src/services/pendientes.service.js` · R-03
- [X] T006 [P] Agregar al `Validador` la regla `precio(campo, valor, { min, max })`: número finito con hasta 2 decimales, que rechaza textos y notación exponencial · `BACKEND/src/utils/validacion.js` · R-02
- [X] T007 [P] Crear `tratamiento.model.js` · `BACKEND/src/models/tratamiento.model.js` · R-01, R-07
  - `listar` y `contar` (filtros `q`, `estado`, `precioMin`, `precioMax`).
  - `buscarPorId`.
  - `buscarPorNombre(nombre, excluirId)`.
  - `crear`.
  - `actualizarConVersion`.
  - `cambiarEstado`.
  - `eliminar`.
  - El precio sale como `Number`.
- [X] T008 Crear el esqueleto de `tratamiento.service.js` (`obtenerPorId` → 404, registro `usos`) y `tratamiento.routes.js` con `autenticar`, montado en `/tratamientos` · `BACKEND/src/services/tratamiento.service.js`, `BACKEND/src/routes/tratamiento.routes.js`, `BACKEND/src/routes/index.js`

**Punto de control**: `npm test` y `npm run test:postman` en verde.

---

## Fase 2: Historias P1 (MVP) 🎯

### US1: Crear un tratamiento (HU-50 · P1)

- [X] T009 [P] [US1] Pruebas unitarias de `crear` · `BACKEND/tests/unit/tratamiento.service.test.js` · RF-TRT-01, RF-TRT-02
  - Éxito: ACTIVO, con duración de 30 por defecto.
  - Nombre duplicado sin distinguir mayúsculas → 409 (RN-12).
  - Precio < 1.000, con 3 decimales o no numérico → 422 (RN-12).
  - Nombre fuera de 3–40 caracteres → 422.
  - Duración fuera de 15–240 → 422.
- [X] T010 [P] [US1] Pruebas de integración · `BACKEND/tests/integration/tratamientos.api.test.js` · HU-50
  - Escenario 1: «Resina en una superficie», $ 120.000, 45 min → 201 ACTIVO.
  - Escenario 2: el mismo nombre → 409.
  - Escenario 3: precio 999 → 422.
  - El recepcionista no puede crear → 403.
- [X] T011 [US1] `tratamiento.service.crear` + controlador + `POST /tratamientos` (`tratamientos.crear`) · `BACKEND/src/services/tratamiento.service.js`, `BACKEND/src/controllers/tratamiento.controller.js`, `BACKEND/src/routes/tratamiento.routes.js` · FR-001, FR-002

### US5: Listar los tratamientos (HU-54 · P1)

- [X] T012 [P] [US5] Pruebas de integración · `BACKEND/tests/integration/tratamientos.api.test.js` · RF-TRT-06
  - Escenario 1: nombre, precio (número), descripción, duración y estado, con el inactivo diferenciado.
  - Paginación y filtro `estado`.
  - Escenario 2: sin registros → `[]` y `total` 0.
  - El recepcionista puede listar; un paciente recibe 403.
- [X] T013 [US5] `tratamiento.service.listar` + controlador + `GET /tratamientos` y `GET /tratamientos/:id` (`tratamientos.ver`) · `BACKEND/src/services/tratamiento.service.js`, `BACKEND/src/controllers/tratamiento.controller.js`, `BACKEND/src/routes/tratamiento.routes.js` · FR-006

### US3: Cambiar el estado de un tratamiento (HU-52 · P1)

- [X] T014 [P] [US3] Pruebas unitarias de `cambiarEstado` y `exigirActivo` · `BACKEND/tests/unit/tratamiento.service.test.js` · RF-TRT-04
  - Inactivar y activar.
  - Mismo estado → 409.
  - Estado inválido → 422.
  - `exigirActivo`: activo → lo devuelve; inactivo → 409 `TRATAMIENTO_INACTIVO`; inexistente → 404 (RN-12, SC-002).
- [X] T015 [P] [US3] Pruebas de integración de los escenarios 1–2 (desactivar y luego `estado=ACTIVO` en el listado; activar) · `BACKEND/tests/integration/tratamientos.api.test.js` · HU-52
- [X] T016 [US3] `tratamiento.service.cambiarEstado` y `exigirActivo` + controlador + `PATCH /tratamientos/:id/estado` (`tratamientos.cambiar_estado`) · `BACKEND/src/services/tratamiento.service.js`, `BACKEND/src/controllers/tratamiento.controller.js`, `BACKEND/src/routes/tratamiento.routes.js` · FR-004

---

## Fase 3: Historias P2 y P3

### US2: Editar un tratamiento (HU-51 · P2)

- [X] T017 [P] [US2] Pruebas unitarias de `actualizar` · `BACKEND/tests/unit/tratamiento.service.test.js` · RF-TRT-03
  - Éxito con la versión leída.
  - Versión vieja → 409 `DATOS_DESACTUALIZADOS`.
  - Sin `updatedAt` → 422.
  - Precio < 1.000 → 422.
  - Nombre de otro tratamiento → 409; el mismo nombre propio → ok.
- [X] T018 [P] [US2] Pruebas de integración · `BACKEND/tests/integration/tratamientos.api.test.js` · HU-51
  - Escenario 1: `GET /:id` precarga y `PUT` responde 200.
  - Escenario 2: precio < 1.000 → 422 y nombre duplicado → 409.
  - Dos PUT con la misma versión → 409.
  - 404 e `:id` inválido → 422.
- [X] T019 [US2] `tratamiento.service.actualizar` + controlador + `PUT /tratamientos/:id` (`tratamientos.editar`) · `BACKEND/src/services/tratamiento.service.js`, `BACKEND/src/controllers/tratamiento.controller.js`, `BACKEND/src/routes/tratamiento.routes.js` · FR-003

### US6: Buscar tratamientos (HU-55 · P2)

- [X] T020 [P] [US6] Pruebas de integración · `BACKEND/tests/integration/tratamientos.api.test.js` · RF-TRT-07
  - Escenario 1: `?q=resina&precioMax=200000` devuelve las resinas.
  - `precioMin` solo.
  - Rango vacío → `[]`.
  - `precioMin` > `precioMax` → 422; precio no numérico → 422.
  - Comodines literales.
- [X] T021 [US6] Filtros de precio en `tratamiento.model` y su validación en `tratamiento.service.listar` · `BACKEND/src/models/tratamiento.model.js`, `BACKEND/src/services/tratamiento.service.js` · FR-007

### US4: Eliminar un tratamiento (HU-53 · P3)

- [X] T022 [P] [US4] Pruebas unitarias de `eliminar` · `BACKEND/tests/unit/tratamiento.service.test.js` · RF-TRT-05
  - Sin uso → elimina.
  - Con un verificador falso de `citas` → 409 `TRATAMIENTO_EN_USO` con `sugerencia: 'desactivar'` (RN-13).
  - Inexistente → 404.
- [X] T023 [P] [US4] Pruebas de integración · `BACKEND/tests/integration/tratamientos.api.test.js` · HU-53
  - Escenario 1: un tratamiento nunca usado → 200 y desaparece.
  - Escenario 2: con un verificador de uso registrado en la prueba → 409 y sigue existiendo.
  - El recepcionista → 403.
- [X] T024 [US4] `tratamiento.service.eliminar` + controlador + `DELETE /tratamientos/:id` (`tratamientos.eliminar`) · `BACKEND/src/services/tratamiento.service.js`, `BACKEND/src/controllers/tratamiento.controller.js`, `BACKEND/src/routes/tratamiento.routes.js` · FR-005

---

## Fase 4: Cierre y verificación

- [X] T025 Eliminar `legacy/services/servicio.js` y `legacy/models/Servicio.js` y actualizar `legacy/README.md` · `BACKEND/legacy/` · R-08
- [X] T026 Agregar a Postman la carpeta «007 - Tratamientos», con éxito y errores 401/403/404/409/422 de cada historia, y correr `npm run test:postman` sin fallos · `BACKEND/scripts/generar-postman.js`, `postman/` · C8
- [X] T027 [P] Agregar al README los endpoints de tratamientos y anotar `exigirActivo` y `usos` para las specs 008 y 010 · `README.md`
- [X] T028 [P] Ejecutar `quickstart.md` contra el servidor real y `dentalcare_dev` · `specs/007-tratamientos/quickstart.md`
- [X] T029 `npm run test:coverage` en verde; RN-12 y RN-13 con caso de éxito y de rechazo · `BACKEND/`
- [X] T030 `/speckit.analyze`: FR-001..007 con tarea y prueba; escenarios HU-50..55; sin SQL fuera de `models/` · `specs/007-tratamientos/`
- [X] T031 Abrir el PR `feature/007-tratamientos` → `develop` con la trazabilidad HU/RF **cuando se fusione el PR #3** (research R-09), para que solo muestre los commits de la 007 · GitHub · **Hecho: PR #7 fusionado en `develop`; `develop` → `main` en el PR #13 (2026-12-02 UTC)**

---

## Dependencias y orden

```
Fase 1 (T001–T008) ──> US1 ──> US5 ──> US3   (MVP P1)
                         └──> US2, US6 (requiere US5), US4  ──> Fase 4
```

- **Verificadores**: T004 → T005 → T022 (el verificador falso usa la fábrica).
- **Servicio**: Las tareas de `tratamiento.service.js` van en serie (mismo archivo).

## Cobertura FR → tareas

| FR | Tareas | | FR | Tareas |
|---|---|---|---|---|
| FR-001 | T001, T009–T011 | | FR-005 | T022–T024 |
| FR-002 | T009–T011 | | FR-006 | T012–T013 |
| FR-003 | T017–T019 | | FR-007 | T020–T021 |
| FR-004 | T014–T016 | | RN-12 / SC-002 | T001, T009, T014, T017 |
| RN-13 | T004–T005, T022–T023 | | | |

## Resultado de la verificación (2026-11-28)

- **Jest** (T029): 310 pruebas en verde. Las de las specs 001, 002 y 003 siguen intactas, también las de pendientes después de extraer la fábrica.
- **Cobertura**: `tratamiento.service`, `tratamiento.model`, controlador, rutas y `registro-verificadores` al 100 % de líneas. El global de `src/` es 96 %.
- **Newman** (T026): La colección tiene 141 peticiones (001: 45, 002: 45, 003: 26, 007: 25) y pasa con 494 aserciones y 0 fallos.
  - El 409 `TRATAMIENTO_EN_USO` necesita citas o cobros, así que por ahora solo lo cubre Jest con un verificador simulado.
- **Guía rápida** (T028): Los 7 casos de `quickstart.md` se verificaron contra el servidor real y `dentalcare_dev`, con login real del administrador y del recepcionista.
- **Análisis de consistencia** (T030):
  - FR-001..007, RN-12, RN-13 y SC-002 tienen tarea **y** prueba con su ID en el nombre.
  - Los 12 escenarios de HU-50..HU-55 tienen prueba.
  - No hay SQL fuera de `models/` ni referencias a la tabla v2 `SERVICIO`.
- **Constitución**: Sin excepciones nuevas.
- **T031 (PR)**: En espera hasta que el equipo fusione el PR #3 en `develop` (research R-09).
