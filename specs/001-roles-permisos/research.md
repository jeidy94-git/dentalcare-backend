# Investigación (Phase 0): Roles y permisos

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-27

Cada decisión resuelve una incógnita técnica del plan. Las reglas de negocio vienen de la spec y de sus aclaraciones del 2026-11-27; aquí no se agrega ninguna regla nueva.

---

## R-01 · Catálogo de permisos `modulo.accion`

- **Decisión**: El catálogo tiene un permiso por cada par (módulo, acción). Los módulos usan el nombre corto de cada spec en kebab-case:
  - `roles`, `usuarios`, `especialistas`, `horarios`, `pacientes`, `tratamientos`, `citas`, `historia-clinica`, `cobros`, `insumos`: las 5 acciones genéricas (`ver`, `crear`, `editar`, `cambiar_estado`, `eliminar`).
  - `cobros`: además `anular` (spec 010).
  - `tablero`: solo `ver` (spec 012, de solo lectura).
  - Total: 52 permisos.
- **Justificación**: La entrada de la spec define que un módulo tiene los permisos «ver, crear, editar, cambiar estado, eliminar», y el ENUM `accion` incluye `anular`. `acceso` (spec 003) no es un recurso administrable, así que no tiene permisos.
- **Alternativas descartadas**:
  - Sembrar solo el módulo `roles`: los roles base Recepcionista, Especialista y Paciente quedarían sin permisos e incumplirían RN-02.
  - Conservar los 11 permisos gruesos: descartado por el PO.
- **Pendiente para otras specs**: Cada spec confirma o depura en su rama las acciones de su módulo (por ejemplo, si `tablero` necesita algo más que `ver`) y lo registra en `CAMBIOS.md`.

## R-02 · Permisos iniciales de los roles base

Para cumplir RN-02, cada permiso grueso de la semilla actual se traduce al nuevo catálogo. Es una asignación **de transición**: cada spec la confirma cuando implementa su módulo.

| Permiso anterior | Permisos nuevos |
|---|---|
| CREAR_CITA | `citas.ver`, `citas.crear` |
| CANCELAR_CITA | `citas.cambiar_estado` |
| VER_HISTORIA_CLINICA | `historia-clinica.ver` |
| EDITAR_HISTORIA_CLINICA | `historia-clinica.crear` (la historia nunca se sobrescribe: se agregan anotaciones) |
| GESTIONAR_USUARIOS | `usuarios.*` (5 acciones) |
| REGISTRAR_PAGO | `cobros.ver`, `cobros.crear` |
| GESTIONAR_PACIENTES | `pacientes.ver`, `pacientes.crear`, `pacientes.editar`, `pacientes.cambiar_estado` |
| GESTIONAR_SERVICIOS | `tratamientos.*` (5 acciones) |
| GESTIONAR_ESPECIALISTAS | `especialistas.*` y `horarios.*` |
| REGISTRAR_NOVEDAD | `horarios.ver`, `horarios.crear` |
| GESTIONAR_NOVEDADES | `horarios.*` |

Resultado:
- **ADMINISTRADOR**: los 52 permisos.
- **RECEPCIONISTA**: citas (ver, crear, cambiar_estado), cobros (ver, crear), pacientes (ver, crear, editar, cambiar_estado) y horarios (ver, crear).
- **ESPECIALISTA**: citas (ver, crear, cambiar_estado), historia-clinica (ver, crear) y horarios (ver, crear).
- **PACIENTE**: citas (ver, crear, cambiar_estado).

## R-03 · Bloqueo optimista con `updated_at`

- **Decisión**: `ROL.updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`.
  - `PUT /roles/:id` exige `updatedAt`, que es el valor recibido al abrir el formulario.
  - La actualización es **atómica**: `UPDATE ROL SET … , updated_at = CURRENT_TIMESTAMP(3) WHERE id_rol = ? AND updated_at = ?`. Si `affectedRows = 0` y el rol existe → 409 `DATOS_DESACTUALIZADOS`.
- **Detalles**:
  - Se usa precisión de milisegundos para que dos ediciones en el mismo segundo no pasen desapercibidas.
  - `updated_at` se fija explícitamente en cada escritura porque `ON UPDATE` no se dispara cuando los valores no cambian ni cuando solo cambia `ROL_PERMISO`. Así, cambiar los permisos también «toca» el rol.
  - mysql2 envía las fechas con milisegundos y el pool usa la zona `-05:00` (America/Bogota). La API devuelve `updatedAt` en ISO-8601.
- **Alternativa descartada**: Comparar en JavaScript después de un SELECT, porque deja una carrera entre la lectura y la escritura.

## R-04 · Autenticación y autorización sin el login (spec 003)

- **Decisión**: Esta spec crea dos middlewares:
  - `autenticar`: lee `Authorization: Bearer <jwt>`, lo verifica con `JWT_SECRET` y toma `sub` como `id_usuario`.
  - `autorizar(...permisos)`: comprueba que el usuario tenga los permisos que exige el endpoint.
- **Funcionamiento**:
  1. En **cada petición** se consulta el usuario y su rol. Si el usuario o el rol no están `ACTIVO` → 401 `SESION_INVALIDA`.
  2. Luego se consultan los nombres de los permisos del rol y se guardan en `req.usuario.permisos` (un `Set`).
  3. Si falta un permiso → 403 `SIN_PERMISO`.
