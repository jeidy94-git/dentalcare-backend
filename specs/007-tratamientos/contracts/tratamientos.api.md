# Contrato de la API: Tratamientos

Base: `/api/v1`. Todas las rutas exigen `Authorization: Bearer <jwt>` y el permiso indicado. Toda respuesta es el sobre C3.

### Objeto `Tratamiento`

```json
{ "idTratamiento": 3, "nombre": "Resina estética", "descripcion": "Obturación en resina fotocurable",
  "precio": 90000, "duracionMin": 45, "estado": "ACTIVO", "createdAt": "…-05:00", "updatedAt": "…-05:00" }
```

## GET /tratamientos

Lista y busca tratamientos (HU-54, HU-55 · FR-006, FR-007). Permiso: `tratamientos.ver`.

- **Consulta**:
  - `page`, `limit`: 10 por defecto, máximo 100.
  - `q`: busca en el nombre.
  - `estado`: `ACTIVO` o `INACTIVO`.
  - `precioMin`, `precioMax`.
- **200**: `data` es `Tratamiento[]` y `meta` es `{ page, limit, total }`. Sin registros → `data: []` y `total: 0`.
- **422**: `VALIDACION` (estado inválido, precios no numéricos o negativos, o `precioMin` > `precioMax`).

## GET /tratamientos/:id

Datos actuales para editar (HU-51 esc. 1). Permiso: `tratamientos.ver`.

- **200**: El `Tratamiento`.
- **404**: `TRATAMIENTO_NO_EXISTE`.
- **422**: `:id` inválido.

## POST /tratamientos

Crea un tratamiento (HU-50 · FR-001, FR-002, RN-12). Permiso: `tratamientos.crear`.

- **Cuerpo**:

```json
{ "nombre": "Resina en una superficie", "precio": 120000, "descripcion": "…", "duracionMin": 45 }
```

`duracionMin` es opcional y vale 30 por defecto.

- **201**: El `Tratamiento`, en estado ACTIVO.
- **409**: `TRATAMIENTO_DUPLICADO`, con `details: { nombre }`.
- **422**: `VALIDACION` (precio < 1.000, nombre fuera de 3–40 caracteres, duración fuera de 15–240…).

## PUT /tratamientos/:id

Edita un tratamiento (HU-51 · FR-003). Permiso: `tratamientos.editar`.

- **Cuerpo**: Los campos de creación más `updatedAt`, que es obligatorio.
- **200**: El `Tratamiento` actualizado.
- **404**: `TRATAMIENTO_NO_EXISTE`.
- **409**: `TRATAMIENTO_DUPLICADO` o `DATOS_DESACTUALIZADOS`.
- **422**: `VALIDACION`.

## PATCH /tratamientos/:id/estado

Activa o inactiva un tratamiento (HU-52 · FR-004). Permiso: `tratamientos.cambiar_estado`.

- **Cuerpo**: `{ "estado": "INACTIVO" }`
- **200**: El `Tratamiento`.
- **409**: `MISMO_ESTADO`.
- **422**: `VALIDACION`.

## DELETE /tratamientos/:id

Elimina un tratamiento sin uso (HU-53 · FR-005, RN-13). Permiso: `tratamientos.eliminar`.

- **200**: `{ "eliminado": true }`.
- **404**: `TRATAMIENTO_NO_EXISTE`.
- **409**: `TRATAMIENTO_EN_USO` («ofrece desactivarlo»), con este `details`:

```json
{ "usos": [ { "tipo": "citas", "cantidad": 3, "detalle": [ "…" ] } ], "sugerencia": "desactivar" }
```

## Para las specs 008 (citas) y 010 (cobros)

- **Al crear una cita o un cobro**: Llamar a `tratamientoService.exigirActivo(idTratamiento)`. Responde 404 `TRATAMIENTO_NO_EXISTE` o 409 `TRATAMIENTO_INACTIVO` (RN-12, SC-002).
- **Para HU-53**: Registrar el verificador de uso con `tratamientoService.usos.registrar('citas' | 'cobros', fn)`.
