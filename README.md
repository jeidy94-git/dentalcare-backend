# DentalCare · Centro Odontológico

Sistema de gestión del consultorio odontológico. Monolito **Node.js 20 + Express + MySQL 8** que expone una API REST bajo `/api/v1`. El frontend está hecho en HTML, CSS (Atomic Design) y JavaScript vanilla.

## Estructura

```
/
├── BACKEND/
│   ├── index.js            Punto de entrada (levanta el servidor)
│   ├── src/
│   │   ├── config/         app.js (Express) · database.js (pool mysql2/promise)
│   │   ├── routes/         Endpoints (/api/v1/...)
│   │   ├── controllers/    Reciben req y responden res
│   │   ├── services/       Reglas de negocio (RN-)
│   │   ├── models/         Consultas SQL
│   │   ├── middlewares/    Manejo global de errores, autenticación, validación
│   │   └── utils/          Contrato de respuesta, validaciones, errores
│   ├── tests/              Jest + Supertest (unit/ e integration/)
│   ├── scripts/            db:cargar, test:postman, postman:generar
│   └── legacy/             Código v2 de referencia que aún no se reescribe (no se ejecuta)
├── FRONTEND/
├── .specify/memory/        constitution.md (Spec-Kit)
├── specs/NNN-modulo/       spec.md · plan.md · tasks.md (una carpeta por spec)
├── SRS/                    SRS, historias de usuario y script SQL original
├── schema.sql              Estructura de la base de datos
├── seed.sql                Datos semilla
├── CAMBIOS.md              Registro de cambios de la base de datos
└── .env.example            Plantilla de variables de entorno
```

## Puesta en marcha

Requisitos: Node.js 20 o superior y MySQL 8.

```bash
# 1. Variables de entorno
cp .env.example BACKEND/.env      # complete los valores; DB_NAME=dentalcare_dev

# 2. Dependencias y base de datos
cd BACKEND
npm install
npm run db:cargar                 # crea dentalcare_dev y carga schema.sql + seed.sql

# 3. Servidor
npm run dev                       # desarrollo (se reinicia al guardar)
npm start                         # producción
```

Verificación: `GET http://localhost:3000/api/v1/health`.

### Bases de datos

| Base | Uso |
|---|---|
| `dentalcare_dev` | Desarrollo (`DB_NAME` en `BACKEND/.env`). `npm run db:cargar` la reinicia con la semilla. |
| `dentalcare_test` | Pruebas de integración. Jest la recrea sola; nunca usa la de desarrollo. |
| `dentalcare_bd` | Base v2 anterior, con datos. **Protegida**: `db:cargar` se niega a tocarla. |

`schema.sql` borra y vuelve a crear sus tablas: ejecútelo solo sobre una base que pueda reiniciar.

## Scripts (en `BACKEND/`)

| Comando | Descripción |
|---|---|
| `npm start` | Inicia el servidor |
| `npm run dev` | Inicia con recarga automática (`node --watch`) |
| `npm run db:cargar` | Carga `schema.sql` + `seed.sql` en `DB_NAME` (sin necesitar el cliente `mysql`) |
| `npm test` | Todas las pruebas (unitarias + integración contra `dentalcare_test`) |
| `npm run test:unit` | Solo unitarias (no necesitan MySQL) |
| `npm run test:integration` | Solo integración (necesitan MySQL) |
| `npm run test:coverage` | Todas las pruebas con reporte de cobertura |

## Pruebas de API con Postman y Newman (C8)

En [`postman/`](postman/) están la colección `DentalCare.postman_collection.json` y el entorno `DentalCare.postman_environment.json`. Cada spec tiene su carpeta (`001 - Roles y Permisos`, `002 - Gestión de Usuarios`, `003 - Gestión de Acceso`, `007 - Tratamientos`) con los casos de éxito y de error (400, 401, 403, 404, 409 y 422). Todas las respuestas se validan contra el contrato C3.

La colección **se genera** con `npm run postman:generar` desde `BACKEND/scripts/generar-postman.js`: cada spec agrega allí su carpeta y no se edita el JSON a mano.

```bash
cd BACKEND
npm run test:postman     # recrea dentalcare_test, levanta la API y corre la colección con Newman
```

**En la app de Postman:**
1. Importe los dos archivos.
2. En el entorno, ponga en `jwtSecret` el valor de `JWT_SECRET` de `BACKEND/.env`. **No suba ese valor a Git.** La colección firma los tokens sola en cada petición.
3. Ejecute `npm run db:cargar` antes de correrla: las carpetas dependen de la semilla y van en orden.

## Autenticación

- **Cabecera**: Todas las rutas de negocio exigen `Authorization: Bearer <jwt>` y un permiso `modulo.accion` (por ejemplo, `roles.crear`).
- **Permisos en cada petición**: Se leen de la base de datos en cada petición, así que retirar un permiso surte efecto de inmediato.
- **Errores**: Sin token o con un token inválido → 401. Sin el permiso → 403.

