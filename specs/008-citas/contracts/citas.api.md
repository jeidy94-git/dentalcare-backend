# Contrato de la API: Citas

Base: `/api/v1`. Toda respuesta es el sobre C3. Todas las rutas exigen `Authorization: Bearer`. Además del permiso, se aplica el **alcance por identidad** (research R-03): un paciente solo ve las suyas y un especialista solo su agenda; las escrituras de recepción son del personal.

### Objeto `Cita`

```json
{ "idCita": 7, "fecha": "2026-12-07", "horaInicio": "09:00", "horaFin": "09:45",
  "paciente": { "idPaciente": 1, "nombre": "Andrés", "apellido": "Galvis" },
  "especialista": { "idEspecialista": 1, "nombre": "Roberto", "apellido": "Martínez" },
  "tratamientos": [ { "idTratamiento": 2, "nombre": "Limpieza dental profunda", "precio": 120000 } ],
  "total": 120000, "descripcion": "Control semestral", "estado": "PENDIENTE", "motivoCancelacion": null,
  "origen": "RECEPCION", "recordatorio": "PENDIENTE", "acciones": ["ver", "editar", "cambiar_estado", "tratamientos"],
  "createdAt": "…-05:00", "updatedAt": "…-05:00" }
```

- **`recordatorio`**: `NO_APLICA`, `PENDIENTE`, `ENVIADO` o `FALLIDO`.
- **`acciones`**: Las que permite el estado (FR-006, FR-014).
- **Detalle (`GET /citas/:id`)**: Agrega `alertas` (del paciente, RNF-SAF-01) y `cobro: { cobrada }` (HU-58).

### Códigos de error comunes de citas

| Código | `error.code` | Cuándo |
|---|---|---|
| 404 | `CITA_NO_EXISTE` · `PACIENTE_NO_EXISTE` · `ESPECIALISTA_NO_EXISTE` · `TRATAMIENTO_NO_EXISTE` | El recurso referido no existe |
| 409 | `PACIENTE_INACTIVO` · `ESPECIALISTA_INACTIVO` · `TRATAMIENTO_INACTIVO` | El recurso referido está inactivo |
| 409 | `FUERA_DE_HORARIO` | `details.franjas` lista el horario del día |
| 409 | `CRUCE_ESPECIALISTA` · `CRUCE_PACIENTE` | El horario se cruza con otra cita pendiente |
| 409 | `CITA_NO_EDITABLE` | La cita está realizada o cancelada |
| 409 | `CITA_PROXIMA` | Faltan menos de 48 h; trae `sugerencia: 'cancelar'` |
| 409 | `FUERA_DE_PLAZO` | Paciente con menos de 24 h |
| 409 | `DATOS_DESACTUALIZADOS` | El formulario está desactualizado |
| 422 | `FECHA_FESTIVA` | `details.fecha` = «Es festivo: {localName}» (RN-28) |
| 422 | `VALIDACION` | Campos inválidos, fecha pasada o `horaFin` ≤ `horaInicio` |
| 403 | `SIN_PERMISO` | Fuera de su alcance (otra cita, escritura de recepción por un paciente…) |

---

## Calendario

### GET /citas/festivos?anio=YYYY

Calendario de festivos (FR-027, RN-28). Solo exige autenticación. **Contrato vigente, con `respaldo` y los errores 502/503/504 del proveedor: [spec 013](../../013-api-festivos-nager/contracts/festivos.api.md).**

- **200**:

```json
{ "anio": 2026, "fuente": "nager" | "cache" | "calculo-local",
  "festivos": [ { "fecha": "2026-12-25", "nombre": "Navidad" } ],
  "ajustes": { "excluidos": [], "incluidos": [] } }
```

- **422**: `anio` fuera de 2000–2100.

## Recepción y administración

