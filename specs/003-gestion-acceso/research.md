# Investigación (Phase 0): Gestión de acceso

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-28

Cada decisión resuelve una incógnita técnica. Las reglas vienen de la spec y de sus aclaraciones del 2026-11-28 (RN-06, RNF-SEG-02/03/05).

---

## R-01 · Sesión con versión en el JWT (HU-22, FR-007)

- **Decisión**: Se agrega `USUARIO.version_sesion INT UNSIGNED NOT NULL DEFAULT 0`.
  - El login firma el JWT con `{ sub, ver }` (HS256, `JWT_EXPIRES_IN`, 8 h) y un `jti` aleatorio.
  - `autenticar` (spec 001) ya lee el usuario en cada petición. Ahora compara también `Number(payload.ver ?? 0) === version_sesion`; si no coinciden → 401 `SESION_CERRADA`.
  - `POST /auth/logout` y el restablecimiento de contraseña hacen `version_sesion = version_sesion + 1`.
- **Compatibilidad**: Un token sin `ver` cuenta como versión 0. Así las pruebas de las specs 001 y 002, que firman `{ sub }`, siguen funcionando con la semilla.
- **Alternativa descartada**: Lista de `jti` revocados. Cuesta una consulta extra por petición, necesita limpieza y no cierra las demás sesiones al cambiar la contraseña.

## R-02 · Bloqueo por intentos fallidos (HU-20 esc. 4, FR-003, RNF-SEG-05)

- **Decisión**: El conteo se hace sobre `LOG_AUDITORIA`.
  - **Consulta**: Fallos con `accion = 'LOGIN_FALLIDO'` del `correo` normalizado y `created_at >` la mayor de estas dos fechas:
    - Ahora menos 15 min.
    - El último `LOGIN_OK` de ese correo.
  - **Bloqueo**: Si hay ≥ 5 fallos, el correo queda bloqueado hasta 15 min después del **quinto** fallo de esa ventana → 429 `CUENTA_BLOQUEADA`, con `Retry-After` en segundos y `details.minutos`.
  - **Orden**: El bloqueo se verifica **antes** de comparar la contraseña, para no dar un oráculo de contraseñas mientras dura.
  - **Intentos durante el bloqueo**: No se registran como fallo, para que el bloqueo no se extienda indefinidamente.
  - **Índice**: `(correo, accion, created_at)`.
- **Código 429**: No está en la lista de la constitución (principio II). Se justifica en *Complexity Tracking*: es el código HTTP estándar para limitar intentos y el cliente puede usar `Retry-After`. El cuerpo sigue el sobre C3.

## R-03 · Bitácora `LOG_AUDITORIA`

- **Columnas**:
  - `id_log`.
  - `id_usuario` (FK, ON DELETE SET NULL).
  - `correo` (VARCHAR(40), el correo intentado, incluso si no existe).
  - `accion` (VARCHAR(40)).
  - `entidad` y `id_entidad`.
  - `detalle` (VARCHAR(255)).
  - `ip` (VARCHAR(45)).
  - `created_at` (DATETIME(3)).
- **Inalterable**: Solo se inserta. Ningún modelo expone UPDATE ni DELETE (base para RNF-SEG-07 de la spec 009).
- **Sin secretos**: Nunca se registran contraseñas ni tokens. `detalle` lleva texto libre controlado por el servidor.
- **Acciones de esta spec**: `LOGIN_OK`, `LOGIN_FALLIDO`, `LOGOUT`, `REGISTRO_PACIENTE`, `SOLICITUD_RECUPERACION` y `CAMBIO_CONTRASENA`.

## R-04 · Registro de paciente (HU-21)

- **Decisión**: Una **transacción** hace dos inserciones:
  1. `USUARIO`, con rol PACIENTE fijo (nunca viene del cliente).
  2. `PACIENTE` mínima, con `autoriza_datos_sensibles = 1` y `fecha_autorizacion = NOW(3)`.
- **Validación**: Se reutilizan los datos personales de la spec 002 (`usuario.service`) y la política de contraseña única. Además:
  - `confirmacion` debe ser igual a `contrasena`.
  - `autorizaDatosSensibles` debe ser exactamente `true` (Ley 1581).
- **Duplicados**: Correo, documento o celular repetidos → 409 `DUPLICADO`, indicando cuáles (RN-04 de la spec 002).
- **Reutilización**: `usuario.service` expone sus validaciones como funciones públicas, para no duplicarlas (`validarDatosPersonales`, `normalizar`, `verificarDuplicados`).
- **Escenario 4**: Se implementa en la spec 006 (aclaración del PO).