### Iniciar sesión

```bash
curl -X POST -H "Content-Type: application/json"      -d '{"correo":"admin@dentalcare.com","contrasena":"Admin2026*"}' http://localhost:3000/api/v1/auth/login
```

La respuesta trae `token` (JWT de 8 h), `expiraEn` y el `usuario` con sus `permisos`. Envíe el token en `Authorization: Bearer <token>`.

**Contraseñas de demo de la semilla** (solo para demostración):

| Rol | Usuarios | Contraseña |
|---|---|---|
| Administrador | admin@dentalcare.com | `Admin2026*` |
| Recepcionista | recepcion@dentalcare.com | `Recepcion2026*` |
| Especialista | dr.roberto@dentalcare.com, dra.sofia@dentalcare.com (inactiva) | `Especialista2026*` |
| Paciente | andres.galvis@gmail.com, carolina.villa@hotmail.com | `Paciente2026*` |

**Reglas de la sesión:**
- **Intentos fallidos**: 5 intentos fallidos en 15 minutos bloquean el correo 15 minutos → 429 `CUENTA_BLOQUEADA` con la cabecera `Retry-After`.
- **Cierre de sesión**: Cerrar sesión (`POST /auth/logout`) o restablecer la contraseña invalida **todos** los tokens anteriores del usuario → 401 `SESION_CERRADA`.

### Correo (recuperación de contraseña)

| `CORREO_MODO` | Comportamiento |
|---|---|
| `consola` (por defecto) | El correo, con el enlace de recuperación, se escribe en la consola del servidor. **Solo desarrollo.** |
| `smtp` | Se envía con nodemailer usando `SMTP_HOST`, `SMTP_PORT`, `SMTP_SEGURO`, `SMTP_USER`, `SMTP_PASS` y `CORREO_REMITENTE`. |

El enlace apunta a `${FRONTEND_URL}/restablecer.html?token=…`, vale 1 hora y sirve una sola vez.

## Endpoints

### Spec 001: Roles y permisos

Contrato completo en [`specs/001-roles-permisos/contracts/roles-permisos.api.md`](specs/001-roles-permisos/contracts/roles-permisos.api.md).

| Método | Ruta | Permiso | HU |
|---|---|---|---|
| GET | `/api/v1/roles?page&limit&q&estado` | `roles.ver` | HU-03, HU-05 |
| POST | `/api/v1/roles` | `roles.crear` | HU-01 |
| GET | `/api/v1/roles/:id` | `roles.ver` | HU-02, HU-04 |
| PUT | `/api/v1/roles/:id` (requiere `updatedAt`) | `roles.editar` | HU-02 |
| PATCH | `/api/v1/roles/:id/estado` | `roles.cambiar_estado` | HU-06 |
| DELETE | `/api/v1/roles/:id` | `roles.eliminar` | HU-07 |
| GET | `/api/v1/permisos` | `roles.ver` | HU-08 |
| GET | `/api/v1/roles/:id/permisos` | `roles.ver` | HU-10 |
| PUT | `/api/v1/roles/:id/permisos` | `roles.editar` | HU-08 |
| DELETE | `/api/v1/roles/:id/permisos/:idPermiso` | `roles.editar` | HU-09 |

### Spec 002: Gestión de usuarios

Contrato completo en [`specs/002-gestion-usuarios/contracts/usuarios.api.md`](specs/002-gestion-usuarios/contracts/usuarios.api.md).

| Método | Ruta | Permiso | HU |
|---|---|---|---|
| POST | `/api/v1/usuarios` | `usuarios.crear` | HU-11 |
| GET | `/api/v1/usuarios?page&limit&q&rol&estado` | `usuarios.ver` | HU-12, HU-13 |
| GET | `/api/v1/usuarios/:id` | `usuarios.ver` | HU-14 |
| PUT | `/api/v1/usuarios/:id` (requiere `updatedAt`) | `usuarios.editar` | HU-15 |
| PATCH | `/api/v1/usuarios/:id/estado` | `usuarios.cambiar_estado` | HU-16 |
| DELETE | `/api/v1/usuarios/:id` | `usuarios.eliminar` | HU-17 |
| GET / PUT | `/api/v1/usuarios/me` | solo autenticación | HU-18 |
| GET | `/api/v1/reportes/usuarios?rol&estado&formato=json|csv` | `usuarios.ver` + `usuarios.crear` | HU-19 |

**Reglas de las cuentas:**
- Ninguna respuesta incluye la contraseña; se guarda con bcrypt de costo 10.
- **RN-26**: Cambiar el rol de un usuario, o crear, editar, inactivar o eliminar una cuenta de administrador, exige además `roles.editar` → 403.
- **RN-27**: Siempre queda al menos un administrador activo → 409 `ULTIMO_ADMINISTRADOR`.