| Método y ruta | Permiso | HU | Respuestas |
|---|---|---|---|
| `POST /citas` | `citas.crear` | HU-56 | **201** `Cita` · 404 · 409 · 422 |
| `GET /citas?desde&hasta&fecha&especialista&paciente&estado&q&page&limit` | `citas.ver` | HU-57, HU-59 | **200** `Cita[]` + `meta` (sin resultados → `[]`) |
| `GET /citas/:id` | `citas.ver` | HU-58 | **200** `Cita` + `alertas` + `cobro` · 403 · 404 |
| `PUT /citas/:id` | `citas.editar` | HU-60 | **200** · 409 (`CITA_PROXIMA` / `CITA_NO_EDITABLE` / cruces / `DATOS_DESACTUALIZADOS`) · 422 |
| `DELETE /citas/:id` | `citas.eliminar` | HU-61 | **200** `{ eliminado: true }` · 409 (`CITA_PENDIENTE` + `sugerencia: 'cancelar'` / `CITA_NO_ELIMINABLE`) |
| `PATCH /citas/:id/estado` | `citas.cambiar_estado` | HU-62 | **200** · 409 `CITA_NO_EDITABLE` · 422 |
| `POST /citas/:id/tratamientos` | `citas.editar` | HU-63 | **200** `{ tratamientos, total }` · 409 `TRATAMIENTO_REPETIDO` / `TRATAMIENTO_INACTIVO` |
| `DELETE /citas/:id/tratamientos/:idTratamiento` | `citas.editar` | HU-64 | **200** `{ eliminado: true }` · 409 `ULTIMO_TRATAMIENTO` · 404 |
| `GET /citas/:id/tratamientos` | `citas.ver` | HU-65 | **200** `{ tratamientos, total }` |
| `GET /especialistas/:id/disponibilidad?fecha&duracion\|tratamiento` | `citas.ver` | HU-56 | **200** `[{ fecha, horaInicio, horaFin }]` |

**Cuerpos de las peticiones:**

| Petición | Cuerpo |
|---|---|
| `POST /citas` | `{ idPaciente, idEspecialista, fecha, horaInicio, horaFin?, tratamientos: [ids], descripcion? }`. Sin `horaFin`, se propone inicio + Σ duraciones (FR-004). |
| `PUT /citas/:id` | `{ fecha, horaInicio, horaFin?, descripcion?, tratamientos?: [ids], updatedAt }`. Si trae `tratamientos`, reemplaza el conjunto completo. |
| `PATCH /citas/:id/estado` | `{ estado: 'REALIZADA' \| 'CANCELADA', motivo? }`. `motivo` es obligatorio (5–200 caracteres) para cancelar. |

## Especialista

| Método y ruta | Acceso | HU | Respuestas |
|---|---|---|---|
| `GET /especialistas/me/citas?desde&hasta` | autenticado y especialista | HU-66 | **200** `Cita[]`, solo las suyas · 403 si no es especialista |
| `PATCH /citas/:id/estado` | `citas.cambiar_estado`, solo sus citas | HU-62 | ídem · 403 si la cita es de otro especialista |

## Paciente

| Método y ruta | Acceso | HU | Respuestas |
|---|---|---|---|
| `GET /pacientes/me/citas` | autenticado y paciente | HU-67 | **200** `Cita[]`, solo las suyas |
| `GET /disponibilidad?tratamiento&especialista?&desde&hasta` | autenticado | HU-68 | **200** `[{ idEspecialista, nombre, apellido, fecha, horaInicio, horaFin }]` · 422 (rango de más de 31 días, sin tratamiento…) |
| `POST /pacientes/me/citas` | autenticado y paciente | HU-68 | **201** (`origen: PACIENTE`, correo de confirmación) · 409 cruces (`details.alternativas`) · 422 festivo |
| `PUT /pacientes/me/citas/:id` | autenticado y paciente | HU-69 | **200** (reprogramada + correo) · 409 `FUERA_DE_PLAZO` / cruces · 422 festivo · 403 otra cita |
| `PATCH /pacientes/me/citas/:id/cancelacion` | autenticado y paciente | HU-69 | **200** (cancelada + correo) · 409 `FUERA_DE_PLAZO` · 403 otra cita |

**Cuerpos de las peticiones:**

| Petición | Cuerpo |
|---|---|
| `POST /pacientes/me/citas` | `{ idEspecialista, idTratamiento, fecha, horaInicio, descripcion? }` |
| `PUT /pacientes/me/citas/:id` | `{ fecha, horaInicio, updatedAt }` |
| `PATCH /pacientes/me/citas/:id/cancelacion` | `{ motivo }` |

## Tarea programada (HU-70)

- `npm run recordatorios` ejecuta una pasada; con `RECORDATORIOS_ACTIVOS=true` el servidor la repite cada hora.
- Envía el correo a las citas pendientes que empiezan dentro de 23 a 25 horas. Con 3 fallos → `recordatorio: 'FALLIDO'` (FR-025).
