# Contrato de la API: Horarios, novedades y asistencia

Base: `/api/v1`. Sobre C3. Todas las rutas exigen `Authorization: Bearer`. Además del permiso, se aplica el **alcance por identidad**: un especialista solo ve lo suyo y no escribe horarios ni novedades (research R-05).

## Horarios

### Objeto `Horario`

```json
{ "idHorario": 1, "idEspecialista": 1, "especialista": { "idEspecialista": 1, "nombre": "Roberto", "apellido": "Martínez" },
  "diaSemana": 1, "horaInicio": "08:00", "horaFin": "12:00", "consultorio": "Consultorio 1", "estado": "ACTIVO",
  "acciones": ["ver", "editar", "cambiar_estado"], "createdAt": "…-05:00", "updatedAt": "…-05:00" }
```

| Método | Ruta | Permiso | Éxito | Errores | HU |
|---|---|---|---|---|---|
| POST | `/horarios` `{ idEspecialista, diaSemana, horaInicio, horaFin, consultorio? }` | `horarios.crear` | 201 | 404 `ESPECIALISTA_NO_EXISTE` · 409 `ESPECIALISTA_INACTIVO` · 409 `HORARIO_SUPERPUESTO` (`details.franjas`) · 422 | HU-32 |
| GET | `/horarios?especialista&dia&estado&page&limit` | `horarios.ver` | 200 + `meta` | 422 | HU-33 |
| GET | `/horarios/:id` | `horarios.ver` | 200 | 404 `HORARIO_NO_EXISTE` · 403 (de otro especialista) | HU-33 |
| PUT | `/horarios/:id` `{ diaSemana, horaInicio, horaFin, consultorio?, updatedAt }` | `horarios.editar` | 200 | 409 `HORARIO_SUPERPUESTO` · 409 `CITAS_AFECTADAS` (`details.citas`) · 409 `DATOS_DESACTUALIZADOS` · 422 | HU-33 |
| PATCH | `/horarios/:id/estado` `{ estado }` | `horarios.cambiar_estado` | 200 | 409 `CITAS_AFECTADAS` · 409 `HORARIO_SUPERPUESTO` (al activar) · 409 `MISMO_ESTADO` | HU-33 |
| DELETE | `/horarios/:id` | `horarios.eliminar` | 200 Horario INACTIVO (inactivación lógica) | 409 `CITAS_AFECTADAS` | HU-33 |

**Validaciones**: `diaSemana` 1–7; horas `HH:MM` entre 06:00 y 21:00 con fin > inicio; `consultorio` ≤ 20.

## Novedades

### Objeto `Novedad`

```json
{ "idNovedad": 6, "idEspecialista": 1, "especialista": { … }, "fecha": "2026-12-10", "horaEntrada": "13:00",
  "horaSalida": "18:00", "motivo": "Capacitación en la mañana", "estado": "PENDIENTE",
  "acciones": ["ver", "editar", "cambiar_estado", "eliminar"], "createdAt": "…", "updatedAt": "…" }
```

- **POST y PUT**: Agregan `citasFueraDeHorario` (`[{ idCita, fecha, horaInicio, horaFin, paciente }]`, HU-34 esc. 3); no bloquean.
- **GET /:id**: Agrega `citasDelDia` (objetos `Cita` de la 008).

| Método | Ruta | Permiso | Éxito | Errores | HU |
|---|---|---|---|---|---|
| POST | `/novedades` `{ idEspecialista, fecha, horaEntrada, horaSalida, motivo }` | `horarios.crear` | 201 PENDIENTE | 404 · 409 `ESPECIALISTA_INACTIVO` · 409 `NOVEDAD_DUPLICADA` · 422 (jornada < 3 h, fecha pasada, campos) · 403 (especialista) | HU-34 |
| GET | `/novedades?page&limit&especialista&desde&hasta&estado` | `horarios.ver` | 200 (activas primero) | 422 | HU-35, HU-37 |
| GET | `/especialistas/me/novedades?…` | `horarios.ver` | 200 (solo las propias) | 403 si no es especialista | HU-35 |
| GET | `/novedades/:id` | `horarios.ver` | 200 + `citasDelDia` | 404 `NOVEDAD_NO_EXISTE` · 403 | HU-36 |
| PUT | `/novedades/:id` `{ …, updatedAt }` | `horarios.editar` | 200 | 409 `NOVEDAD_NO_EDITABLE` · 409 `NOVEDAD_DUPLICADA` · 409 `DATOS_DESACTUALIZADOS` · 422 | HU-38 |
| PATCH | `/novedades/:id/estado` `{ estado }` | `horarios.cambiar_estado` | 200 | 409 `TRANSICION_INVALIDA` (`details.permitidos`) · 409 `MISMO_ESTADO` · 422 | HU-40 |
| DELETE | `/novedades/:id` | `horarios.eliminar` | 200 `{ eliminado: true }` | 409 `NOVEDAD_NO_ELIMINABLE` (`details.sugerencia = 'cancelar'`) | HU-39 |

## Asistencia

| Método | Ruta | Permiso | Éxito | Errores | HU |
|---|---|---|---|---|---|
| POST | `/asistencias/llegada` `{ idEspecialista?, observacion? }` | `horarios.crear` | 201 `Asistencia` + `horaProgramada` | 409 `LLEGADA_YA_REGISTRADA` · 404 · 409 `ESPECIALISTA_INACTIVO` · 403 (de otro) · 422 | HU-41 esc. 1 |
| POST | `/asistencias/salida` `{ idEspecialista?, observacion? }` | `horarios.crear` | 200 `Asistencia` con `minutosTrabajados` | 409 `SIN_LLEGADA` · 409 `SALIDA_YA_REGISTRADA` | HU-41 esc. 2 |
| GET | `/asistencias?especialista&desde&hasta&page&limit` | `horarios.ver` | 200 `{ desde, hasta, registros, resumen }` + `meta` | 422 (rango invertido o > 92 días) | HU-41 esc. 3 |

- **`idEspecialista`**: Obligatorio para la recepción. El especialista no lo envía (se usa el suyo).
- **Horas**: Las del servidor (Bogotá); cualquier hora del cuerpo se ignora.
- **`Asistencia`**: `{ idAsistencia, idEspecialista, especialista, fecha, horaLlegada, horaSalida, minutosRetraso, retraso, minutosTrabajados, observacion, idRegistradoPor }`.
- **`resumen[]`**: `{ idEspecialista, nombre, apellido, diasConHorario, diasTrabajados, retrasos, inasistencias, fechasInasistencia }`.

## Puerto `agenda` (contrato 008 §2)

`franjasDelDia(idEspecialista, 'YYYY-MM-DD')` devuelve `[{ horaInicio, horaFin }]`: la novedad PENDIENTE o VIGENTE de la fecha, o las franjas ACTIVAS de ese día de la semana (research R-02).
