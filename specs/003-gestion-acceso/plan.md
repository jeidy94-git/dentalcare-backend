# Plan de implementación: Gestión de acceso

**Rama**: `feature/003-gestion-acceso` | **Fecha**: 2026-11-28 | **Spec**: [spec.md](spec.md)
**Entrada**: Spec clarificada el 2026-11-28 (ver *Aclaraciones*).

## Resumen

Puerta de entrada del sistema (HU-20 a HU-23). Incluye:
- **Login con JWT** y bloqueo persistente tras 5 intentos fallidos (contados en `LOG_AUDITORIA`, 429).
- **Registro en línea de pacientes**: USUARIO con rol PACIENTE y ficha PACIENTE mínima en una transacción.
- **Cierre de sesión real**: `version_sesion` en el JWT, verificada por `autenticar`.
- **Recuperación de contraseña**: Enlace de un solo uso (1 h) y correo de confirmación, mediante `correo.service` (modo consola o smtp).

Se reescribe y se retira de `legacy/` el código v2 de acceso y auditoría.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje / versión** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | Las existentes + **nodemailer** (opcional permitida por la constitución, cargada solo en `CORREO_MODO=smtp`). `crypto` nativo para los tokens |
| **Almacenamiento** | MySQL 8: USUARIO (+`version_sesion`), PACIENTE (mínima), TOKEN_RECUPERACION y LOG_AUDITORIA |
| **Pruebas** | Jest unitarias (modelos y correo simulados; reloj controlado para el bloqueo y el vencimiento) + integración contra `dentalcare_test` (la bandeja de correo en memoria entrega el token de recuperación) + carpeta «003 - Gestión de Acceso» en Postman/Newman |
| **Rendimiento** | SC-001: login < 2 s. bcrypt costo 10 ≈ 70 ms; conteo de intentos indexado |
| **Restricciones** | Sobre C3 en todo, también en el 429. Ni contraseñas ni tokens en respuestas, bitácora ni logs. Mismos mensajes para correo inexistente o inválido |
| **Alcance** | 5 endpoints, 4 tablas (2 nuevas, 1 nueva mínima, 1 modificada), 1 servicio de correo, 1 servicio de bitácora |

## Constitution Check

*Compuerta: debe pasar antes de la fase 0 y se revisa de nuevo después del diseño.*

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Spec clarificada. Esc. 4 de HU-21 trazado a la spec 006 sin inventar comportamiento. Trazabilidad HU/RF/RN/FR en tareas y pruebas. | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`; `/api/v1/auth/*` (acciones de sesión, no recursos CRUD); POST → 201 en registro; sobre C3. | ✅ con 1 excepción: **429** (ver *Complexity Tracking*) |
| **III. Seguridad** | JWT con expiración de 8 h y secreto en `.env`; bcrypt costo 10; límite de intentos (exigido explícitamente por el principio III); el token de recuperación solo se guarda como hash; sesiones revocables; Ley 1581: autorización de datos sensibles obligatoria y fechada; `.env.example` documenta `SMTP_*`. | ✅ |
| **IV. Integridad** | Registro y restablecimiento en transacciones (`FOR UPDATE` sobre el token); FK coherentes (CASCADE en tokens, SET NULL en la bitácora, sin borrado del usuario que tiene ficha); cada RN con prueba de éxito y de rechazo. | ✅ |
| **V. Frontend** | Fuera del alcance. El login entrega `permisos[]` para el menú; el enlace usa `FRONTEND_URL`. | N/A |
| **VI. Pruebas** | Todos los escenarios en Jest y Postman; semilla con fichas PACIENTE y contraseñas de demo documentadas. | ✅ |
| **VII. Simplicidad** | Solo nodemailer (permitida). Sin colas ni librerías de limitación de intentos: la bitácora ya existe. | ✅ |

**Resultado**: APROBADO con 1 excepción justificada. Revisado después del diseño: sin cambios.

## Estructura

### Documentación

```
specs/003-gestion-acceso/
├── spec.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md
└── contracts/acceso.api.md
```

### Código

```
schema.sql · seed.sql · CAMBIOS.md · .env.example     # version_sesion, PACIENTE, TOKEN_RECUPERACION, LOG_AUDITORIA; CORREO_*, FRONTEND_URL
BACKEND/
├── src/
│   ├── routes/       auth.routes.js (+ index.js)
│   ├── controllers/  auth.controller.js
│   ├── services/     auth.service.js, auditoria.service.js, correo.service.js
│   │                 usuario.service.js (validaciones públicas para reutilizar)
│   ├── models/       usuario.model.js (+ credenciales y version_sesion), paciente.model.js,
│   │                 token-recuperacion.model.js, auditoria.model.js
│   └── middlewares/  autenticar.js (+ ver -> 401 SESION_CERRADA)
├── tests/unit/          auth.service.test.js, correo.service.test.js, auditoria.service.test.js
├── tests/integration/   auth.api.test.js
├── scripts/generar-postman.js                       # + carpeta «003 - Gestión de Acceso»
└── legacy/   (se eliminan acceso.js, logAuditoria.js, PasswordReset.js y LogAuditoria.js)
```

## Complexity Tracking

| Excepción | Por qué se necesita | Alternativa más simple descartada porque… |
|---|---|---|
| Código **429** `CUENTA_BLOQUEADA` (principio II enumera 400/401/403/404/409/422/500) | RNF-SEG-05 y el principio III exigen limitar los intentos. 429 *Too Many Requests* es el código estándar, y con `Retry-After` el cliente sabe cuánto esperar. El cuerpo sigue el sobre C3. | 403 significa «sin permiso» y confundiría al frontend (que lo usa para ocultar opciones). 401 lo haría pensar que la contraseña es incorrecta. |

## Fases

- **Phase 0**: [research.md](research.md), decisiones R-01 a R-09.
- **Phase 1**: [data-model.md](data-model.md), [contracts/acceso.api.md](contracts/acceso.api.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
