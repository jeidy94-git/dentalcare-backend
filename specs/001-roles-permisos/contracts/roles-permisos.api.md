# Contrato de la API: Roles y permisos

Base: `/api/v1`. Todas las rutas exigen `Authorization: Bearer <jwt>` y el permiso indicado.

## Reglas comunes

- **Sobre C3**: Toda respuesta es `{ ok, data, meta, error }`.
- **Errores comunes**:

| Código | `error.code` | Cuándo |
|---|---|---|
| 401 | `TOKEN_REQUERIDO` | No se envió token |
| 401 | `TOKEN_INVALIDO` / `TOKEN_VENCIDO` | El token no es válido o expiró |
| 401 | `SESION_INVALIDA` | El usuario o su rol no están activos |
| 403 | `SIN_PERMISO` | El rol no tiene el permiso del endpoint |
| 404 | `ROL_NO_EXISTE` | El rol del `:id` no existe |
| 422 | `VALIDACION` | Hay campos inválidos (detalle en `details`) |

- **Identificadores**: Un `:id` que no sea un entero positivo → 422 `VALIDACION` con `details: { id }`.

### Objeto `Rol` (resumen)

```json
{ "idRol": 5, "nombreRol": "AUXILIAR", "descripcion": "Apoyo en consultorio", "esBase": false,
  "estado": "ACTIVO", "createdAt": "2026-11-27T10:00:00.000-05:00", "updatedAt": "2026-11-27T10:00:00.000-05:00" }
```

### Objeto `GrupoPermisos`

```json
{ "modulo": "citas", "permisos": [ { "idPermiso": 31, "accion": "ver", "nombre": "citas.ver", "descripcion": "…" } ] }
```

---

## GET /roles

Lista y busca roles (HU-03, HU-05 · FR-006, FR-008). Permiso: `roles.ver`.

- **Consulta**:
  - `page`: desde 1.
  - `limit`: 10 por defecto, máximo 100.
  - `q`: busca en el nombre, sin importar mayúsculas.
  - `estado`: `ACTIVO` o `INACTIVO`.
- **200**:

```json
{ "ok": true,
  "data": [ { "…Rol": "…", "totalUsuarios": 3 } ],
  "meta": { "page": 1, "limit": 10, "total": 5 },
  "error": null }
```

- Sin coincidencias → 200 con `data: []` y `meta.total: 0`. El frontend muestra «No se encontraron roles».

## GET /roles/:id

Detalle del rol (HU-02 esc. 1, HU-04 · FR-007). Permiso: `roles.ver`.

- **200**: `data` es `Rol` más:
  - `usuarios`: `[{ idUsuario, nombre, apellido, correo, estado }]` (desde la spec 002; antes `email`).
  - `totalUsuariosActivos`: lo usa la confirmación de FR-010.
  - `modulos`: `GrupoPermisos[]`.
- **404**: `ROL_NO_EXISTE` («Rol no encontrado»).

## POST /roles

Registra un rol (HU-01 · FR-001, FR-002, FR-015). Permiso: `roles.crear`.

- **Cuerpo**:

```json
{ "nombreRol": "Auxiliar", "descripcion": "≤120", "estado": "ACTIVO", "permisos": [31, 32] }
```

`estado` es opcional y vale `ACTIVO` por defecto. `nombreRol` se guarda sin espacios a los lados y en MAYÚSCULAS, como los roles base («Auxiliar» → `AUXILIAR`); la unicidad no distingue mayúsculas.

- **201**: El detalle del rol, igual que en GET /roles/:id.
- **409**: `ROL_DUPLICADO` («Ya existe un rol con ese nombre»), con `details: { nombreRol }`.
- **422**: `VALIDACION` (campos vacíos, nombre de más de 40 caracteres, permisos vacíos) o `PERMISO_NO_EXISTE`.

## PUT /roles/:id

Edita un rol (HU-02 · FR-003, FR-004, FR-005). Permiso: `roles.editar`.

- **Cuerpo**:

```json
{ "nombreRol": "…", "descripcion": "…", "permisos": [31, 32], "updatedAt": "2026-11-27T10:00:00.000-05:00" }
```

`permisos` es opcional; si se envía, reemplaza el conjunto completo.

- **200**: El detalle del rol con el nuevo `updatedAt`.
- **409**:
  - `DATOS_DESACTUALIZADOS`: el `updatedAt` no coincide; hay que recargar.
  - `ROL_DUPLICADO`.
  - `ROL_BASE`: se intentó renombrar un rol base.
  - `ROL_INACTIVO`.
  - `PERMISO_PROTEGIDO`: la lista `permisos` le quita al ADMINISTRADOR un permiso `roles.*` (RN-25).
- **422**: `VALIDACION`, que incluye `updatedAt` obligatorio.

## PATCH /roles/:id/estado

Activa o inactiva un rol (HU-06 · FR-009, FR-010, FR-011, RN-03). Permiso: `roles.cambiar_estado`.

- **Cuerpo**: `{ "estado": "INACTIVO" }`
- **200**:

```json
{ "ok": true, "data": { "rol": { "…Rol": "…" }, "usuariosInactivados": 3 }, "meta": null, "error": null }
```

- **409**:
  - `ROL_BASE`: se intentó inactivar un rol base.
  - `MISMO_ESTADO`.
- **422**: `VALIDACION`.

## DELETE /roles/:id

Elimina un rol (HU-07 · FR-012, FR-013, RN-01, RN-03). Permiso: `roles.eliminar`.

- **200**:

```json
{ "ok": true, "data": { "eliminado": true }, "meta": null, "error": null }
```

- **409**:
  - `ROL_BASE`.
  - `ROL_CON_USUARIOS`, con `details: { totalUsuarios }`.

## GET /permisos

Catálogo completo agrupado por módulo, sin paginar (HU-08 esc. 1 · FR-014). Permiso: `roles.ver`.

- **200**: `data` es `GrupoPermisos[]`, ordenado por módulo y acción. `meta` es `{ "total": 52 }`.

## GET /roles/:id/permisos

Permisos del rol agrupados por módulo (HU-10 · FR-018). Permiso: `roles.ver`.

- **200**: `data` es `GrupoPermisos[]`.

## PUT /roles/:id/permisos

Reemplaza los permisos del rol (HU-08 · FR-014, FR-015). Permiso: `roles.editar`.

- **Cuerpo**: `{ "permisos": [31, 32], "updatedAt": "…" }`. `updatedAt` es opcional; si se envía, se aplica el bloqueo optimista.
- **200**: `data` es `GrupoPermisos[]`. El rol recibe un nuevo `updatedAt`.
- **409**: `ROL_INACTIVO`, `DATOS_DESACTUALIZADOS` o `PERMISO_PROTEGIDO` (RN-25).
- **422**: `VALIDACION` (lista vacía) o `PERMISO_NO_EXISTE`.

## DELETE /roles/:id/permisos/:idPermiso

Retira un permiso del rol (HU-09 · FR-016, FR-017). Permiso: `roles.editar`.

- **200**: `{ "eliminado": true }`.
- **404**: `PERMISO_NO_ASIGNADO`.
- **409**:
  - `ULTIMO_PERMISO` (RN-02).
  - `ROL_INACTIVO`.
  - `PERMISO_PROTEGIDO`: permiso `roles.*` del ADMINISTRADOR (RN-25).