**Reporte en CSV:** viaja **dentro** del sobre C3: `data = { nombreArchivo, tipoContenido, contenido }`. El frontend lo descarga con un `Blob`, y el PDF lo genera con su vista de impresión.

### Spec 003: Gestión de acceso

Contrato completo en [`specs/003-gestion-acceso/contracts/acceso.api.md`](specs/003-gestion-acceso/contracts/acceso.api.md).

| Método | Ruta | Acceso | HU |
|---|---|---|---|
| POST | `/api/v1/auth/login` | pública | HU-20 |
| POST | `/api/v1/auth/registro` (paciente, con `autorizaDatosSensibles: true`) | pública | HU-21 |
| POST | `/api/v1/auth/logout` | token | HU-22 |
| POST | `/api/v1/auth/recuperar` (respuesta siempre genérica) | pública | HU-23 |
| POST | `/api/v1/auth/restablecer` | pública (con el token del correo) | HU-23 |

### Spec 007: Tratamientos

Contrato completo en [`specs/007-tratamientos/contracts/tratamientos.api.md`](specs/007-tratamientos/contracts/tratamientos.api.md).

| Método | Ruta | Permiso | HU |
|---|---|---|---|
| GET | `/api/v1/tratamientos?page&limit&q&estado&precioMin&precioMax` | `tratamientos.ver` | HU-54, HU-55 |
| GET | `/api/v1/tratamientos/:id` | `tratamientos.ver` | HU-51 |
| POST | `/api/v1/tratamientos` | `tratamientos.crear` | HU-50 |
| PUT | `/api/v1/tratamientos/:id` (requiere `updatedAt`) | `tratamientos.editar` | HU-51 |
| PATCH | `/api/v1/tratamientos/:id/estado` | `tratamientos.cambiar_estado` | HU-52 |
| DELETE | `/api/v1/tratamientos/:id` | `tratamientos.eliminar` | HU-53 |

**Reglas:**
- **Precio**: En COP como número, mínimo $ 1.000 y con hasta 2 decimales (RN-12). El nombre es único.
- **Eliminar**: Un tratamiento usado no se elimina → 409 `TRATAMIENTO_EN_USO` con `sugerencia: 'desactivar'` (RN-13).

**Para las specs 008 (citas) y 010 (cobros):**
- Antes de crear una cita o un cobro, llamar a `tratamientoService.exigirActivo(idTratamiento)`, que rechaza los inactivos con 409 `TRATAMIENTO_INACTIVO`.
- Registrar el uso con `tratamientoService.usos.registrar('citas' | 'cobros', fn)` para que HU-53 lo detecte.

## Contrato de respuesta (C3)

Toda respuesta, de éxito o de error, tiene exactamente esta forma:

```json
{ "ok": true,  "data": { }, "meta": null, "error": null }
{ "ok": true,  "data": [ ], "meta": { "page": 1, "limit": 10, "total": 42 }, "error": null }
{ "ok": false, "data": null, "meta": null, "error": { "code": "VALIDACION", "message": "Hay campos inválidos", "details": { "email": "Obligatorio" } } }
```

**DELETE** responde `200 OK` con el sobre completo (`204` no admite cuerpo y rompería C3):

```json
{ "ok": true, "data": { "eliminado": true }, "meta": null, "error": null }
```

| Código | Cuándo |
|---|---|
| 200 | Consulta, actualización o eliminación exitosa |
| 201 | Recurso creado (POST) |
| 400 | Petición mal formada (p. ej. JSON inválido) |
| 401 | Sin token o token inválido/vencido |
| 403 | Sin permiso |
| 404 | No existe |
| 409 | Conflicto (duplicado, estado inválido, regla de negocio) |
| 422 | Validación de campos |
| 429 | Demasiados intentos de inicio de sesión (con `Retry-After`) |
| 500 | Error interno (sin detalles para el cliente) |

## Flujo de trabajo

- **Gitflow (C7):**
  - `main`: solo versiones estables.
  - `develop`: rama de integración.
  - `feature/<NNN-spec>`: una por spec, **creada desde `develop`** y fusionada de vuelta a `develop` por Pull Request revisado.
  - `develop` se fusiona a `main` al cerrar cada entrega.
- **Spec-Driven Development (Spec-Kit):** `/speckit.clarify` → `/speckit.plan` → `/speckit.tasks` → `/speckit.analyze` → `/speckit.implement`.
- **Commits:** Conventional Commits con trazabilidad, p. ej. `feat(roles): crear rol [HU-01][RF-ROL-01]`.
- Cualquier dependencia fuera de la constitución se justifica en el `plan.md` de la spec.
