# Investigación (Phase 0): Gestión de usuarios

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-28

Cada decisión resuelve una incógnita técnica. Las reglas vienen de la spec y de sus aclaraciones del 2026-11-28 (RN-04, RN-05, RN-26 y RN-27).

---

## R-01 · USUARIO concentra cuenta y datos personales

- **Decisión**: Se aplica el modelo de la spec (aclaración del PO):
  - Columnas: `nombre`, `apellido`, `correo`, `tipo_documento`, `numero_documento`, `celular`, `direccion`, `ciudad`, `id_rol`, `contrasena_hash`, `estado`, `created_at` y `updated_at`.
  - La tabla PERSONAL de la v2 no se crea.
  - Los datos v2 de PERSONAL y PACIENTE de los usuarios semilla pasan a USUARIO.
- **Impacto en la spec 001** (ya fusionada):
  - `usuario.model.buscarSesion` y `rol.model.listarUsuarios` pasan de `email` a `correo`.
  - El detalle de rol (`GET /roles/:id`) devuelve `usuarios[].correo` en lugar de `usuarios[].email`.
  - Se registra en `CAMBIOS.md` y en el contrato 001.
- **Alternativa descartada**: Mantener USUARIO solo como cuenta (modelo v2), descartada por el PO.

## R-02 · Permisos por actor (confirmación de R-02 de la spec 001)

| Endpoint | Permiso | Actores con la semilla |
|---|---|---|
| `POST /usuarios` | `usuarios.crear` | Administrador |
| `GET /usuarios`, `GET /usuarios/:id` | `usuarios.ver` | Administrador, Recepcionista |
| `PUT /usuarios/:id` | `usuarios.editar` | Administrador, Recepcionista |
| `PATCH /usuarios/:id/estado` | `usuarios.cambiar_estado` | Administrador, Recepcionista |
| `DELETE /usuarios/:id` | `usuarios.eliminar` | Administrador |
| `GET /reportes/usuarios` | `usuarios.ver` **y** `usuarios.crear` | Administrador |
| `GET` / `PUT /usuarios/me` | solo autenticación | todos |

- La semilla agrega a RECEPCIONISTA `usuarios.ver`, `usuarios.editar` y `usuarios.cambiar_estado` (HU-12 a HU-16 lo nombran como actor).
- **Reporte**: HU-19 es solo del Administrador y el catálogo no tiene una acción «reportar». Por eso se exigen dos permisos que hoy solo él combina, y no se agrega ninguna acción al ENUM.

## R-03 · RN-26: protección de cuentas de administrador (403)

- **Decisión**: El servicio recibe al **actor** (`req.usuario`, con su `Set` de permisos). Si el actor no tiene `roles.editar` → 403 `SIN_PERMISO`, con `details: { requeridos: ['roles.editar'], motivo }`, en cualquiera de estos casos:
  - El `idRol` nuevo es distinto del actual (cambio de rol).
  - El rol actual o el nuevo es ADMINISTRADOR (crear, editar, inactivar o eliminar una cuenta de administrador).
- **Por qué en el servicio y no en la ruta**: La regla depende de los datos (el rol del usuario objetivo), no solo del endpoint.
- **ADMINISTRADOR**: Se identifica por `nombre_rol = 'ADMINISTRADOR'` y `es_base = 1`, igual que RN-25.

## R-04 · RN-27: siempre queda un administrador activo (409)

- **Decisión**: Inactivar, eliminar o cambiar de rol a un usuario que hoy es ADMINISTRADOR y está ACTIVO se hace en una **transacción** con este orden:
  1. `SELECT id_usuario FROM USUARIO WHERE id_rol = :admin AND estado = 'ACTIVO' FOR UPDATE`.
  2. Si es el único → 409 `ULTIMO_ADMINISTRADOR`.
  3. Si no, se aplica el cambio.
- **Justificación**: El bloqueo `FOR UPDATE` evita la carrera en la que dos administradores se inactivan el uno al otro al mismo tiempo y no queda ninguno.

## R-05 · Punto de extensión para pendientes (RN-05, HU-16 esc. 3)

- **Decisión**: `services/pendientes.service.js` expone dos funciones:
  - `registrarVerificador(tipo, fn)`.
  - `buscar(idUsuario)`, que devuelve `[{ tipo, cantidad, detalle }]`.
