# Tareas: Gestión de usuarios

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/usuarios.api.md](contracts/usuarios.api.md)
**Rama**: `feature/002-gestion-usuarios`

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[P]**: Se puede hacer en paralelo.
- **[US#]**: Historia de la spec (US1 = HU-11 … US9 = HU-19).
- **Pruebas primero**: Dentro de cada historia, las pruebas se escriben antes y deben fallar al principio. El nombre de cada prueba incluye su ID (`HU-11`, `RN-26`, `FR-013`…).
- **Marcado**: Al terminar una tarea se marca `[X]`.

---

## Fase 1: Preparación

- [X] T001 Mover el código v2 que no se ha reescrito a `BACKEND/legacy/{services,models}` y crear `legacy/README.md` con la spec que reescribe cada archivo. Eliminar `services/usuario.js`, `services/personal.js`, `models/Usuario.js` y `models/Personal.js`. Comprobar que `src/` no tiene `require` rotos y que las 123 pruebas siguen pasando · `BACKEND/legacy/` · research R-12
- [X] T002 [P] Llevar el generador de la colección Postman al repositorio (`BACKEND/scripts/generar-postman.js`) y agregar el script `npm run postman:generar`, para que la colección sea reproducible y cada spec agregue su carpeta · `BACKEND/scripts/generar-postman.js`, `BACKEND/package.json` · C8

## Fase 2: Base (bloquea todas las historias)

### Base de datos

- [X] T003 Redefinir `USUARIO` en `schema.sql` según data-model.md: datos personales, UNIQUE en correo, documento y celular, CHECK de celular y ENUM `tipo_documento` · `schema.sql` · RN-04, FR-001
- [X] T004 Actualizar la semilla · `seed.sql` · R-02
  - 6 usuarios con sus datos personales (1 INACTIVO para la demo de HU-17).
  - RECEPCIONISTA recibe `usuarios.ver`, `usuarios.editar` y `usuarios.cambiar_estado`.
- [X] T005 [P] Registrar en `CAMBIOS.md` la nueva USUARIO, el retiro de PERSONAL, los permisos de recepción y el cambio del contrato 001 · `CAMBIOS.md`

### Ajustes a la spec 001 por el cambio de USUARIO

- [X] T006 `usuario.model.buscarSesion` y `rol.model.listarUsuarios` pasan de `email` a `correo` (+ `nombre`, `apellido`). Ajustar las pruebas y el contrato de la spec 001 y la colección Postman, que debe seguir en verde · `BACKEND/src/models/*.js`, `specs/001-roles-permisos/contracts/` · research R-01

### Utilidades, modelos y servicios base

- [X] T007 [P] Agregar al `Validador` las reglas `contrasena(campo, valor)` (8–30 caracteres, una mayúscula y un número) y `documento(campo, valor)` (5–13 alfanuméricos) · `BACKEND/src/utils/validacion.js` · R-07
- [X] T008 [P] Ampliar `usuario.model.js`; todas las funciones aceptan el ejecutor `db|tx` y ninguna lectura selecciona `contrasena_hash` · `BACKEND/src/models/usuario.model.js`
  - `listar`, `contar` (filtros `q`, `rol`, `estado`).
  - `buscarPorId`.
  - `buscarDuplicados`.
  - `crear`.
  - `actualizarConVersion`.
  - `cambiarEstado`.
  - `eliminar`.
  - `bloquearAdministradoresActivos(tx)` (`FOR UPDATE`).
  - `listarParaReporte`.
- [X] T009 [P] Pruebas unitarias del punto de extensión: sin verificadores → `[]`; con un verificador falso → lo devuelve; no se puede registrar dos veces el mismo tipo · `BACKEND/tests/unit/pendientes.service.test.js` · RN-05, R-05
- [X] T010 Crear `pendientes.service.js` con `registrarVerificador(tipo, fn)` y `buscar(idUsuario)` · `BACKEND/src/services/pendientes.service.js` · R-05
- [X] T011 Crear el esqueleto de `usuario.service.js` · `BACKEND/src/services/usuario.service.js` · R-03, R-04
  - `obtenerPorId` (404 `USUARIO_NO_EXISTE`).
  - Ayudante privado de RN-26 (actor sin `roles.editar` → 403).
  - Ayudante privado de RN-27 (en una transacción con `FOR UPDATE` → 409 `ULTIMO_ADMINISTRADOR`).
- [X] T012 Crear `usuario.routes.js` (con `/me` antes de `/:id`) y `reporte.routes.js` con `autenticar`, y registrar `/usuarios` y `/reportes` · `BACKEND/src/routes/` · R-11

**Punto de control**: `npm test` y `npm run test:postman` en verde (spec 001 intacta con la nueva USUARIO).

---

## Fase 3: Historias P1 (MVP) 🎯

### US1: Registrar un usuario (HU-11 · P1)

- [X] T013 [P] [US1] Pruebas unitarias de `crear` · `BACKEND/tests/unit/usuario.service.test.js` · RF-USR-01, RF-USR-02
  - Éxito: guarda el hash bcrypt, el correo en minúsculas y el estado ACTIVO, y no devuelve el hash.
  - Duplicados de correo, celular y documento → 409 `DUPLICADO` con el campo en `details` (RN-04).
  - Sin rol, rol inexistente o rol inactivo → 422.
  - Contraseña débil → 422.
  - Crear un ADMINISTRADOR sin `roles.editar` → 403 (RN-26, FR-013).
- [X] T014 [P] [US1] Pruebas de integración de los escenarios 1–3, más el 403 del recepcionista (sin `usuarios.crear`) · `BACKEND/tests/integration/usuarios.api.test.js` · HU-11
- [X] T015 [US1] `usuario.service.crear` (validación, duplicados, RN-26, bcrypt) · `BACKEND/src/services/usuario.service.js` · FR-001, FR-002
- [X] T016 [US1] `usuario.controller.crear` (201) y `POST /usuarios` con `autorizar('usuarios.crear')` · `BACKEND/src/controllers/usuario.controller.js`, `BACKEND/src/routes/usuario.routes.js`

### US2: Listar usuarios (HU-12 · P1)

- [X] T017 [P] [US2] Pruebas de integración · `BACKEND/tests/integration/usuarios.api.test.js` · RF-USR-03
  - Columnas del escenario 1.
  - Sin hash.
  - Paginación y `meta`.
  - Inactivos con su estado.
  - El recepcionista sí puede listar.
- [X] T018 [US2] `usuario.service.listar` + controlador + `GET /usuarios` (`usuarios.ver`) · `BACKEND/src/services/usuario.service.js`, `BACKEND/src/controllers/usuario.controller.js`, `BACKEND/src/routes/usuario.routes.js` · FR-003

### US6: Cambiar el estado de un usuario (HU-16 · P1)

- [X] T019 [P] [US6] Pruebas unitarias de `cambiarEstado` · `BACKEND/tests/unit/usuario.service.test.js` · RF-USR-08, RF-USR-09
  - Inactivar.
  - Activar.
  - Mismo estado → 409.
  - Rol inactivo al activar → 409 `ROL_INACTIVO`.
  - Administrador sin `roles.editar` → 403 (RN-26).
  - Último administrador → 409 (RN-27, FR-014).
  - Verificador falso de `citas_futuras` → 409 `CITAS_POR_REASIGNAR` (HU-16 esc. 3).
- [X] T020 [P] [US6] Pruebas de integración de los escenarios 1–2 · `BACKEND/tests/integration/usuarios.api.test.js` · HU-16
  - FR-009: el usuario inactivado recibe 401 en su siguiente petición y lo recupera al reactivarse.
  - RN-27 sobre el único administrador.
- [X] T021 [US6] `usuario.service.cambiarEstado` (transacción con `FOR UPDATE` cuando el usuario es administrador) · `BACKEND/src/services/usuario.service.js` · FR-008, FR-014
- [X] T022 [US6] Controlador y `PATCH /usuarios/:id/estado` (`usuarios.cambiar_estado`) · `BACKEND/src/controllers/usuario.controller.js`, `BACKEND/src/routes/usuario.routes.js`

**Punto de control del MVP**: US1, US2 y US6 en verde.

---

## Fase 4: Historias P2

### US3: Buscar usuarios (HU-13 · P2)

- [X] T023 [P] [US3] Pruebas de integración · `BACKEND/tests/integration/usuarios.api.test.js` · RF-USR-04
  - Escenario 1: `?q=1036` devuelve solo los 2 pacientes.
  - Búsqueda por correo, celular y nombre de rol.
  - Filtros `rol` y `estado`.
  - Escenario 2: sin coincidencias → `[]`.
  - Comodines literales.
- [X] T024 [US3] Filtros `q`, `rol` y `estado` en `usuario.model.listar`/`contar` · `BACKEND/src/models/usuario.model.js` · FR-004

### US4: Ver el detalle de un usuario (HU-14 · P2)

- [X] T025 [P] [US4] Pruebas de integración · `BACKEND/tests/integration/usuarios.api.test.js` · RF-USR-05
  - Escenario 1: todos los datos sin hash.
  - Escenario 2: 404 con mensaje claro.
  - 422 para un `:id` inválido.
- [X] T026 [US4] Controlador y `GET /usuarios/:id` (`usuarios.ver`) · `BACKEND/src/controllers/usuario.controller.js`, `BACKEND/src/routes/usuario.routes.js` · FR-005

### US5: Editar un usuario (HU-15 · P2)

- [X] T027 [P] [US5] Pruebas unitarias de `actualizar` · `BACKEND/tests/unit/usuario.service.test.js` · RF-USR-06, RF-USR-07
  - Éxito.
  - Usuario inactivo → 409 `USUARIO_INACTIVO`.
  - Duplicado → 409.
  - Campo vacío → 422.
  - `updatedAt` viejo → 409 `DATOS_DESACTUALIZADOS`.
  - Cambio de rol sin `roles.editar` → 403 (RN-26).
  - Quitarle el rol al último administrador → 409 (RN-27).
- [X] T028 [P] [US5] Pruebas de integración de los escenarios 1–4 · `BACKEND/tests/integration/usuarios.api.test.js` · HU-15
- [X] T029 [US5] `usuario.service.actualizar` · `BACKEND/src/services/usuario.service.js` · FR-006, FR-007, FR-013, FR-014
- [X] T030 [US5] Controlador y `PUT /usuarios/:id` (`usuarios.editar`) · `BACKEND/src/controllers/usuario.controller.js`, `BACKEND/src/routes/usuario.routes.js`

### US8: Ver y editar mi información (HU-18 · P2)

- [X] T031 [P] [US8] Pruebas de integración · `BACKEND/tests/integration/usuarios.api.test.js` · RF-USR-11
  - Escenario 1: el paciente ve sus datos.
  - Escenario 2: edita su celular y dirección; `idRol` y `estado` se ignoran.
  - Escenario 3: campo vacío → 422.
  - Sin permisos `usuarios.*` sigue pudiendo.
- [X] T032 [US8] `usuario.service.obtenerPerfil` y `actualizarPerfil` + controlador + `GET` y `PUT /usuarios/me` (solo autenticado) · `BACKEND/src/services/usuario.service.js`, `BACKEND/src/controllers/usuario.controller.js`, `BACKEND/src/routes/usuario.routes.js` · FR-011

---

## Fase 5: Historias P3

### US7: Eliminar un usuario (HU-17 · P3)

- [X] T033 [P] [US7] Pruebas unitarias de `eliminar` · `BACKEND/tests/unit/usuario.service.test.js` · RF-USR-10
  - Inactivo sin pendientes → ok.
  - Activo → 409 `USUARIO_ACTIVO`.
  - Con pendientes (verificador falso) → 409 `USUARIO_CON_PENDIENTES` (RN-05).
  - Administrador sin `roles.editar` → 403 (RN-26).
- [X] T034 [P] [US7] Pruebas de integración de los escenarios 1–2 · `BACKEND/tests/integration/usuarios.api.test.js` · HU-17
  - `DELETE /usuarios/4` → 200.
  - `DELETE /usuarios/2` → 409.
  - El recepcionista → 403.
- [X] T035 [US7] `usuario.service.eliminar` + controlador + `DELETE /usuarios/:id` (`usuarios.eliminar`) · `BACKEND/src/services/usuario.service.js`, `BACKEND/src/controllers/usuario.controller.js`, `BACKEND/src/routes/usuario.routes.js` · FR-010

### US9: Generar el reporte de usuarios (HU-19 · P3)

- [X] T036 [P] [US9] Pruebas unitarias · `BACKEND/tests/unit/reporte.service.test.js`, `BACKEND/tests/unit/csv.test.js` · RF-USR-12
  - `csv.js`: BOM, separador `;` y escape de `;`, comillas y saltos de línea.
  - `reporte.service`: totales por estado y por rol.
  - `formato=pdf` → 422 `FORMATO_NO_SOPORTADO`.
- [X] T037 [P] [US9] Pruebas de integración · `BACKEND/tests/integration/reportes.api.test.js` · HU-19
  - Escenario 1 en JSON (filtro por rol y totales) y en CSV (dentro del sobre C3).
  - El recepcionista → 403.
- [X] T038 [US9] `utils/csv.js`, `reporte.service.js`, `reporte.controller.js` y `GET /reportes/usuarios` (`usuarios.ver` + `usuarios.crear`) · `BACKEND/src/utils/csv.js`, `BACKEND/src/services/reporte.service.js`, `BACKEND/src/controllers/reporte.controller.js`, `BACKEND/src/routes/reporte.routes.js` · FR-012

---

## Fase 6: Cierre y verificación

- [X] T039 Agregar a la colección Postman la carpeta «002 - Usuarios», con éxito y errores 401/403/404/409/422 de cada historia, y correr `npm run test:postman` sin fallos · `postman/`, `BACKEND/scripts/generar-postman.js` · C8
- [X] T040 [P] Actualizar el README: endpoints de usuarios y reportes, `/usuarios/me` y CSV dentro de C3 · `README.md`
- [X] T041 [P] Ejecutar `quickstart.md` contra el servidor real y `dentalcare_dev` · `specs/002-gestion-usuarios/quickstart.md`
- [X] T042 `npm run test:coverage` en verde; RN-04, RN-05, RN-26 y RN-27 con caso de éxito y de rechazo · `BACKEND/`
- [X] T043 `/speckit.analyze`: FR-001..014 y RN con tarea y prueba; escenarios HU-11..HU-19; sin SQL fuera de `models/`; sin `contrasena_hash` en ninguna respuesta · `specs/002-gestion-usuarios/`
- [X] T044 Abrir el PR `feature/002-gestion-usuarios` → `develop` con la trazabilidad HU/RF y hacer el merge · GitHub

---

## Dependencias y orden

```
Fase 1 (T001–T002) ──> Fase 2 (T003–T012) ──> US1 ──> US2 ──> US6           (MVP P1)
                                                └──> US3 (requiere US2), US4, US5, US8   (P2)
                                                └──> US7, US9                            (P3)
                                                                  └──> Fase 6
```

- **Base de datos y spec 001**: T003 → T004 → T006, porque la spec 001 debe quedar verde con la nueva USUARIO antes de seguir.
- **Servicios base**:
  - T008 → T011.
  - T009 → T010.
  - T010 → T019 y T033 (los verificadores falsos dependen del punto de extensión).
- **Servicio de usuario**: Las tareas de `usuario.service.js` van en serie (mismo archivo).

## Cobertura FR → tareas

| FR | Tareas | | FR | Tareas |
|---|---|---|---|---|
| FR-001 | T003, T013–T016 | | FR-008 | T019–T022 |
| FR-002 | T013–T015 | | FR-009 | T020 (vía `autenticar`, spec 001) |
| FR-003 | T017–T018 | | FR-010 | T033–T035 |
| FR-004 | T023–T024 | | FR-011 | T031–T032 |
| FR-005 | T025–T026 | | FR-012 | T036–T038 |
| FR-006 | T027–T030 | | FR-013 (RN-26) | T011, T013, T019, T027, T033 |
| FR-007 | T027–T029 | | FR-014 (RN-27) | T011, T019–T021, T027 |
| RN-04 | T003, T013, T027 | | RN-05 | T009, T033 |

## Resultado de la verificación (2026-11-28)

- **Jest** (T042): 212 pruebas en verde (unitarias + integración contra MySQL 8.0.36).
- **Cobertura del código de la spec**: Servicios de usuario, reporte y pendientes, `usuario.model`, `csv.js` y controladores al 100 % de líneas. El global de `src/` es 93 %.
- **Newman** (T039): La colección tiene 90 peticiones (45 de la 001 y 45 de la 002) y pasa con 307 aserciones y 0 fallos.
  - La carpeta 002 cubre los códigos 200, 201, 401, 403, 404, 409 y 422 en las 9 historias.
  - Además cierra en Postman el 409 `ROL_CON_USUARIOS` de la spec 001.
- **Guía rápida** (T041): Los 8 casos de `quickstart.md` se verificaron contra el servidor real y `dentalcare_dev`.
- **Análisis de consistencia** (T043):
  - FR-001..014 y las reglas RN-04, RN-05, RN-26 y RN-27 tienen tarea **y** prueba con su ID en el nombre.
  - Los 21 escenarios de HU-11..HU-19 tienen prueba.
  - No hay SQL fuera de `models/`. Se corrigió un falso positivo: la palabra «UPDATE» aparecía en un comentario.
  - `contrasena_hash` solo aparece en `usuario.model` y ninguna lectura la selecciona.
- **Constitución**: Sin excepciones nuevas.
