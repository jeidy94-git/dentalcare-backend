# Tareas: Roles y permisos

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/roles-permisos.api.md](contracts/roles-permisos.api.md)
**Rama**: `feature/001-roles-permisos`

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[P]**: Se puede hacer en paralelo (archivo distinto, sin dependencia pendiente).
- **[US#]**: Historia de la spec (US1 = HU-01 … US10 = HU-10).
- **Rutas**: Relativas a la raíz del repositorio.
- **Marcado**: Al terminar una tarea se marca `[X]`, como hace `/speckit.implement`.

**Pruebas primero (constitución VI)**: Dentro de cada historia, las pruebas se escriben antes de la implementación y deben **fallar** al principio. El nombre de cada prueba incluye su ID (`HU-01`, `RN-02`, `FR-004`…).

**Commits**: Uno por tarea o grupo cerrado, con el formato `feat(roles): <descripción> [HU-xx][RF-ROL-yy]`.

---

## Fase 1: Preparación (infraestructura de pruebas)

- [X] T001 Dividir Jest en los proyectos `unit` e `integration` y agregar los scripts `test:unit` y `test:integration` · `BACKEND/package.json`
- [X] T002 [P] Helper que crea `dentalcare_test` si no existe y la recarga con `schema.sql` + `seed.sql` (conexión `multipleStatements` solo para pruebas); `globalSetup` del proyecto `integration` · `BACKEND/tests/helpers/baseDatos.js`
- [X] T003 [P] Helper `firmarToken(idUsuario, opciones)` y `tokenVencido()` para las pruebas · `BACKEND/tests/helpers/token.js`
- [X] T004 [P] Helper `esperarContratoC3(body)`, sacado de `tests/app.test.js` para reutilizarlo · `BACKEND/tests/helpers/contrato.js`

## Fase 2: Base (bloquea todas las historias)

**Punto de control**: Al terminar esta fase, `npm test` pasa y cualquier ruta protegida responde 401/403 con el sobre C3.

### Base de datos

- [X] T005 Hacer `schema.sql` idempotente: quitar `CREATE DATABASE`/`USE`, agregar `FOREIGN_KEY_CHECKS=0` y `DROP TABLE IF EXISTS` en orden inverso. Crear `ROL`, `PERMISO`, `ROL_PERMISO` y `USUARIO` según data-model.md · `schema.sql` · RN-01, RN-02
- [X] T006 Semilla con 5 roles (4 base + AUXILIAR), 52 permisos (R-01), la asignación ROL_PERMISO de R-02 y 5 usuarios (al menos 1 por rol) · `seed.sql`
- [X] T007 [P] Registrar la entrada de la spec 001 (catálogo `modulo.accion`, `es_base`, `updated_at(3)`, origen `SRS/dentalCareBd.sql`) · `CAMBIOS.md`

### Utilidades y modelos (SQL)

- [X] T008 [P] Agregar al `Validador` las reglas `idPositivo(campo, valor)` y `fechaHoraIso(campo, valor)` (para `updatedAt`) · `BACKEND/src/utils/validacion.js`
- [X] T009 [P] `usuario.model.js` con `buscarSesion(idUsuario)`, que devuelve usuario + rol con sus estados · `BACKEND/src/models/usuario.model.js`
- [X] T010 [P] `permiso.model.js` con estas funciones; todas aceptan el ejecutor `db|tx` · `BACKEND/src/models/permiso.model.js`
  - `listarCatalogo`
  - `buscarPorIds`
  - `listarPorRol`
  - `nombresPorRol`
  - `reemplazarDeRol`
  - `quitarDeRol`
  - `contarDeRol`
- [X] T011 [P] `rol.model.js` con estas funciones; todas aceptan el ejecutor `db|tx` · `BACKEND/src/models/rol.model.js`
  - `listar`, `contar`
  - `buscarPorId`, `buscarPorNombre(nombre, excluirId)`, `idPorNombre`
  - `crear`
  - `actualizarConVersion(id, datos, updatedAt)`, que devuelve `affectedRows`
  - `tocar`
  - `cambiarEstado`
  - `eliminar`
  - `contarUsuarios`, que devuelve `{ total, activos }`
  - `listarUsuarios`
  - `inactivarUsuarios`

### Seguridad transversal

- [X] T012 [P] Pruebas unitarias de `autorizar`: con permiso pasa; sin permiso → 403 `SIN_PERMISO` · `BACKEND/tests/unit/autorizar.test.js` · RNF-SEG-04
- [X] T013 [P] Pruebas de integración de seguridad, todas con sobre C3 · `BACKEND/tests/integration/seguridad.api.test.js` · RNF-SEG-04, SC-002
  - Sin token → 401 `TOKEN_REQUERIDO`.
  - Token mal firmado → 401 `TOKEN_INVALIDO`.
  - Token vencido → 401 `TOKEN_VENCIDO`.
  - Usuario inactivo → 401 `SESION_INVALIDA`.
  - Paciente sin `roles.crear` → 403 (en una ruta de prueba con los middlewares reales; contra `POST /roles` se verifica de nuevo en T020).
  - FR-016: un permiso retirado en la BD se pierde en la siguiente petición, con el mismo token.
- [X] T014 Middleware `autenticar`: Bearer + `jwt.verify` + `usuario.model.buscarSesion` + `permiso.model.nombresPorRol`, guardado en `req.usuario.permisos` (un `Set`) · `BACKEND/src/middlewares/autenticar.js` · R-04
- [X] T015 Middleware `autorizar(...permisos)` · `BACKEND/src/middlewares/autorizar.js` · R-04

### Servicios, rutas y limpieza del código anterior

- [X] T016 `permiso.service.js` (catálogo agrupado por módulo, `nombresPorRol`). Actualizar el `require` en `acceso.js` y borrar `services/permiso.js` · `BACKEND/src/services/permiso.service.js`
- [X] T017 Crear el esqueleto de `rol.service.js` · `BACKEND/src/services/rol.service.js`
  - Incluye `obtenerPorId` (404 `ROL_NO_EXISTE`), `idPorNombre` y la exportación de `ROLES_BASE`.
  - Actualizar los `require` en `acceso.js` y `especialista.js`.
  - Borrar `services/rol.js`, `models/Rol.js`, `models/Permiso.js` y `models/RolPermiso.js`.
  - Comprobar con `grep` que no queda ninguna referencia.
- [X] T018 Crear `rol.routes.js` y `permiso.routes.js` con `autenticar` aplicado a todo el enrutador, y registrarlos en `/roles` y `/permisos` · `BACKEND/src/routes/index.js`

---

## Fase 3: Historias P1 (MVP) 🎯

### US1: Registrar un rol (HU-01 · P1)

**Objetivo**: `POST /roles` crea el rol con sus permisos.
**Prueba independiente**: `POST /api/v1/roles` cumple los escenarios 1–3.

- [X] T019 [P] [US1] Pruebas unitarias de `crear` · `BACKEND/tests/unit/rol.service.test.js` · RF-ROL-01, RF-ROL-02, RF-ROL-15
  - Éxito.
  - Nombre duplicado → 409 `ROL_DUPLICADO` (RN-02).
  - Sin permisos → 422 (RN-02, FR-015).
  - Nombre vacío o de más de 40 caracteres → 422.
  - Permiso inexistente → 422 `PERMISO_NO_EXISTE`.
- [X] T020 [P] [US1] Pruebas de integración del escenario 1 (201 con detalle), escenario 2 (409) y escenario 3 (422 con `details` por campo) · `BACKEND/tests/integration/roles.api.test.js` · HU-01
- [X] T021 [US1] `rol.service.crear` en una transacción (ROL + ROL_PERMISO) · `BACKEND/src/services/rol.service.js` · FR-001, FR-002
- [X] T022 [US1] `rol.controller.crear` (201) y la ruta `POST /` con `autorizar('roles.crear')` · `BACKEND/src/controllers/rol.controller.js`, `BACKEND/src/routes/rol.routes.js`

### US2: Editar un rol (HU-02 · P1)

**Objetivo**: Formulario precargado y edición con bloqueo optimista.
**Prueba independiente**: `GET /api/v1/roles/:id` y `PUT /api/v1/roles/:id` cumplen los escenarios 1–4.

- [X] T023 [P] [US2] Pruebas unitarias de `actualizar` · `BACKEND/tests/unit/rol.service.test.js` · RF-ROL-03, RF-ROL-04, RF-ROL-05
  - Éxito.
  - `updatedAt` distinto → 409 `DATOS_DESACTUALIZADOS` (FR-004).
  - `updatedAt` faltante → 422.
  - Renombrar un rol base → 409 `ROL_BASE` (RN-01).
  - Rol inactivo → 409 `ROL_INACTIVO`.
  - Nombre duplicado → 409.
  - Campo vacío → 422.
  - `permisos` sin `roles.editar` en ADMINISTRADOR → 409 `PERMISO_PROTEGIDO` (RN-25).
- [X] T024 [P] [US2] Pruebas de integración de los escenarios 1–4 · `BACKEND/tests/integration/roles.api.test.js` · HU-02
  - Escenario 1: `GET` devuelve datos, permisos y `updatedAt`.
  - Escenario 2: 200 con un `updatedAt` nuevo.
  - Escenario 3: dos `PUT` con el mismo `updatedAt`; el segundo → 409.
  - Escenario 4: 422 y 409.
- [X] T025 [US2] `rol.service.obtenerDetalle` (rol + usuarios + `totalUsuariosActivos` + módulos) y `actualizar` (`UPDATE … WHERE updated_at = ?` atómico + reemplazo opcional de permisos en una transacción) · `BACKEND/src/services/rol.service.js` · FR-003, FR-004, FR-005
- [X] T026 [US2] Controladores `obtener` y `actualizar`, y las rutas `GET /:id` (`roles.ver`) y `PUT /:id` (`roles.editar`) · `BACKEND/src/controllers/rol.controller.js`, `BACKEND/src/routes/rol.routes.js`

### US6: Cambiar el estado de un rol (HU-06 · P1)

**Objetivo**: Activar o inactivar un rol; al inactivarlo se inactivan sus usuarios.
**Prueba independiente**: `PATCH /api/v1/roles/:id/estado` cumple los escenarios 1–3.

- [X] T027 [P] [US6] Pruebas unitarias de `cambiarEstado` · `BACKEND/tests/unit/rol.service.test.js` · RF-ROL-09, RF-ROL-10, RF-ROL-11
  - Inactivar un rol con 3 usuarios activos → `usuariosInactivados: 3` (RN-03).
  - Activar no reactiva a los usuarios.
  - Rol base → 409 `ROL_BASE` (RN-01, FR-011).
  - Mismo estado → 409 `MISMO_ESTADO`.
  - Estado inválido → 422.
- [X] T028 [P] [US6] Pruebas de integración de los escenarios 1–3 (verificar en la BD que los usuarios del rol quedaron `INACTIVO`) · `BACKEND/tests/integration/roles.api.test.js` · HU-06
- [X] T029 [US6] `rol.service.cambiarEstado` en una transacción (ROL + USUARIO) · `BACKEND/src/services/rol.service.js` · FR-009, FR-010, FR-011
- [X] T030 [US6] Controlador y ruta `PATCH /:id/estado` con `autorizar('roles.cambiar_estado')` · `BACKEND/src/controllers/rol.controller.js`, `BACKEND/src/routes/rol.routes.js`

### US8: Asignar permisos a un rol (HU-08 · P1)

**Objetivo**: Ver el catálogo agrupado y reemplazar los permisos del rol.
**Prueba independiente**: `GET /api/v1/permisos` y `PUT /api/v1/roles/:id/permisos` cumplen los escenarios 1–3.

- [X] T031 [P] [US8] Pruebas unitarias de `reemplazarPermisos` · `BACKEND/tests/unit/rol.service.test.js` y `permiso.service.test.js` · RF-ROL-14, RF-ROL-15
  - Éxito con `citas.ver` + `citas.crear`.
  - Lista vacía → 422 (RN-02).
  - Id inexistente → 422.
  - Rol inactivo → 409.
  - ADMINISTRADOR sin algún `roles.*` → 409 `PERMISO_PROTEGIDO` (RN-25, FR-019).
  - Además, prueba del agrupado por módulo de `permiso.service`.
- [X] T032 [P] [US8] Pruebas de integración · `BACKEND/tests/integration/permisos.api.test.js` · HU-08
  - Escenario 1: 52 permisos agrupados.
  - Escenario 2: quedan exactamente `citas.ver` y `citas.crear`.
  - Escenario 3: 422.
- [X] T033 [US8] `rol.service.reemplazarPermisos` (transacción: borrar + insertar + `tocar` el rol; `updatedAt` opcional) · `BACKEND/src/services/rol.service.js` · FR-014, FR-015
- [X] T034 [US8] `permiso.controller.listar` + `GET /permisos` (`roles.ver`); `rol.controller.reemplazarPermisos` + `PUT /:id/permisos` (`roles.editar`) · `BACKEND/src/controllers/*.controller.js`, `BACKEND/src/routes/*.routes.js`

**Punto de control del MVP**: US1, US2, US6 y US8 en verde. Se puede hacer una demo de crear, editar, activar/inactivar y asignar permisos.

---

## Fase 4: Historias P2

### US3: Listar roles (HU-03 · P2)

- [X] T035 [P] [US3] Pruebas de integración · `BACKEND/tests/integration/roles.api.test.js` · RF-ROL-06
  - Paginación `page`/`limit` (por defecto 10, máximo 100).
  - `meta.total`.
  - `totalUsuarios` y `estado` en cada fila.
- [X] T036 [US3] `rol.service.listar` + controlador + ruta `GET /` (`roles.ver`) · `BACKEND/src/services/rol.service.js`, `BACKEND/src/controllers/rol.controller.js`, `BACKEND/src/routes/rol.routes.js` · FR-006

### US5: Buscar roles (HU-05 · P2)

- [X] T037 [P] [US5] Pruebas de integración · `BACKEND/tests/integration/roles.api.test.js` · RF-ROL-08
  - Escenario 1: `?q=aux&estado=activo` devuelve solo AUXILIAR.
  - Escenario 2: sin coincidencias → 200, `data: []` y `meta.total: 0`.
  - `estado` inválido → 422.
- [X] T038 [US5] Filtros `q` (escapando `%` y `_`) y `estado` en `rol.model.listar`/`contar` · `BACKEND/src/models/rol.model.js` · FR-008

### US4: Ver el detalle de un rol (HU-04 · P2)

- [X] T039 [P] [US4] Pruebas de integración · `BACKEND/tests/integration/roles.api.test.js` · RF-ROL-07
  - Escenario 1: detalle con `usuarios` y `modulos`.
  - Escenario 2: id inexistente → 404 `ROL_NO_EXISTE`.
  - `:id` no numérico → 422.
- [X] T040 [US4] Validar `:id` con `idPositivo` en todos los controladores de rol · `BACKEND/src/controllers/rol.controller.js` · FR-007

### US7: Eliminar un rol (HU-07 · P2)

- [X] T041 [P] [US7] Pruebas unitarias de `eliminar` · `BACKEND/tests/unit/rol.service.test.js` · RF-ROL-12, RF-ROL-13
  - Sin usuarios → ok.
  - Con usuarios activos → 409 `ROL_CON_USUARIOS`.
  - Solo con usuarios inactivos → 409 (aclaración del PO).
  - Rol base → 409 (RN-01, RN-03).
- [X] T042 [P] [US7] Pruebas de integración · `BACKEND/tests/integration/roles.api.test.js` · HU-07
  - Escenario 1: `DELETE /roles/5` → 200 `{ eliminado: true }` y desaparece del listado.
  - Escenario 2: 409.
  - Escenario 3: 409.
- [X] T043 [US7] `rol.service.eliminar` + controlador + ruta `DELETE /:id` (`roles.eliminar`) · `BACKEND/src/services/rol.service.js`, `BACKEND/src/controllers/rol.controller.js`, `BACKEND/src/routes/rol.routes.js` · FR-012, FR-013

### US9: Retirar un permiso de un rol (HU-09 · P2)

- [X] T044 [P] [US9] Pruebas unitarias de `quitarPermiso` · `BACKEND/tests/unit/rol.service.test.js` · RF-ROL-16, RF-ROL-17
  - Éxito.
  - Último permiso → 409 `ULTIMO_PERMISO` (RN-02, FR-017).
  - No asignado → 404 `PERMISO_NO_ASIGNADO`.
  - Retirar `roles.ver` del ADMINISTRADOR → 409 `PERMISO_PROTEGIDO` (RN-25, FR-019).
- [X] T045 [P] [US9] Pruebas de integración · `BACKEND/tests/integration/permisos.api.test.js` · HU-09
  - Escenario 1: el usuario de ese rol recibe 403 **en su siguiente petición** (FR-016).
  - Escenario 2: 409.
- [X] T046 [US9] `rol.service.quitarPermiso` (y `tocar` el rol) + controlador + ruta `DELETE /:id/permisos/:idPermiso` (`roles.editar`) · `BACKEND/src/services/rol.service.js`, `BACKEND/src/controllers/rol.controller.js`, `BACKEND/src/routes/rol.routes.js` · FR-016, FR-017

### US10: Listar los permisos de un rol (HU-10 · P2)

- [X] T047 [P] [US10] Prueba de integración: `GET /roles/:id/permisos` agrupado por módulo, con `accion` y `nombre` · `BACKEND/tests/integration/permisos.api.test.js` · RF-ROL-18
- [X] T048 [US10] `rol.service.listarPermisos` + controlador + ruta `GET /:id/permisos` (`roles.ver`) · `BACKEND/src/services/rol.service.js`, `BACKEND/src/controllers/rol.controller.js`, `BACKEND/src/routes/rol.routes.js` · FR-018

---

## Fase 5: Cierre y verificación

- [X] T049 [P] Actualizar el README: endpoints de roles y permisos, bases `dentalcare_dev`/`dentalcare_test` y cómo firmar un token mientras no exista el login · `README.md`
- [X] T050 [P] Ejecutar paso a paso `quickstart.md` contra `dentalcare_dev` y corregir lo que no coincida · `specs/001-roles-permisos/quickstart.md`
- [X] T051 `npm run test:coverage` con todas las pruebas en verde; cada RN-01..03 y RN-25 con su caso de éxito y de rechazo · `BACKEND/`
- [X] T052 `/speckit.analyze`: comprobar que cada FR-001..019 está cubierto por al menos una tarea y una prueba; sin violaciones de la constitución · `specs/001-roles-permisos/`
- [X] T053 Abrir el PR `feature/001-roles-permisos` → `develop` con la trazabilidad HU/RF y la revisión de otro integrante (constitución, Gitflow)

---

## Dependencias y orden

```
Fase 1 (T001–T004) ──> Fase 2 (T005–T018) ──> US1 ──> US2 ──> US6 ──> US8   (MVP P1)
                                                   └──> US3 ──> US5          (P2, comparten GET /roles)
                                                   └──> US4, US7, US9, US10  (P2, independientes entre sí)
                                                                  └──> Fase 5
```

- **Base de datos**: T005 → T006 → T002, porque el helper de pruebas carga los scripts.
- **Seguridad**:
  - T009 y T010 → T014.
  - T014 y T015 → T018.
  - T018 → todas las historias.
- **Servicio de rol**: Todas las tareas de `rol.service.js` dentro de una misma fase van en serie (mismo archivo).
- **Paralelo**: Las pruebas marcadas [P] de una historia se pueden escribir juntas.
  - Ejemplo en US1: T019 y T020 en paralelo; luego T021 → T022.

## Estrategia de implementación

1. **MVP**: Fases 1 y 2, luego US1, US2, US6 y US8, y demo.
2. **Incrementos**: US3 y US5 (listado y búsqueda), luego US4, US7, US9 y US10.
3. **Commits**: Uno por tarea o grupo, con su ID (`feat(roles): reemplazar permisos del rol [HU-08][RF-ROL-14]`).

## Cobertura FR → tareas

| FR | Tareas | | FR | Tareas |
|---|---|---|---|---|
| FR-001 | T019–T022 | | FR-010 | T027–T029 |
| FR-002 | T019–T022 | | FR-011 | T027–T029 |
| FR-003 | T023–T026 | | FR-012 | T041–T043 |
| FR-004 | T023–T025 | | FR-013 | T041–T043 |
| FR-005 | T023–T026 | | FR-014 | T031–T034 |
| FR-006 | T035–T036 | | FR-015 | T019, T031–T033 |
| FR-007 | T039–T040 | | FR-016 | T014, T045–T046 |
| FR-008 | T037–T038 | | FR-017 | T044–T046 |
| FR-009 | T027–T030 | | FR-018 | T047–T048 |
| FR-019 (RN-25) | T023, T031, T044 | | RNF-SEG-04 / SC-002 | T012–T015 |
| RN-01..03 y RN-25 | T005, T019, T023, T027, T031, T041, T044 | | | |

## Resultado de la verificación (2026-11-27)

- **Pruebas** (T051): 123 en verde (unitarias + integración contra MySQL 8.0.36).
- **Cobertura del código de la spec**:
  - Controladores, rutas y `autorizar`: 100 %.
  - `rol.service`: 95 %.
  - Modelos: 96 % de líneas.
- **Guía rápida** (T050): los 7 casos de `quickstart.md` se verificaron contra el servidor real y `dentalcare_dev`.
  - Se agregó `npm run db:cargar`, porque el cliente `mysql` no estaba en el PATH.
  - El script protege la base v2 `dentalcare_bd`.
- **Análisis de consistencia** (T052):
  - FR-001..019, RN-01..03 y RN-25, SC-002 y RNF-SEG-04 tienen tarea **y** prueba con su ID en el nombre.
  - Los 25 escenarios de aceptación HU-01..HU-10 tienen prueba.
  - No hay SQL fuera de `models/`.
  - Hallazgo corregido: FR-009 no aparecía en el nombre de ninguna prueba.
- **Excepciones a la constitución**: Las 2 justificadas en `plan.md` (`GET /permisos` sin paginar y validador propio). No hay violaciones críticas.
- **Colección Postman (C8)**: `postman/DentalCare.postman_collection.json`, carpeta `001 - Roles y Permisos`.
  - 45 peticiones con casos de éxito y de error (400, 401, 403, 404, 409 y 422).
  - `npm run test:postman` ejecuta la colección con Newman: 150 aserciones y 0 fallos.
  - El 409 `ROL_CON_USUARIOS` necesita asignar usuarios a un rol (spec 002), así que por ahora solo lo cubre Jest.
