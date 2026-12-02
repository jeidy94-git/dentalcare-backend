# Investigación (Phase 0): Tratamientos

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-28

Las reglas vienen de la spec y de sus aclaraciones del 2026-11-28 (RN-12 y RN-13).

---

## R-01 · Tabla TRATAMIENTO (reemplaza SERVICIO de la v2)

- **Decisión** (aprobada por el PO): La tabla se crea con los nombres de la spec:
  - `id_tratamiento`.
  - `nombre` VARCHAR(40) UNIQUE.
  - `descripcion` VARCHAR(120).
  - `precio` DECIMAL(12,2), con CHECK ≥ 1000.
  - `duracion_min` SMALLINT UNSIGNED, DEFAULT 30, con CHECK 15–240.
  - `estado`, `created_at` y `updated_at`.
- **Se descarta**: `codigo_servicio`, porque no está en la spec.
- **Semilla**: Los 5 servicios de la v2 con duraciones de demostración, más uno inactivo para la demo de HU-52 y HU-54.

## R-02 · Precio en COP

- **Validación**: Número finito, ≥ 1.000, ≤ 9.999.999.999,99 y con un máximo de 2 decimales. Se rechazan los textos no numéricos y los valores como `"1e3"`.
- **Lectura**: mysql2 devuelve los DECIMAL como texto. El modelo los convierte a `Number`, y la API recibe y devuelve números; el rango es seguro para `Number`.
- **Búsqueda**:
  - `precioMin` y `precioMax` son opcionales, numéricos y ≥ 0.
  - Si vienen los dos, `precioMin` ≤ `precioMax`; si no → 422 `VALIDACION` con `details.precioMin`.

## R-03 · Uso del tratamiento: registro de verificadores reutilizable (HU-53, RN-13)

- **Decisión**: La lógica del punto de extensión de la spec 002 se extrae a una fábrica `utils/registro-verificadores.js`: `crearRegistro()` devuelve `{ registrar, buscar, limpiar }`.
  - `pendientes.service` (spec 002) pasa a usarla **sin cambiar su comportamiento**: sus pruebas siguen pasando tal cual.
  - `tratamiento.service` crea su propio registro `usos`, con los tipos `citas` y `cobros`. Las specs 008 y 010 registrarán ahí sus verificadores.
- **Eliminar**: Si `usos.buscar(id)` devuelve algo → 409 `TRATAMIENTO_EN_USO`, con `details: { usos, sugerencia: 'desactivar' }`. Si no, borrado físico.
- **Respaldo de integridad**: Cuando existan, CITA y VENTA tendrán una FK sin ON DELETE hacia TRATAMIENTO. Si un verificador faltara, MySQL igual impediría el borrado y el manejador global respondería 409 `REGISTRO_EN_USO` (spec 002).

## R-04 · Solo tratamientos activos en citas y cobros (RN-12, SC-002)

- `tratamiento.service.exigirActivo(idTratamiento)` devuelve el tratamiento, o lanza:
  - 404 `TRATAMIENTO_NO_EXISTE`.
  - 409 `TRATAMIENTO_INACTIVO`.
- Lo llamarán los servicios de las specs 008 y 010 al crear citas o cobros. En esta spec se prueba de forma unitaria.

## R-05 · Permisos (confirmación de R-02 de la spec 001)

| Endpoint | Permiso | Actores con la semilla |
|---|---|---|
| `GET /tratamientos` y `GET /tratamientos/:id` | `tratamientos.ver` | Administrador, **Recepcionista** (nuevo) |
| `POST /tratamientos` | `tratamientos.crear` | Administrador |
| `PUT /tratamientos/:id` | `tratamientos.editar` | Administrador |
| `PATCH /tratamientos/:id/estado` | `tratamientos.cambiar_estado` | Administrador |
| `DELETE /tratamientos/:id` | `tratamientos.eliminar` | Administrador |

- `GET /tratamientos/:id` no está en la tabla de la spec, pero lo pide HU-51 esc. 1 («al abrir Editar veo sus datos actuales»). Además, entrega el `updatedAt` que necesita el bloqueo optimista.

## R-06 · Bloqueo optimista en la edición

- Es el mismo mecanismo de las specs 001 y 002: `UPDATE … WHERE id_tratamiento = ? AND updated_at = ?`. Si no hay filas afectadas → 409 `DATOS_DESACTUALIZADOS`.
- `updatedAt` es obligatorio en el PUT.
- Un tratamiento **inactivo sí se puede editar**: la spec no lo prohíbe (a diferencia de usuarios y roles), y se puede corregir antes de reactivarlo.

## R-07 · Listado y búsqueda (HU-54, HU-55)

- **Paginación**: `page`/`limit`, con 10 por defecto y máximo 100.
- **Filtros**:
  - `q`: busca en el nombre con `LIKE`, con los comodines escapados.
  - `estado`.
  - `precioMin` / `precioMax`.
- **Orden**: Por nombre.
- **Sin coincidencias**: 200 con `data: []` y `meta.total: 0`. El mensaje «No hay tratamientos registrados» lo muestra el frontend.

## R-08 · Código v2

- `legacy/services/servicio.js` y `legacy/models/Servicio.js` se eliminan al cerrar la spec y se registra en `legacy/README.md`.

## R-09 · Rama

- `feature/007-tratamientos` sale de `feature/003-gestion-acceso` (decisión del equipo), no de `develop`, porque el PR #3 aún está en revisión.
- Su PR apuntará a `develop` **después** de que se fusione el #3. Así solo mostrará los commits de la 007; si hiciera falta, se rehace sobre `develop` actualizado.