- **Hoy**: No hay verificadores registrados, así que `buscar` devuelve `[]`.
- **Uso en esta spec**:
  - `DELETE /usuarios/:id` exige usuario INACTIVO (409 `USUARIO_ACTIVO`) y sin pendientes (409 `USUARIO_CON_PENDIENTES`, con la lista en `details`).
  - Inactivar consulta los pendientes de tipo `citas_futuras`. Si existen → 409 `CITAS_POR_REASIGNAR`, con las citas en `details`. Esto queda activo cuando la spec 008 registre su verificador.
- **Pruebas**: Las unitarias registran un verificador falso para probar ambos 409 desde ya.

## R-06 · Bloqueo optimista y edición

- `USUARIO.updated_at DATETIME(3)` y el mismo mecanismo atómico de la spec 001 (R-03): `UPDATE … WHERE id_usuario = ? AND updated_at = ?`.
- `PUT /usuarios/:id` y `PUT /usuarios/me` exigen `updatedAt` → 409 `DATOS_DESACTUALIZADOS`.
- Un usuario INACTIVO no se edita → 409 `USUARIO_INACTIVO` (FR-007).
- `PUT /usuarios/me` ignora `idRol` y `estado` aunque se envíen (FR-011).

## R-07 · Contraseña

- Validación: 8–30 caracteres, con al menos una mayúscula y un número.
- Hash con `bcryptjs`, costo 10 (RNF-SEG-02). La columna `contrasena_hash` mantiene el CHECK de formato bcrypt de la v2.
- Nunca se incluye en ningún SELECT de lectura. El modelo tiene listas de columnas explícitas, sin `SELECT *`.

## R-08 · Unicidad (RN-04)

- `UNIQUE` en `correo`, `numero_documento` y `celular`.
- El servicio verifica los tres **antes** de escribir y responde 409 `DUPLICADO`, con `details` indicando cuál o cuáles se repiten (HU-11 esc. 2: «indicando cuál»).
- La colación `_ci` hace que el correo no distinga mayúsculas. Además se guarda en minúsculas.
- Si dos peticiones simultáneas pasan la verificación, el `ER_DUP_ENTRY` de MySQL termina en el 409 genérico del manejador global.

## R-09 · Búsqueda y listado (HU-12, HU-13)

- `q` busca con `LIKE` (comodines escapados) en `nombre`, `apellido`, `numero_documento`, `correo`, `celular` y `nombre_rol`.
- Filtros exactos: `rol` (id) y `estado`.
- Paginación: `page`/`limit`, con 10 por defecto y máximo 100.
- Orden: `apellido`, `nombre`.

## R-10 · Reporte sin romper C3 (HU-19)

- **`formato=json`** (por defecto): `data` contiene `usuarios[]`, `totales` (`porEstado`, `porRol[]`, `total`) y los `filtros` aplicados.
- **`formato=csv`**: `data` es `{ nombreArchivo, tipoContenido: 'text/csv;charset=utf-8', contenido }`.
  - `contenido` lleva BOM UTF-8 y separador `;`, para que Excel en español lo abra bien.
  - El frontend crea el archivo con un `Blob`. Así **toda** respuesta sigue siendo el sobre C3 y no hace falta ninguna excepción.
- **`formato=pdf`** → 422 `FORMATO_NO_SOPORTADO` («Use la vista de impresión del frontend»).

## R-11 · Rutas

- `/usuarios/me` se declara **antes** de `/usuarios/:id`.
- `routes/reporte.routes.js` se monta en `/reportes`, preparado para los reportes de otras specs.

## R-12 · Código v2 anterior

- **Decisión**: Los servicios y modelos v2 que no se han reescrito se mueven a `BACKEND/legacy/{services,models}`, fuera de `src/`, como **material de referencia**:
  - Servicios: `acceso`, `cita`, `consulta`, `especialista`, `historiaClinica`, `horario`, `logAuditoria`, `metodoPago`, `novedadOperativa`, `odontograma`, `paciente`, `servicio`, `tablero` y `venta`.
  - Modelos: las clases de entidad.
  - `legacy/README.md` indica qué spec reescribe cada uno.
- **Justificación**: `personal.js` depende de la tabla PERSONAL, que deja de existir, y `acceso`, `especialista` y `paciente` dependen de `usuario.js`. Si se quedaran en `src/` tendrían `require` rotos. Ningún archivo de `src/` los carga hoy.
- **Se eliminan**: `services/usuario.js`, `services/personal.js`, `models/Usuario.js` y `models/Personal.js`, reemplazados por esta spec.
- **Alternativa descartada**: Mantener funciones de compatibilidad para el código v2. Sería deuda sobre código que no se ejecuta.
