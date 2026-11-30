# Tareas: Gestión de acceso

**Entrada**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/acceso.api.md](contracts/acceso.api.md)
**Rama**: `feature/003-gestion-acceso`

## Convenciones

**Formato**: `- [ ] T### [P] [US#] Descripción · archivo · trazabilidad`

- **[US#]**: Historia de la spec (US1 = HU-20 … US4 = HU-23). Las cuatro son P1.
- **Pruebas primero**: Las pruebas se escriben antes y deben fallar. El nombre de cada prueba incluye su ID (`HU-20`, `RN-06`, `FR-003`, `RNF-SEG-05`…).
- **Marcado**: Al terminar una tarea se marca `[X]`.

---

## Fase 1: Preparación

- [X] T001 Instalar `nodemailer` y documentar en `.env.example` las variables `CORREO_MODO`, `CORREO_REMITENTE`, `FRONTEND_URL` y `SMTP_HOST/PORT/SEGURO/USER/PASS` · `BACKEND/package.json`, `.env.example` · R-06
- [X] T002 [P] Agregar al helper de pruebas `firmarToken` la opción `ver`, y crear el helper `iniciarSesion(correo, contrasena)` que obtiene un token real del login · `BACKEND/tests/helpers/token.js` · R-01

## Fase 2: Base (bloquea todas las historias)

### Base de datos

- [X] T003 Actualizar `schema.sql` según data-model.md · `schema.sql` · R-01, R-03, R-04, R-05
  - Agregar `USUARIO.version_sesion`.
  - Crear `PACIENTE` mínima, `TOKEN_RECUPERACION` y `LOG_AUDITORIA` (con sus índices).
  - Incluir las tablas nuevas en el `DROP` del inicio.
- [X] T004 Actualizar la semilla · `seed.sql` · R-10
  - Fichas PACIENTE de los usuarios 16 y 17.
  - Regenerar los hashes de demo de los usuarios 2, 3, 4, 16 y 17 (`Recepcion2026*`, `Especialista2026*`, `Paciente2026*`).
- [X] T005 [P] Registrar en `CAMBIOS.md` las tablas nuevas, el cambio de USUARIO, el renombre de `PASSWORD_RESET` a `TOKEN_RECUPERACION` y las contraseñas de demo · `CAMBIOS.md`

### Modelos y servicios base

- [X] T006 [P] Ampliar `usuario.model` · `BACKEND/src/models/usuario.model.js` · R-01
  - `buscarCredenciales(correo)`: único SELECT con `contrasena_hash`, usado solo por `auth.service`.
  - `buscarSesion` devuelve `versionSesion`.
  - `incrementarVersionSesion(id, tx)` y `actualizarContrasena(id, hash, tx)`.
- [X] T007 [P] Crear `paciente.model.js` con `crearFichaMinima(idUsuario, tx)` y `buscarPorUsuario` · `BACKEND/src/models/paciente.model.js` · R-04
- [X] T008 [P] Crear `token-recuperacion.model.js` · `BACKEND/src/models/token-recuperacion.model.js` · R-05
  - `crear`.
  - `anularPendientes(idUsuario, tx)`.
  - `buscarPorHash(hash, tx, { bloquear })`.
  - `marcarUsado`.
- [X] T009 [P] Crear `auditoria.model.js`, que solo inserta (`registrar`) y cuenta (`contarFallosRecientes(correo)`, con la ventana de R-02) · `BACKEND/src/models/auditoria.model.js` · R-02, R-03
- [X] T010 [P] Pruebas unitarias de `correo.service` · `BACKEND/tests/unit/correo.service.test.js` · R-06
  - El modo consola guarda en la bandeja.
  - El modo smtp llama al transporte simulado de nodemailer.
  - Un modo desconocido → error de configuración.
- [X] T011 Crear `correo.service.js` (consola/smtp, bandeja en memoria, nodemailer cargado de forma diferida) · `BACKEND/src/services/correo.service.js` · R-06
- [X] T012 [P] Pruebas unitarias de `auditoria.service` · `BACKEND/tests/unit/auditoria.service.test.js` · R-03
  - Registra la acción sin datos sensibles.
  - Un fallo al registrar no rompe la operación principal, pero queda en la consola de errores.
- [X] T013 Crear `auditoria.service.js` (`registrar(evento)` y `estadoBloqueo(correo)` → `{ bloqueado, segundosRestantes }`) · `BACKEND/src/services/auditoria.service.js` · R-02
- [X] T014 `autenticar`: comparar `ver` del JWT con `version_sesion` → 401 `SESION_CERRADA`, con su prueba en `seguridad.api.test.js` · `BACKEND/src/middlewares/autenticar.js` · FR-007, R-01
- [X] T015 `usuario.service`: hacer públicas `validarDatosPersonales`, `normalizar` y `verificarDuplicados` para reutilizarlas desde `auth.service`, sin cambiar su comportamiento (las 212 pruebas siguen en verde) · `BACKEND/src/services/usuario.service.js` · R-04
- [X] T016 Crear `auth.routes.js`, montado en `/auth`: rutas públicas y `logout` con `autenticar` · `BACKEND/src/routes/auth.routes.js`, `BACKEND/src/routes/index.js` · R-08

**Punto de control**: `npm test` y `npm run test:postman` en verde con el esquema nuevo.

---

## Fase 3: Historias (todas P1) 🎯

### US1: Iniciar sesión (HU-20 · P1)

- [X] T017 [P] [US1] Pruebas unitarias de `auth.service.iniciarSesion` · `BACKEND/tests/unit/auth.service.test.js` · RF-ACC-01..03
  - Éxito: el token trae `sub` y `ver`, la respuesta trae los permisos y se registra `LOGIN_OK`.
  - Contraseña incorrecta o correo inexistente → el mismo 401 `CREDENCIALES_INVALIDAS`, registrando `LOGIN_FALLIDO` con el correo.
  - Cuenta o rol inactivos → 403 `CUENTA_INACTIVA`.
  - Bloqueado → 429 sin comparar la contraseña (RNF-SEG-05).
  - Sin datos → 422.
- [X] T018 [P] [US1] Pruebas de integración de los escenarios 1–4 · `BACKEND/tests/integration/auth.api.test.js` · HU-20
  - Escenario 4: 5 fallos → el 6.º intento, aun con la contraseña correcta, recibe 429 con `Retry-After`. Pasados los 15 minutos (fechas de la bitácora movidas en la BD) vuelve a entrar.
  - El token del login sirve en `/usuarios/me`.
- [X] T019 [US1] `auth.service.iniciarSesion` · `BACKEND/src/services/auth.service.js` · FR-001, FR-002, FR-003
- [X] T020 [US1] `auth.controller.login` (con la cabecera `Retry-After` para el 429) y `POST /auth/login` · `BACKEND/src/controllers/auth.controller.js`, `BACKEND/src/routes/auth.routes.js`

### US2: Crear mi cuenta como paciente (HU-21 · P1)

- [X] T021 [P] [US2] Pruebas unitarias de `registrarPaciente` · `BACKEND/tests/unit/auth.service.test.js` · RF-ACC-04..06
  - Éxito: USUARIO PACIENTE + ficha en la misma transacción; el rol no se toma del cliente.
  - Política de contraseña → 422 (RN-06).
  - Confirmación distinta → 422.
  - Sin autorización de datos sensibles o con `false` → 422 (Ley 1581).
  - Duplicados → 409.
- [X] T022 [P] [US2] Pruebas de integración de los escenarios 1–3 · `BACKEND/tests/integration/auth.api.test.js` · HU-21
  - Escenario 1: luego puede iniciar sesión.
  - Escenario 2: contraseña corta o sin mayúscula.
  - Escenario 3: correo o documento existente → 409.
  - La ficha queda en PACIENTE con `fecha_autorizacion`.
- [X] T023 [US2] `auth.service.registrarPaciente` (transacción USUARIO + PACIENTE + auditoría `REGISTRO_PACIENTE`) · `BACKEND/src/services/auth.service.js` · FR-004, FR-005, FR-006
- [X] T024 [US2] `auth.controller.registro` (201) y `POST /auth/registro` · `BACKEND/src/controllers/auth.controller.js`, `BACKEND/src/routes/auth.routes.js`

### US3: Cerrar sesión (HU-22 · P1)

- [X] T025 [P] [US3] Pruebas de integración · `BACKEND/tests/integration/auth.api.test.js` · RF-ACC-07
  - Escenario 1: logout → 200 y `LOGOUT` en la bitácora.
  - Escenario 2: el mismo token → 401 `SESION_CERRADA` en cualquier ruta protegida.
  - Otro login posterior funciona.
  - Logout sin token → 401.
- [X] T026 [US3] `auth.service.cerrarSesion` (incrementa `version_sesion` y audita), `auth.controller.logout` y `POST /auth/logout` (con `autenticar`) · `BACKEND/src/services/auth.service.js`, `BACKEND/src/controllers/auth.controller.js`, `BACKEND/src/routes/auth.routes.js` · FR-007

### US4: Recuperar mi contraseña (HU-23 · P1)

- [X] T027 [P] [US4] Pruebas unitarias de recuperación · `BACKEND/tests/unit/auth.service.test.js` · RF-ACC-08..10
  - **Solicitar**:
    - Cuenta activa → token hasheado, enlace con `FRONTEND_URL` y pendientes anulados.
    - Cuenta inactiva o inexistente → la misma respuesta, sin correo.
  - **Restablecer**:
    - Éxito → hash nuevo, `usado_en`, `version_sesion + 1`, correo de confirmación.
    - Confirmación distinta → 422.
    - Token inválido, usado o vencido → 409 con su código (RN-06).
- [X] T028 [P] [US4] Pruebas de integración de los escenarios 1–3 · `BACKEND/tests/integration/auth.api.test.js` · HU-23
  - Escenario 1: el token llega a la bandeja, no a la respuesta.
  - Escenario 2: restablecer → login con la nueva contraseña; la sesión anterior → 401; llega el correo de confirmación.
  - Escenario 3: la confirmación no coincide, enlace reutilizado o vencido (`expira_en` movido en la BD) → 409.
  - Casos límite: cuenta inactiva o correo inexistente → 200 genérico sin correo; un segundo enlace anula el primero.
- [X] T029 [US4] `auth.service.solicitarRecuperacion` y `restablecerContrasena` (transacción con `FOR UPDATE`) · `BACKEND/src/services/auth.service.js` · FR-008, FR-009, FR-010
- [X] T030 [US4] `auth.controller.recuperar` y `restablecer`, con `POST /auth/recuperar` y `POST /auth/restablecer` · `BACKEND/src/controllers/auth.controller.js`, `BACKEND/src/routes/auth.routes.js`

---

## Fase 4: Cierre y verificación

- [X] T031 Eliminar de `legacy/` `services/acceso.js`, `services/logAuditoria.js`, `models/PasswordReset.js` y `models/LogAuditoria.js`, y actualizar `legacy/README.md` · `BACKEND/legacy/` · R-09
- [X] T032 Agregar a Postman la carpeta «003 - Gestión de Acceso», con éxito y errores 401/403/409/422/429 de cada historia, y correr `npm run test:postman` sin fallos · `BACKEND/scripts/generar-postman.js`, `postman/` · C8
  - El logout se coloca al final, porque cierra las sesiones de ese usuario.
  - La recuperación no se puede completar en Postman: el token no viaja en la respuesta. Ese flujo se cubre en Jest.
- [X] T033 [P] Actualizar el README: endpoints de `/auth`, contraseñas de demo, `CORREO_MODO` y el login real en lugar de los tokens firmados a mano · `README.md`
- [X] T034 [P] Ejecutar `quickstart.md` contra el servidor real y `dentalcare_dev` · `specs/003-gestion-acceso/quickstart.md`
- [X] T035 `npm run test:coverage` en verde; RN-06, RNF-SEG-02/03/05 con caso de éxito y de rechazo · `BACKEND/`
- [X] T036 `/speckit.analyze`: FR-001..010 con tarea y prueba; escenarios HU-20..23; sin SQL fuera de `models/`; ni contraseñas ni tokens en respuestas, bitácora ni consola · `specs/003-gestion-acceso/`
- [X] T037 Abrir el PR `feature/003-gestion-acceso` → `develop` con la trazabilidad HU/RF. **Sin merge automático**: lo hace el equipo después de revisarlo (decisión del PO del 2026-11-28) · GitHub

---

## Dependencias y orden

```
Fase 1 (T001–T002) ──> Fase 2 (T003–T016) ──> US1 ──> US3 (necesita el login)
                                                └──> US2, US4 (independientes)  ──> Fase 4
```

- **Base de datos**: T003 → T004 → T014, porque `autenticar` necesita `version_sesion`.
- **Servicios base**:
  - T010 → T011.
  - T012 → T013.
  - T013 → T019 (el bloqueo usa la bitácora).
- **Auth**: Las tareas de `auth.service.js` van en serie (mismo archivo).

## Cobertura FR → tareas

| FR | Tareas | | FR | Tareas |
|---|---|---|---|---|
| FR-001 | T017–T020 | | FR-006 | T007, T021–T023 |
| FR-002 | T017–T019 | | FR-007 | T014, T025–T026 |
| FR-003 / RNF-SEG-05 | T009, T013, T017–T019 | | FR-008 | T027–T029 |
| FR-004 | T021–T024 | | FR-009 / RN-06 | T027–T030 |
| FR-005 / RN-06 | T015, T021–T023 | | FR-010 | T011, T027–T029 |
| RNF-SEG-02 | T006, T017, T036 | | RNF-SEG-03 | T016, T025 |

## Resultado de la verificación (2026-11-28)

- **Jest** (T035): 264 pruebas en verde (unitarias + integración contra MySQL 8.0.36).
- **Cobertura**: `auth.service` 99 % de líneas; controlador, rutas y modelos de la spec al 100 % de líneas (se eliminó `auditoria.model.listarPorCorreo`, que no se usaba). El global de `src/` es 95 %.
- **Newman** (T032): La colección tiene 116 peticiones (45 + 45 + 26) y pasa con 408 aserciones y 0 fallos.
  - La carpeta 003 cubre login, bloqueo 429 con `Retry-After`, registro, cuenta inactiva, solicitud de recuperación, enlace inválido y logout con la sesión invalidada.
  - El enlace usado y el vencido no se pueden probar en Postman, porque el token solo llega por correo. Los cubre Jest leyendo la bandeja.
- **Guía rápida** (T034): Los 8 casos se verificaron contra el servidor real y `dentalcare_dev`. El enlace de recuperación se leyó de la consola del servidor, en modo consola.
- **Análisis de consistencia** (T036):
  - FR-001..010, RN-06 y RNF-SEG-02/03/05 tienen tarea **y** prueba con su ID en el nombre.
  - Los 12 escenarios de HU-20..HU-23 tienen prueba; el esc. 4 de HU-21 se traza a la spec 006.
  - No hay SQL fuera de `models/`, y `contrasena_hash` solo aparece en `usuario.model`.
  - La bitácora real de las pruebas no contiene contraseñas, hashes ni tokens: 0 filas.
- **Constitución**: 1 excepción justificada (429).