- **Justificación**:
  - FR-016 exige que retirar un permiso surta efecto en la siguiente petición, y si los permisos viajaran dentro del token no se podría cumplir.
  - Política de denegación por defecto (principio III): todo endpoint de negocio declara su permiso.
- **Pruebas**: Firman el JWT con el `JWT_SECRET` de prueba, sin pasar por el login.
- **Pendiente para la spec 003**: Agregar la verificación de tokens revocados (logout), que hoy vive en `services/acceso.js`.
- **Costo**: Dos consultas indexadas por petición (PK de USUARIO y PK compuesta de ROL_PERMISO). Es aceptable para un consultorio y se puede optimizar si un perfil lo demuestra.

## R-05 · Permiso exigido por cada endpoint

| Endpoint | Permiso |
|---|---|
| `GET /roles`, `GET /roles/:id`, `GET /roles/:id/permisos`, `GET /permisos` | `roles.ver` |
| `POST /roles` | `roles.crear` |
| `PUT /roles/:id`, `PUT /roles/:id/permisos`, `DELETE /roles/:id/permisos/:idPermiso` | `roles.editar` |
| `PATCH /roles/:id/estado` | `roles.cambiar_estado` |
| `DELETE /roles/:id` | `roles.eliminar` |

## R-06 · Capas, nombres de archivo y código anterior

- **Decisión**: La estructura por capas pedida por el equipo es `routes → controllers → services → models`. `models/` contiene **solo SQL** y hace la conversión de filas `snake_case` a objetos `camelCase`. Los archivos llevan sufijo de capa:
  - `rol.routes.js`
  - `rol.controller.js`
  - `rol.service.js`
  - `rol.model.js`
- **Código anterior**:
  - `services/rol.js` y `services/permiso.js` se reemplazan por `rol.service.js` y `permiso.service.js`. Se conservan las funciones que usan otros módulos (`idPorNombre`, `nombresPorRol`, `ROLES_BASE`) y se actualizan los `require` de `acceso.js` y `especialista.js`.
  - Las clases de entidad `models/Rol.js`, `models/Permiso.js` y `models/RolPermiso.js` se eliminan, porque la conversión pasa al modelo SQL. Además, en Windows `Rol.js` y `rol.model.js` no chocan, pero sí chocarían `Rol.js` y `rol.js`.
- **Transacciones**: Cada función del modelo recibe un ejecutor opcional (`db` o el `tx` de `db.transaccion`). Así el servicio compone operaciones de varias tablas en una sola transacción (principio IV).

## R-07 · Validación de entradas

- **Decisión**: Se usa el `Validador` propio de `src/utils/validacion.js`, que acumula errores por campo y lanza 422 con `details`.
- **Alternativa descartada**: express-validator, Joi o Zod, que la constitución permite como «una librería de validación». El equipo pidió limitar las dependencias, y `Validador` ya cubre texto, enteros, listas y fechas. Queda justificado en *Complexity Tracking*.

## R-08 · Base de datos para desarrollo y pruebas

- **Decisión**: `schema.sql` deja de fijar la base (se quitan `CREATE DATABASE` y `USE`) y se vuelve idempotente: `SET FOREIGN_KEY_CHECKS=0` más `DROP TABLE IF EXISTS` de **sus propias** tablas en orden inverso.
  - Desarrollo: base nueva `dentalcare_dev`, para no tocar la base v2 existente `dentalcare_bd`, que tiene datos.
  - Pruebas de integración: base `dentalcare_test`. Un `globalSetup` de Jest la crea si no existe y la recarga con `schema.sql` + `seed.sql` usando una conexión `multipleStatements` exclusiva de las pruebas.
- **`USUARIO`**: Entra a `schema.sql` en esta spec con la misma estructura que tiene hoy, porque RN-03 (inactivar usuarios del rol) y `autenticar` la necesitan. Su CRUD y sus columnas adicionales son de la spec 002.
- **Semilla**:
  - ROL: 4 roles base + `AUXILIAR` (no base y sin usuarios).
  - PERMISO: los 52 permisos de R-01.
  - ROL_PERMISO: la asignación de R-02 (al menos un permiso por rol).
  - USUARIO: 5 usuarios (al menos uno por rol) tomados de la semilla v2, con su hash bcrypt.

## R-09 · Respuestas

- Todo sale con el sobre C3 a través de `utils/respuesta.js`.
- `DELETE` → 200 `{ eliminado: true }` (constitución v1.0.1).
- `POST` → 201.
- `GET /permisos` devuelve el catálogo completo **agrupado por módulo y sin paginar**, porque HU-08 exige verlo completo y paginar rompería los grupos. Está justificado en *Complexity Tracking*.

## R-10 · RN-04: permisos protegidos del ADMINISTRADOR (aprobada por el PO el 2026-11-27)

- **Decisión**: El servicio rechaza con 409 `PERMISO_PROTEGIDO` cualquier operación que deje al rol base ADMINISTRADOR sin alguno de los 5 permisos `roles.*`:
  - Retirar un permiso (`DELETE /roles/:id/permisos/:idPermiso`).
  - Reemplazar sus permisos (`PUT /roles/:id/permisos`).
  - Editar el rol con la lista `permisos` (`PUT /roles/:id`).
- **Cómo se identifica**: El rol se reconoce por `es_base = 1` y `nombre_rol = 'ADMINISTRADOR'`, y los permisos por `modulo = 'roles'`. No se usan ids fijos.
- **Justificación**: Sin esos permisos nadie podría volver a administrar roles (bloqueo del sistema).
