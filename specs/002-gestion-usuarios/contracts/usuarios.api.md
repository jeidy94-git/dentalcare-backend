# Contrato de la API: Gestión de usuarios

Base: `/api/v1`. Todas las rutas exigen `Authorization: Bearer <jwt>`.

## Reglas comunes

- **Sobre C3**: Toda respuesta es `{ ok, data, meta, error }`.
- **Errores comunes**: Los de la spec 001 (401, 403 `SIN_PERMISO`, 422 `VALIDACION`), más `404 USUARIO_NO_EXISTE`.
- **Contraseña**: Ninguna respuesta incluye la contraseña ni su hash.

### Objeto `Usuario`

```json
{ "idUsuario": 16, "nombre": "Andrés", "apellido": "Galvis", "correo": "andres.galvis@gmail.com",
  "tipoDocumento": "CC", "numeroDocumento": "1036000101", "celular": "3001110001",
  "direccion": "Calle 10 # 43-12", "ciudad": "Rionegro", "idRol": 4, "nombreRol": "PACIENTE",
  "estado": "ACTIVO", "createdAt": "…-05:00", "updatedAt": "…-05:00" }
```

---

## POST /usuarios

Registra un usuario (HU-11 · FR-001, FR-002, RN-04, RN-26). Permiso: `usuarios.crear`.

- **Cuerpo**: Los campos de `Usuario` sin id, estado ni fechas, más `contrasena`.
- **201**: El `Usuario` creado, en estado ACTIVO.
- **403**: `SIN_PERMISO` si el rol es ADMINISTRADOR y el actor no tiene `roles.editar` (RN-26).
- **409**: `DUPLICADO`, con `details` que nombra el campo repetido (`{ correo }`, `{ celular }` y/o `{ numeroDocumento }`).
- **422**: `VALIDACION` (campos vacíos, sin rol, rol inexistente o inactivo, contraseña débil).

## GET /usuarios

Lista y busca usuarios (HU-12, HU-13 · FR-003, FR-004). Permiso: `usuarios.ver`.

- **Consulta**:
  - `page`, `limit`: 10 por defecto, máximo 100.
  - `q`: busca en nombre, apellido, documento, correo, celular y nombre del rol.
  - `rol`: id del rol.
  - `estado`: `ACTIVO` o `INACTIVO`.
- **200**: `data` es `Usuario[]` y `meta` es `{ page, limit, total }`. Sin coincidencias → `data: []`.

## GET /usuarios/me · PUT /usuarios/me

Mi perfil (HU-18 · FR-011). Solo exige estar autenticado.

- **GET 200**: El `Usuario` autenticado.
- **PUT**:
  - **Cuerpo**: Campos personales + `updatedAt`. `idRol` y `estado` se ignoran.
  - **200**: El `Usuario` actualizado.
  - **409**: `DUPLICADO` o `DATOS_DESACTUALIZADOS`.
  - **422**: `VALIDACION` (campo vacío).

## GET /usuarios/:id

Detalle de un usuario (HU-14 · FR-005). Permiso: `usuarios.ver`.

- **200**: El `Usuario`.
- **404**: `USUARIO_NO_EXISTE`.
- **422**: `:id` inválido.

## PUT /usuarios/:id

Edita un usuario (HU-15 · FR-006, FR-007, RN-04, RN-26, RN-27). Permiso: `usuarios.editar`.

- **Cuerpo**: Los campos de `Usuario` (incluido `idRol`) + `updatedAt`. No incluye la contraseña.
- **200**: El `Usuario` actualizado.
- **403**: `SIN_PERMISO` (RN-26: cambio de rol, o cuenta de administrador sin `roles.editar`).
- **409**:
  - `USUARIO_INACTIVO`.
  - `DUPLICADO`.
  - `DATOS_DESACTUALIZADOS`.
  - `ULTIMO_ADMINISTRADOR` (RN-27: quitarle el rol al último administrador).
- **422**: `VALIDACION`.

## PATCH /usuarios/:id/estado

Activa o inactiva un usuario (HU-16 · FR-008, FR-009, RN-26, RN-27). Permiso: `usuarios.cambiar_estado`.

- **Cuerpo**: `{ "estado": "INACTIVO" }`
- **200**: El `Usuario` con su nuevo estado. Un usuario inactivo recibe 401 `SESION_INVALIDA` en su siguiente petición (FR-009).
- **403**: `SIN_PERMISO` (RN-26).
- **409**:
  - `MISMO_ESTADO`.
  - `ROL_INACTIVO`: se intenta activar un usuario cuyo rol está inactivo.
  - `ULTIMO_ADMINISTRADOR`.
  - `CITAS_POR_REASIGNAR`: lleva `details.citas` y se activa con la spec 008.
- **422**: `VALIDACION`.

## DELETE /usuarios/:id

Elimina un usuario (HU-17 · FR-010, RN-05, RN-26, RN-27). Permiso: `usuarios.eliminar`.

- **200**: `{ "eliminado": true }`.
- **403**: `SIN_PERMISO` (RN-26).
- **409**:
  - `USUARIO_ACTIVO`: solo se eliminan usuarios inactivos.
  - `USUARIO_CON_PENDIENTES`: lleva `details.pendientes` (citas o cobros, specs 008 y 010).

## GET /reportes/usuarios

Reporte de usuarios (HU-19 · FR-012). Permisos: `usuarios.ver` **y** `usuarios.crear`.

- **Consulta**:
  - `rol`: opcional.
  - `estado`: opcional.
  - `formato`: `json` (por defecto), `csv` o `pdf`.
- **200 (`json`)**:

```json
{ "usuarios": [ "…" ],
  "totales": { "total": 6, "porEstado": { "ACTIVO": 5, "INACTIVO": 1 },
               "porRol": [ { "idRol": 3, "nombreRol": "ESPECIALISTA", "activos": 1, "inactivos": 1, "total": 2 } ] },
  "filtros": { "rol": null, "estado": null } }
```

- **200 (`csv`)**: `data` es `{ "nombreArchivo": "usuarios-2026-11-28.csv", "tipoContenido": "text/csv;charset=utf-8", "contenido": "﻿Nombre;Apellido;…" }`.
- **422**: `FORMATO_NO_SOPORTADO` para `formato=pdf` («Use la vista de impresión del frontend») o para un formato desconocido.

## Cambio en el contrato de la spec 001

En `GET /roles/:id`, `usuarios[]` pasa de `{ idUsuario, email, estado }` a `{ idUsuario, nombre, apellido, correo, estado }` (research R-01).
