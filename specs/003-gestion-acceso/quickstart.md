# Guía rápida: Gestión de acceso

## 1. Configuración

En `BACKEND/.env` (ver `.env.example`):

```
CORREO_MODO=consola            # consola (por defecto) | smtp
FRONTEND_URL=http://localhost:5500
# Solo con CORREO_MODO=smtp:
# SMTP_HOST=… SMTP_PORT=587 SMTP_SEGURO=false SMTP_USER=… SMTP_PASS=… CORREO_REMITENTE="DentalCare <no-responder@…>"
```

```bash
cd BACKEND
npm run db:cargar && npm test && npm run test:postman
npm run dev
```

## 2. Recorrido manual

**Contraseñas de demo de la semilla:**

| Rol | Usuarios | Contraseña |
|---|---|---|
| Administrador | admin@dentalcare.com | `Admin2026*` |
| Recepcionista | recepcion@dentalcare.com | `Recepcion2026*` |
| Especialista | dr.roberto@, dra.sofia@dentalcare.com | `Especialista2026*` |
| Paciente | andres.galvis@gmail.com, carolina.villa@hotmail.com | `Paciente2026*` |

```bash
# Iniciar sesión (ya no hace falta firmar tokens a mano)
curl -X POST -H "Content-Type: application/json" -d '{"correo":"admin@dentalcare.com","contrasena":"Admin2026*"}' \
     http://localhost:3000/api/v1/auth/login
# Recuperar: con CORREO_MODO=consola el enlace aparece en la consola del servidor
curl -X POST -H "Content-Type: application/json" -d '{"correo":"andres.galvis@gmail.com"}' http://localhost:3000/api/v1/auth/recuperar
```

## 3. Resultados esperados (verificados el 2026-11-28 contra el servidor real)

| Caso | Resultado |
|---|---|
| Login del administrador semilla | 200 con `token` y `usuario.permisos` |
| Contraseña incorrecta / correo inexistente | 401 `CREDENCIALES_INVALIDAS` (mismo mensaje) |
| 6.º intento tras 5 fallos | 429 `CUENTA_BLOQUEADA` + `Retry-After` |
| Login de `dra.sofia` (inactiva) con `Especialista2026*` | 403 `CUENTA_INACTIVA` |
| Registro de paciente válido | 201 con `usuario` (PACIENTE) y `paciente` |
| Logout y luego `GET /usuarios/me` con el mismo token | 200 y luego 401 `SESION_CERRADA` |
| Recuperar con correo inexistente | 200 con el mensaje genérico, sin correo enviado |
| Restablecer dos veces con el mismo enlace | 200 y luego 409 `ENLACE_USADO` |