## R-05 · Recuperación y restablecimiento (HU-23)

- **Token**:
  - `crypto.randomBytes(32).toString('base64url')`.
  - Se guarda `SHA-256(token)` en `TOKEN_RECUPERACION.token_hash` (CHAR(64), UNIQUE).
  - Vigencia: `expira_en = NOW(3) + 1 hora`. Uso único con `usado_en`.
- **Solicitud** (`POST /auth/recuperar`):
  - Siempre responde 200 con el mismo mensaje genérico.
  - Solo si la cuenta existe y está ACTIVA: en una transacción anula los tokens pendientes del usuario y crea uno nuevo; envía el correo con el enlace `${FRONTEND_URL}/restablecer.html?token=…` y registra `SOLICITUD_RECUPERACION`.
- **Restablecimiento** (`POST /auth/restablecer`, con `{ token, contrasena, confirmacion }`):
  1. Valida la política y que la confirmación coincida → 422.
  2. Busca el token por su hash:
     - No existe, o la cuenta está inactiva → 409 `ENLACE_INVALIDO`.
     - Ya se usó → 409 `ENLACE_USADO`.
     - Venció → 409 `ENLACE_VENCIDO`.
  3. En una transacción (`FOR UPDATE` sobre el token): actualiza `contrasena_hash` (bcrypt 10), marca `usado_en` e incrementa `version_sesion`.
  4. Después: envía el correo de confirmación (FR-010) y registra `CAMBIO_CONTRASENA`.

## R-06 · Servicio de correo

- **Decisión**: `services/correo.service.js` con la función `enviar({ para, asunto, texto })`.
  - **`CORREO_MODO=consola`** (por defecto):
    - Guarda el mensaje en una bandeja en memoria (`bandeja()` y `vaciarBandeja()`, para las pruebas).
    - Lo escribe en la consola, salvo en `NODE_ENV=test`.
  - **`CORREO_MODO=smtp`**: Usa nodemailer con `SMTP_HOST`, `SMTP_PORT`, `SMTP_SEGURO`, `SMTP_USER`, `SMTP_PASS` y `CORREO_REMITENTE`. nodemailer se carga de forma diferida, solo en este modo.
- **Fallo de envío**: No revierte la operación, porque el token o la contraseña ya quedaron guardados. Se registra en la consola de errores y, en la solicitud de recuperación, la respuesta sigue siendo genérica.
- **Dependencia**: `nodemailer`, permitida por la constitución como opcional (principio VII). No requiere *Complexity Tracking*.

## R-07 · Respuesta del login

```json
{ "token": "<jwt>", "expiraEn": "…-05:00",
  "usuario": { "idUsuario": 1, "nombre": "Laura", "apellido": "Gómez", "correo": "…", "idRol": 1, "nombreRol": "ADMINISTRADOR", "permisos": ["roles.ver", "…"] } }
```

- Los permisos se envían solo para que el frontend arme el menú; el backend los verifica siempre en la BD (spec 001, FR-016).

## R-08 · Endpoints públicos y protegidos (RNF-SEG-03)

- **Públicos**: `login`, `registro`, `recuperar` y `restablecer`.
- **Protegido**: `logout` exige `autenticar`.
- **Ruta**: `routes/auth.routes.js`, montada en `/auth`.

## R-09 · Código v2

- Se reescriben y se eliminan de `legacy/` los siguientes archivos:
  - `legacy/services/acceso.js`
  - `legacy/services/logAuditoria.js`
  - `legacy/models/PasswordReset.js`
  - `legacy/models/LogAuditoria.js`
- **Nombres**: La tabla `PASSWORD_RESET` de la v2 pasa a llamarse `TOKEN_RECUPERACION`, como la entidad de la spec.

## R-10 · Contraseñas de demo de la semilla

- **Hallazgo**: Solo el hash del administrador corresponde a una contraseña documentada (`Admin2026*`, verificado con bcrypt). Los otros 5 usuarios tienen hashes de la v1 cuyas contraseñas no aparecen en ningún documento, así que no se podría probar a mano el login de recepción, especialistas ni pacientes.
- **Decisión**: Se regeneran sus hashes (bcrypt, costo 10) con contraseñas de demo por rol y se documentan en `quickstart.md` y en el README:

| Rol | Contraseña |
|---|---|
| Recepcionista | `Recepcion2026*` |
| Especialista | `Especialista2026*` |
| Paciente | `Paciente2026*` |

- Son datos de demostración, no una regla de negocio. Se registran en `CAMBIOS.md`.
