# Modelo de datos (Phase 1): Roles y permisos

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md)

MySQL 8 · InnoDB · `utf8mb4`. Las columnas van en `snake_case` y la API en `camelCase`.

## Diagrama

```
ROL 1 ──< ROL_PERMISO >── 1 PERMISO
 1
 └──< USUARIO   (id_rol obligatorio; CRUD en spec 002)
```

## ROL

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_rol | INT | PK, AUTO_INCREMENT | `idRol` |
| nombre_rol | VARCHAR(40) | NOT NULL, UNIQUE (colación `_ci`: sin distinguir mayúsculas) | `nombreRol` |
| descripcion | VARCHAR(120) | NULL | `descripcion` |
| es_base | TINYINT(1) | NOT NULL DEFAULT 0 | `esBase` (boolean) |
| estado | VARCHAR(20) | NOT NULL DEFAULT 'ACTIVO', CHECK IN ('ACTIVO','INACTIVO') | `estado` |
| created_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) | `createdAt` |
| updated_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) | `updatedAt` (bloqueo optimista) |

**Validaciones (servidor)**:
- `nombreRol`: obligatorio, 3–40 caracteres, sin espacios a los lados, único.
- `descripcion`: hasta 120 caracteres.
- `estado`: `ACTIVO` o `INACTIVO`, sin importar mayúsculas.
- `permisos`: arreglo con al menos un id existente.

**Transiciones de estado**:

```
ACTIVO ──(PATCH estado=INACTIVO, no base)──> INACTIVO   [inactiva sus usuarios ACTIVO: RN-03]
INACTIVO ──(PATCH estado=ACTIVO)──────────> ACTIVO       [los usuarios NO se reactivan: HU-06 esc. 2]
```

**Restricciones de negocio**:
- Un rol `INACTIVO` no se edita ni cambia sus permisos (409 `ROL_INACTIVO`), porque en el listado solo tiene «Ver» y «Activar» (HU-03 esc. 2).
- Un rol base no se renombra, no se inactiva y no se elimina (RN-01, FR-011, FR-013).

## PERMISO

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_permiso | INT | PK, AUTO_INCREMENT | `idPermiso` |
| modulo | VARCHAR(40) | NOT NULL | `modulo` |
| accion | ENUM('ver','crear','editar','cambiar_estado','eliminar','anular') | NOT NULL | `accion` |
| nombre | VARCHAR(80) | NOT NULL, UNIQUE, igual a `modulo.accion` | `nombre` |
| descripcion | VARCHAR(255) | NULL | `descripcion` |
| created_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) | — |
| updated_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) | — |

- Además: `UNIQUE (modulo, accion)`.
- Es un catálogo de solo lectura desde la API; solo cambia por `seed.sql`, con su entrada en `CAMBIOS.md`.

## ROL_PERMISO

| Columna | Tipo | Restricciones |
|---|---|---|
| id_rol | INT | PK(1), FK → ROL.id_rol ON DELETE CASCADE ON UPDATE CASCADE |
| id_permiso | INT | PK(2), FK → PERMISO.id_permiso ON DELETE CASCADE ON UPDATE CASCADE, INDEX |
| created_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) |

Es una tabla intermedia, así que la eliminación es física (constitución, principio II).

## USUARIO (solo lo que usa esta spec)

Misma estructura que la BD v2, sin cambios en esta spec:

| Columna | Tipo | Restricciones |
|---|---|---|
| id_usuario | INT | PK, AUTO_INCREMENT |
| id_rol | INT | NOT NULL, FK → ROL.id_rol ON UPDATE CASCADE (**sin** ON DELETE CASCADE) |
| email | VARCHAR(100) | NOT NULL, UNIQUE |
| password_hash | VARCHAR(255) | NOT NULL, CHECK de formato bcrypt |
| estado | VARCHAR(20) | NOT NULL DEFAULT 'ACTIVO', CHECK IN ('ACTIVO','INACTIVO') |
| fecha_creacion | DATETIME | DEFAULT CURRENT_TIMESTAMP |

Esta spec solo usa la tabla en tres casos:
- Para contar o listar los usuarios de un rol.
- Para inactivarlos (RN-03).
- Para autenticar (usuario `ACTIVO` con rol `ACTIVO`).

## Datos semilla (seed.sql)

| Tabla | Registros |
|---|---|
| ROL | ADMINISTRADOR, RECEPCIONISTA, ESPECIALISTA, PACIENTE (`es_base=1`) + AUXILIAR (`es_base=0`, sin usuarios) |
| PERMISO | 52: 10 módulos × 5 acciones + `cobros.anular` + `tablero.ver` (research R-01) |
| ROL_PERMISO | Según research R-02 |
| USUARIO | admin@dentalcare.com (ADMINISTRADOR), recepcion@dentalcare.com (RECEPCIONISTA), dr.roberto@dentalcare.com (ESPECIALISTA), andres.galvis@gmail.com y carolina.villa@hotmail.com (PACIENTE), con su hash bcrypt de la v2 |
