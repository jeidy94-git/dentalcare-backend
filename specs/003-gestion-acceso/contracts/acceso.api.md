# Contrato de la API: Gestión de acceso

Base: `/api/v1/auth`. Toda respuesta es el sobre C3 `{ ok, data, meta, error }`. Solo `logout` exige token (RNF-SEG-03).

## POST /auth/login

Inicia sesión (HU-20 · FR-001, FR-002, FR-003). Pública.

- **Cuerpo**: `{ "correo": "admin@dentalcare.com", "contrasena": "Admin2026*" }`
- **200**: `{ token, expiraEn, usuario: { idUsuario, nombre, apellido, correo, idRol, nombreRol, permisos[] } }`
- **401**: `CREDENCIALES_INVALIDAS`, «Correo o contraseña incorrectos». Es el mismo mensaje exista o no el correo.
- **403**: `CUENTA_INACTIVA`, «Su cuenta está inactiva. Comuníquese con el consultorio». Solo con la contraseña correcta.
- **422**: `VALIDACION`, si falta el correo o la contraseña.
- **429**: `CUENTA_BLOQUEADA`, con la cabecera `Retry-After: <segundos>` y `details: { minutos }`. Ocurre con 5 fallos en 15 minutos.

## POST /auth/registro

Crea la cuenta de paciente (HU-21 · FR-004, FR-005, FR-006). Pública.

- **Cuerpo**: Los datos personales de la spec 002 (sin `idRol`) más estos campos:

```json
{ "nombre": "…", "apellido": "…", "correo": "…", "tipoDocumento": "CC", "numeroDocumento": "…",
  "celular": "…", "direccion": "…", "ciudad": "…",
  "contrasena": "Segura2026", "confirmacion": "Segura2026", "autorizaDatosSensibles": true }
```

- **201**: `{ usuario: Usuario (rol PACIENTE), paciente: { idPaciente, autorizaDatosSensibles, fechaAutorizacion, estado } }`. No incluye contraseña ni token.
- **409**: `DUPLICADO`, con `details` indicando correo, número de documento o celular.
- **422**: `VALIDACION` (contraseña fuera de la política, confirmación distinta, autorización ausente o `false`, campos vacíos).

## POST /auth/logout

Cierra la sesión (HU-22 · FR-007). Exige `Authorization: Bearer`.

- **200**: `{ "sesionCerrada": true }`. Todos los tokens previos de ese usuario quedan inválidos.
- **401**: `TOKEN_REQUERIDO`, `TOKEN_INVALIDO`, `TOKEN_VENCIDO` o `SESION_CERRADA`. Con un token anterior al cierre, cualquier ruta protegida responde 401 `SESION_CERRADA`.

## POST /auth/recuperar

Pide un enlace de recuperación (HU-23 esc. 1 · FR-008). Pública.

- **Cuerpo**: `{ "correo": "…" }`
- **200**: `{ "mensaje": "Si el correo corresponde a una cuenta activa, recibirá un enlace para restablecer la contraseña" }`. Es **siempre** la misma respuesta.
- **422**: Correo vacío o con formato inválido.

## POST /auth/restablecer

Cambia la contraseña con el enlace (HU-23 esc. 2-3 · FR-009, FR-010). Pública.

- **Cuerpo**: `{ "token": "…", "contrasena": "Nueva2026", "confirmacion": "Nueva2026" }`
- **200**: `{ "contrasenaActualizada": true }`. Además envía el correo de confirmación y cierra todas las sesiones del usuario.
- **409**:
  - `ENLACE_INVALIDO`: no existe o la cuenta está inactiva.
  - `ENLACE_USADO`.
  - `ENLACE_VENCIDO`.
- **422**: `VALIDACION` (la confirmación no coincide, la política no se cumple o falta el token).

## Cambio en rutas protegidas (spec 001)

Además de los 401 existentes, `autenticar` responde 401 `SESION_CERRADA` cuando el `ver` del token no coincide con `version_sesion`.
