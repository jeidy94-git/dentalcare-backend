# Contrato de la API: Especialistas

Base: `/api/v1`. Toda respuesta es el sobre C3 `{ ok, data, meta, error }`. Todas las rutas exigen `Authorization: Bearer`.

### Objeto `Especialista`

```json
{ "idEspecialista": 1, "idUsuario": 3, "nombre": "Roberto", "apellido": "Martínez",
  "tipoDocumento": "CC", "numeroDocumento": "1010101003", "celular": "3009990003", "correo": "dr.roberto@dentalcare.com",
  "direccion": "Carrera 48 # 45-30", "ciudad": "Rionegro", "fechaNacimiento": "1984-03-15", "fechaContrato": "2019-02-01",
  "tipo": "ODONTOLOGO", "especialidad": "Endodoncia", "registroProfesional": "RP-05-123456", "colorAgenda": "#0F766E",
  "estado": "ACTIVO", "acciones": ["ver", "editar", "cambiar_estado"],
  "createdAt": "…-05:00", "updatedAt": "…-05:00" }
```

- **Detalle** (`GET /:id`, `POST`, `PUT`, `PATCH`): Agrega `horario` (`[{ idHorario, diaSemana, horaInicio, horaFin, consultorio, estado }]`) y `proximasCitas` (hasta 10 objetos `Cita` de la 008).
- **Nunca** se devuelve la contraseña ni su hash.

### Cuerpo de registro y edición

| Campo | Regla | HU |
|---|---|---|
| `nombre` / `apellido` | Obligatorios, ≤ 20 / ≤ 40 | HU-24 |
| `tipoDocumento` | `CC` o `CE` | HU-24 |
| `numeroDocumento` | 5–13 letras o dígitos, único | HU-24, RN-07 |
| `celular` | 10–12 dígitos, único | HU-24 |
| `correo` | Correo válido ≤ 40, único (se guarda en minúsculas) | HU-24, RN-07 |
| `direccion` / `ciudad` | Obligatorias, ≤ 50 / ≤ 40 (research R-02) | — |
| `fechaNacimiento` | `YYYY-MM-DD`, pasada, ≥ 18 años | HU-24 esc. 3 |
| `fechaContrato` | `YYYY-MM-DD`, ≤ hoy + 30 días | HU-24 esc. 3 |
| `tipo` | `ODONTOLOGO`, `ESPECIALISTA`, `HIGIENISTA` o `AUXILIAR` | HU-24 |
| `especialidad` | Obligatoria, ≤ 60 | HU-24 |
| `registroProfesional` | ≤ 20; obligatorio si `tipo` es ODONTOLOGO o ESPECIALISTA | Caso límite |
| `colorAgenda` | Opcional, `#RRGGBB` (por defecto `#0F766E`) | — |
| `contrasena` | Solo al registrar: 8–30, una mayúscula y un número | HU-24 |
| `updatedAt` | Solo al editar: versión leída (ISO-8601 con zona) | HU-28 |

## Endpoints

| Método | Ruta | Permiso | Éxito | Errores | HU |
|---|---|---|---|---|---|
| POST | `/especialistas` | `especialistas.crear` | 201 detalle | 409 `DUPLICADO` · 409 `ROL_INACTIVO` · 422 `VALIDACION` | HU-24 |
| GET | `/especialistas?page&limit&q&estado&tipo` | `especialistas.ver` | 200 lista + `meta` | 422 `VALIDACION` (estado o tipo) | HU-25, HU-26 |
| GET | `/especialistas/me` | (autenticado) | 200 datos + `horario` | 403 `SIN_PERMISO` si no es especialista | HU-31 |
| GET | `/especialistas/:id` | `especialistas.ver` | 200 detalle | 404 `ESPECIALISTA_NO_EXISTE` · 422 | HU-27 |
| PUT | `/especialistas/:id` | `especialistas.editar` | 200 detalle | 404 · 409 `DUPLICADO` · 409 `DATOS_DESACTUALIZADOS` · 409 `ESPECIALISTA_INACTIVO` · 422 | HU-28 |
| PATCH | `/especialistas/:id/estado` | `especialistas.cambiar_estado` | 200 detalle | 404 · 409 `CITAS_POR_REASIGNAR` (`details.citas`) · 409 `MISMO_ESTADO` · 409 `ROL_INACTIVO` · 422 | HU-29 |
| DELETE | `/especialistas/:id` | `especialistas.eliminar` | 200 `{ eliminado: true }` | 404 · 409 `ESPECIALISTA_ACTIVO` · 409 `ESPECIALISTA_CON_CITAS` · 409 `ESPECIALISTA_EN_USO` (`details.usos`) | HU-30 |

- **`q`**: Busca por nombre, apellido, nombre completo o número de documento. El listado muestra primero los activos.
- **Rutas de la 008 en el mismo prefijo**: `GET /especialistas/me/citas` y `GET /especialistas/:id/disponibilidad` siguen siendo de la 008.

## Puerto `especialistas` (contrato 008 §2)

Lo configura `especialista.service` al cargarse:

| Método | Devuelve |
|---|---|
| `obtener(id)` | `{ idEspecialista, idUsuario, nombre, apellido, estado }` o `null` |
| `idPorUsuario(idUsuario)` | `idEspecialista` o `null` |
| `listarActivos()` | `[{ idEspecialista, idUsuario, nombre, apellido, estado }]` |

## Para otras specs

| Para | Qué | Cómo |
|---|---|---|
| 009 (HU-30 esc. 2) | Bloquear la eliminación con historias clínicas | `especialistaService.usos.registrar('historias_clinicas', async (idEspecialista) => [...])` |
| 005 | Bloquear la eliminación con asistencias | `especialistaService.usos.registrar('asistencias', fn)` |
| 002 (RN-05) | Usuario con ficha de especialista | Verificador de pendientes `especialista` (ya registrado) |
